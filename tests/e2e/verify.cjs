#!/usr/bin/env node
// 拡張機能は実物を読み込む。Gmail画面だけを架空のHTMLに置き換える。
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { chromium } = require('playwright');
const expected = require('./expected.cjs');
const run = promisify(execFile);
const root = path.resolve(__dirname, '../..');
const output = path.resolve(process.argv[2] || '');
const extension = path.join(root, 'dist/gmail-id-for-ai');
const profile = path.join(output, 'runtime/chrome-profile');
const fixtureURLs = [0, 1].map((n) => `https://mail.google.com/mail/u/${n}/#inbox/fictional-thread-e2e`);
const iconSizes = [16, 32, 48, 128];
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const japanTime = () => new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Tokyo', dateStyle: 'short', timeStyle: 'medium', hourCycle: 'h23',
}).format(new Date()) + ' +09:00';
const result = { startedAt: japanTime(), status: '実行中', doctor: {}, cases: [], requests: [], nativeAttempts: [], cleanup: {} };
let context;
let page;
let worker;
let menuMode;
let stopping = false;
let browserGroups = [];

async function ownBrowserGroups() {
  const { stdout } = await run('ps', ['-eo', 'pid=,ppid=,pgid=']);
  return stdout.trim().split('\n').map((line) => line.trim().split(/\s+/).map(Number))
    .filter(([pid, parent, group]) => parent === process.pid && group === pid).map(([pid]) => pid);
}

async function bounded(operation, timeout, message) {
  let timer;
  try {
    return await Promise.race([operation, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(message)), timeout);
    })]);
  } finally { clearTimeout(timer); }
}

async function until(read, check, message, timeout = 5000) {
  const end = Date.now() + timeout;
  do {
    const value = await read();
    if (check(value)) return value;
    await delay(80);
  } while (Date.now() < end);
  throw new Error(message);
}

async function desktopScreenshot(name) {
  await run('python3', ['-c',
    'from PIL import ImageGrab; import os, sys; ImageGrab.grab(xdisplay=os.environ["DISPLAY"]).save(sys.argv[1])',
    path.join(output, name)], { timeout: 10000 });
}

async function checkIcons(manifest) {
  const icons = Object.fromEntries(iconSizes.map((size) => [String(size), `icons/icon${size}.png`]));
  assert.deepEqual(manifest.icons, icons, 'iconsの設定が違います。');
  assert.deepEqual(manifest.action.default_icon, icons, 'default_iconの設定が違います。');
  result.doctor.icons = [];
  for (const size of iconSizes) {
    const file = icons[size];
    const png = await fs.readFile(path.join(extension, file));
    assert.ok(png.length >= 33, `${file}: PNGが短すぎます。`);
    assert.deepEqual(png.subarray(0, 8), Buffer.from('89504e470d0a1a0a', 'hex'), `${file}: PNGではありません。`);
    assert.equal(png.readUInt32BE(8), 13, `${file}: IHDRの長さが違います。`);
    assert.equal(png.toString('ascii', 12, 16), 'IHDR', `${file}: IHDRがありません。`);
    const dimensions = { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
    assert.deepEqual(dimensions, { width: size, height: size }, `${file}: 寸法が違います。`);
    result.doctor.icons.push({ file, ...dimensions });
  }
}

async function screenshotExtensionIcon() {
  await page.goto('chrome://extensions/');
  const card = page.locator(`extensions-item[id="${result.doctor.worker.id}"]`);
  await card.waitFor({ state: 'visible', timeout: 5000 });
  assert.equal((await card.locator('#name').innerText()).trim(), 'Gmail ID for AI', '拡張機能のカードが違います。');
  const icon = card.locator('img#icon');
  await until(() => icon.evaluate((image) => image.complete && image.naturalWidth > 0),
    (loaded) => loaded, '管理画面のアイコンが表示されません。');
  const file = '00-extension-icon.png';
  await card.screenshot({ path: path.join(output, file) });
  result.doctor.iconScreenshot = { file, page: page.url(), extensionId: result.doctor.worker.id };
}

async function rightClick(selector, prefix) {
  const target = page.locator(selector);
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  assert.ok(box, '右クリック先が見つかりません。');
  // 左端の本文を押す。リンクや画像の専用メニューは選ばない。
  await page.mouse.click(box.x + 5, box.y + box.height / 2, { button: 'right' });
  const event = await page.evaluate(() => window.__lastVerifyContextmenu);
  assert.equal(event?.trusted, true, '実際のマウス入力ではありません。');
  assert.equal(await target.evaluate((el) => el.contains(window.__lastVerifyTarget)), true, '右クリック先が違います。');
  await page.screenshot({ path: path.join(output, `${prefix}-right-click.png`) });
  await desktopScreenshot(`${prefix}-native-menu.png`);
}

async function chooseMenu(tabId, prefix) {
  const before = await worker.evaluate(() => globalThis.__verifyNativeClicks.length);
  if (menuMode !== '実ハンドラーの直接呼び出し') {
    let keyError;
    try {
      // 専用Xvfb上で、末尾の「検証」「ページのソース」の上にある項目を選ぶ。
      await run('xdotool', ['key', '--clearmodifiers', '--delay', '100', 'End', 'Up', 'Up', 'Return'], { timeout: 5000 });
    } catch (error) {
      keyError = error.message;
    }
    let click;
    for (let attempt = 0; attempt < 15; attempt++) {
      click = await worker.evaluate((count) => globalThis.__verifyNativeClicks.slice(count)
        .find((event) => event.info.menuItemId === 'copy-gmail-message-info'), before);
      if (click) break;
      await delay(100);
    }
    result.nativeAttempts.push({ case: prefix, clicked: Boolean(click), keyError });
    if (click) {
      assert.equal(click.tabId, tabId, 'メニューのタブが違います。');
      assert.equal(click.info.frameId, 0, 'メニューのフレームが違います。');
      assert.equal(click.info.pageUrl, page.url(), 'メニューのURLが違います。');
      menuMode = '実メニューをxdotoolで選択';
      return;
    }
    // 実メニューが一度通った後の不一致は、代替経路で隠さない。
    assert.notEqual(menuMode, '実メニューをxdotoolで選択', '実メニューの選択を再現できませんでした。');
    menuMode = '実ハンドラーの直接呼び出し';
    console.log('実メニューの選択を確認できません。実ハンドラーの直接呼び出しに切り替えます。');
  }
  // Escapeは専用画面へ送る。DOMの右クリック記録は実マウス入力で作り直す。
  await page.keyboard.press('Escape');
  await page.mouse.click(5, 5); // メニューを確実に閉じる。
  const selector = result.cases.at(-1).selector;
  await rightClick(selector, `${prefix}-fallback`);
  await page.keyboard.press('Escape');
  await worker.evaluate(async ({ tabId, pageUrl }) => {
    await handleClick({ menuItemId: 'copy-gmail-message-info', frameId: 0, pageUrl }, tabId);
  }, { tabId, pageUrl: page.url() });
}

async function drive(test) {
  const entry = { ...test, startedAt: japanTime(), status: '実行中' };
  result.cases.push(entry);
  await page.goto('about:blank');
  await page.goto(test.url);
  await page.bringToFront();
  // fixtureの単体確認用スクリプトはCSPで止める。抽出するのは拡張だけ。
  assert.equal(await page.evaluate(() => typeof window.GmailDom), 'undefined');
  await page.evaluate(() => {
    window.addEventListener('contextmenu', (event) => {
      window.__lastVerifyContextmenu = { trusted: event.isTrusted };
      window.__lastVerifyTarget = event.target;
    }, true);
  });
  const tabId = await worker.evaluate(async () => {
    // tabs権限は足さない。専用ブラウザの前面タブから実IDを取る。
    const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    return tabs.length === 1 ? tabs[0].id : undefined;
  });
  assert.ok(Number.isInteger(tabId), '実タブのIDを取得できません。');
  entry.tabId = tabId;
  // ページを開く前のタブにはコンテンツスクリプトがない。応答を待ってから操作する。
  await until(() => worker.evaluate(async (id) => {
    try { return await chrome.tabs.sendMessage(id, { type: 'gmail-id:get-last-contextmenu' }, { frameId: 0 }); }
    catch { return null; }
  }, tabId), (value) => value?.reason === 'no-recent-contextmenu', 'コンテンツスクリプトが起動しません。');

  entry.clipboardBefore = await page.evaluate(() => navigator.clipboard.readText());
  await rightClick(test.selector, test.id);
  await chooseMenu(tabId, test.id);
  entry.menuPath = menuMode;
  const toast = page.locator('#gmail-id-for-ai-toast');
  await toast.waitFor({ state: 'visible', timeout: 5000 });
  entry.toast = await toast.innerText();
  assert.equal(entry.toast, test.ok ? '✅ メール情報をコピーしました' : `⚠️ ${expected.failureMessage}`,
    '通知の文面が違います。');
  entry.badge = await until(() => worker.evaluate(async (id) => ({
    text: await chrome.action.getBadgeText({ tabId: id }),
    title: await chrome.action.getTitle({ tabId: id }),
  }), tabId), (value) => value.text === (test.ok ? 'OK' : 'ERR'), 'バッジが変わりません。');
  assert.equal(entry.badge.title, `Gmail ID for AI: ${test.ok ? 'メール情報をコピーしました' : expected.failureMessage}`,
    'アイコンの説明文が違います。');
  await page.screenshot({ path: path.join(output, `${test.id}-after-copy.png`) });
  entry.clipboard = await page.evaluate(() => navigator.clipboard.readText());
  await fs.writeFile(path.join(output, `${test.id}-clipboard.txt`), entry.clipboard);
  assert.equal(entry.clipboard, test.expected, 'クリップボードの文面が違います。');
  assert.equal((await worker.evaluate(() => chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] }))).length,
    1, '実際のoffscreenページがありません。');
  entry.status = '成功';
  console.log(`${test.name}を確認しました。${menuMode}。`);
}

async function main() {
  assert.ok(output.startsWith(path.join(root, 'test-output/e2e/')), '出力先はリポジトリ内に限ります。');
  assert.equal(process.env.GMAIL_VERIFY_PRIVATE_DISPLAY, '1', '専用Xvfbから起動してください。');
  const manifest = JSON.parse(await fs.readFile(path.join(extension, 'manifest.json'), 'utf8'));
  assert.equal(manifest.name, 'Gmail ID for AI', '拡張機能名が違います。');
  assert.equal(manifest.version, '0.1.0', 'バージョンが違います。');
  assert.equal(manifest.manifest_version, 3, 'Manifest V3ではありません。');
  assert.deepEqual(manifest.permissions, ['contextMenus', 'offscreen', 'clipboardWrite'], '権限が違います。');
  assert.equal(manifest.content_scripts.length, 1, 'コンテンツスクリプトの設定数が違います。');
  assert.deepEqual(manifest.content_scripts[0].matches, ['https://mail.google.com/*'], '対象URLが違います。');
  for (const key of ['host_permissions', 'optional_host_permissions', 'optional_permissions']) {
    assert.ok(!manifest[key]?.length, '追加の権限があります。');
  }
  await checkIcons(manifest);
  result.doctor.manifest = manifest;
  context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium', headless: false, viewport: { width: 1260, height: 940 },
    locale: 'ja-JP', timezoneId: 'Asia/Tokyo', serviceWorkers: 'block',
    args: [
      `--disable-extensions-except=${extension}`, `--load-extension=${extension}`,
      '--disable-background-networking', '--disable-component-update', '--disable-quic',
      '--proxy-server=http://unreachable.invalid:9', '--proxy-bypass-list=<-loopback>',
      '--host-resolver-rules=MAP * ~NOTFOUND', '--no-first-run',
    ],
  });
  browserGroups = await ownBrowserGroups();
  assert.equal(browserGroups.length, 1, '検証用Chromiumのプロセスを特定できません。');
  const fixture = await fs.readFile(path.join(root, 'tests/fixtures/gmail-thread.html'), 'utf8');
  await context.route('**/*', async (route) => {
    const request = route.request();
    const allowed = request.method() === 'GET' && request.resourceType() === 'document'
      && ['https://mail.google.com/mail/u/0/', 'https://mail.google.com/mail/u/1/'].includes(request.url());
    result.requests.push({ url: request.url(), action: allowed ? '架空画面を返却' : '遮断' });
    if (allowed) {
      await route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fixture,
        headers: { 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:; connect-src https://example.com" } });
    } else await route.abort('blockedbyclient');
  });
  await context.routeWebSocket('**/*', (socket) => {
    result.requests.push({ url: socket.url(), action: 'WebSocketを遮断' });
    socket.close();
  });
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'https://mail.google.com' });
  worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker', { timeout: 10000 });
  result.doctor.worker = await worker.evaluate(() => ({
    id: chrome.runtime.id, version: chrome.runtime.getManifest().version, handler: typeof handleClick,
  }));
  assert.equal(result.doctor.worker.handler, 'function', '実ハンドラーがありません。');
  assert.equal(result.doctor.worker.version, manifest.version, '読み込んだ拡張が違います。');
  assert.equal(worker.url(), `chrome-extension://${result.doctor.worker.id}/background.js`, 'Service Workerが違います。');
  await worker.evaluate(() => {
    globalThis.__verifyNativeClicks = [];
    chrome.contextMenus.onClicked.addListener((info, tab) => {
      globalThis.__verifyNativeClicks.push({ info, tabId: tab?.id });
    });
  });
  result.doctor.chromium = context.browser().version();
  console.log('名前・バージョン・権限・対象URL・アイコン4サイズ・Service Workerを確認しました。');
  page = context.pages()[0] || await context.newPage();
  await screenshotExtensionIcon();
  await page.goto(fixtureURLs[0]);
  await page.evaluate(() => navigator.clipboard.writeText('検証前の架空データ'));
  // 許可外への試行を実際に遮断できることも確かめる。
  const blocked = await page.evaluate(async () => {
    try { await fetch('https://example.com/fictional-network-probe'); return false; }
    catch { return true; }
  });
  assert.equal(blocked, true, '許可外の要求が遮断されません。');
  assert.ok(result.requests.some((request) => request.url === 'https://example.com/fictional-network-probe'
    && request.action === '遮断'), '遮断記録がありません。');
  for (const test of [
    { id: '01-received-u0', name: '1つ目のアカウントの受信メール', selector: '#body1', url: fixtureURLs[0], expected: expected.received, ok: true },
    { id: '02-received-u1', name: '2つ目のアカウントの受信メール', selector: '#body1', url: fixtureURLs[1], expected: expected.received, ok: true },
    { id: '03-sent', name: '自分が送ったメール', selector: '#body3', url: fixtureURLs[1], expected: expected.sent, ok: true },
    { id: '04-sent-without-id', name: 'IDがない送信済みメール', selector: '#body4', url: fixtureURLs[1], expected: expected.sentWithoutId, ok: true },
    { id: '05-unverified', name: '照合前の受信メール', selector: '#body-legacy-only', url: fixtureURLs[0], expected: expected.unverified, ok: true },
    { id: '06-outside', name: 'メール外での失敗と置き換え', selector: '#thread .ha h2', url: fixtureURLs[0], expected: expected.failure, ok: false },
  ]) await drive(test);
  assert.equal(result.cases.at(-1).clipboardBefore, expected.unverified, '失敗前のコピーが残っていません。');
  result.status = '成功';
}

async function finish(error) {
  if (stopping) return;
  stopping = true;
  clearTimeout(deadline);
  if (error) {
    result.status = '失敗';
    result.error = error.stack;
    console.error('検証に失敗しました。result.jsonを確認してください。');
    if (page && !page.isClosed()) await page.screenshot({ path: path.join(output, 'failure.png'), timeout: 3000 }).catch(() => {});
  }
  try {
    await bounded(context?.close(), 5000, 'Chromiumの終了を確認できません。');
    result.cleanup.browserClosed = true;
  } catch (cleanupError) {
    result.status = '失敗';
    result.cleanup.error = cleanupError.message;
  }
  // Playwrightが作るChromium専用のプロセス群だけを終了する。
  if (!browserGroups.length) browserGroups = await ownBrowserGroups();
  for (const group of browserGroups) {
    try {
      process.kill(-group, 'SIGTERM');
      await delay(500);
      try { process.kill(-group, 'SIGKILL'); } catch (error) { if (error.code !== 'ESRCH') throw error; }
    } catch (error) { if (error.code !== 'ESRCH') throw error; }
  }
  result.cleanup.browserProcessGroups = browserGroups;
  await fs.rm(profile, { recursive: true, force: true });
  result.cleanup.profileRemoved = true;
  result.finishedAt = japanTime();
  await fs.writeFile(path.join(output, 'result.json'), JSON.stringify(result, null, 2) + '\n');
  await fs.writeFile(path.join(output, 'result.txt'), [
    `${result.finishedAt} 検証${result.status}。`,
    ...result.cases.map((entry) => `${entry.name} ${entry.status}。${entry.menuPath || '未実行'}。`),
    '画面は架空データです。許可外の要求は遮断しました。',
    `一時プロファイルの削除は${result.cleanup.profileRemoved ? '完了' : '未完了'}です。`,
  ].join('\n') + '\n');
  process.exitCode = result.status === '成功' ? 0 : 1;
}
const deadline = setTimeout(() => { finish(new Error('検証が120秒で終わりませんでした。')).finally(() => process.exit(1)); }, 120000);
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => { finish(new Error('検証を中断しました。')).finally(() => process.exit(1)); });
}
main().then(() => finish(), (error) => finish(error)).catch((error) => {
  console.error('結果を保存できませんでした。', error.message);
  process.exitCode = 1;
});
