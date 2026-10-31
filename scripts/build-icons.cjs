#!/usr/bin/env node
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('../tests/e2e/node_modules/playwright');
const root = path.resolve(__dirname, '..');
const icons = path.join(root, 'extension/icons');
const sizes = [16, 32, 48, 128];
const preview = path.join(root, 'test-output/gmail-id-icons-preview.png');

function checkSize(png, width, height) {
  assert.ok(png.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), 'PNGではありません。');
  assert.equal(png.toString('ascii', 12, 16), 'IHDR', 'PNGの寸法情報がありません。');
  assert.equal(png.readUInt32BE(16), width, 'PNGの幅が違います。');
  assert.equal(png.readUInt32BE(20), height, 'PNGの高さが違います。');
}

async function contactSheet(page) {
  const images = await Promise.all(sizes.map(async (size) => ({
    size,
    scale: size === 128 ? 2 : 192 / size,
    url: `data:image/png;base64,${(await fs.readFile(path.join(icons, `icon${size}.png`))).toString('base64')}`,
  })));
  const panel = (dark) => `<section class="${dark ? 'dark' : 'light'}">
    <h2>${dark ? '暗い背景' : '白い背景'}</h2><div class="grid">${images.map(({ size, scale, url }) => `
      <article><h3>${size} × ${size} px</h3><div class="actual"><img src="${url}" width="${size}" height="${size}"></div>
      <p>原寸</p><div class="large"><img src="${url}" width="${size * scale}" height="${size * scale}"></div>
      <p>${scale}倍（最近傍）</p></article>`).join('')}</div></section>`;
  await page.setViewportSize({ width: 1184, height: 1200 });
  await page.setContent(`<!doctype html><html lang="ja"><head><meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
    <style>
      * { box-sizing: border-box; } body { margin: 0; padding: 24px; background: #e9eaed; color: #202124; font: 14px sans-serif; }
      h1 { margin: 0 0 16px; font-size: 22px; } h2 { margin: 0 0 12px; font-size: 16px; }
      h3, p { margin: 8px 0; font-size: 14px; font-weight: 400; } section { padding: 20px; margin-bottom: 16px; }
      .light { background: #fff; } .dark { background: #202124; color: #f1f3f4; }
      .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; } article { text-align: center; }
      .actual, .large { display: flex; align-items: center; justify-content: center; }
      .actual { height: 136px; } .large { height: 256px; } .large img { image-rendering: pixelated; }
      img { display: block; }
    </style></head><body><h1>アイコン A — 原寸と拡大</h1>${panel(false)}${panel(true)}</body></html>`);
  await page.evaluate(async () => {
    await Promise.all([...document.images].map((img) => img.decode()));
    await document.fonts.ready;
  });
  await fs.mkdir(path.dirname(preview), { recursive: true });
  const png = await page.screenshot({ path: preview, fullPage: true, animations: 'disabled', omitBackground: true });
  const height = await page.evaluate(() => Math.max(innerHeight, document.documentElement.scrollHeight));
  checkSize(png, 1184, height);
  console.log(`一覧を保存しました: ${preview}`);
}

async function main() {
  assert.ok(process.argv.length === 2 || (process.argv.length === 3 && process.argv[2] === '--preview'),
    '使い方: sh scripts/build-icons.sh [--preview]');
  const browser = await chromium.launch({
    channel: 'chromium', headless: true,
    args: ['--disable-background-networking', '--disable-component-update', '--disable-quic',
      '--proxy-server=http://unreachable.invalid:9', '--proxy-bypass-list=<-loopback>', '--host-resolver-rules=MAP * ~NOTFOUND'],
  });
  try {
    const context = await browser.newContext({ deviceScaleFactor: 1, serviceWorkers: 'block' });
    await context.route('**/*', (route) => route.abort('blockedbyclient'));
    await context.routeWebSocket('**/*', (socket) => socket.close());
    const page = await context.newPage();
    for (const size of sizes) {
      const source = size <= 32 ? `icon-${size}.svg` : 'icon.svg';
      const svg = await fs.readFile(path.join(icons, source));
      await page.setViewportSize({ width: size, height: size });
      await page.setContent(`<!doctype html><html><head>
        <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
        <style>html, body { margin: 0; background: transparent; } img { display: block; }</style></head>
        <body><img width="${size}" height="${size}" src="data:image/svg+xml;base64,${svg.toString('base64')}"></body></html>`);
      await page.locator('img').evaluate((img) => img.decode());
      const target = path.join(icons, `icon${size}.png`);
      await page.screenshot({ path: target, omitBackground: true, animations: 'disabled' });
      checkSize(await fs.readFile(target), size, size);
      console.log(`作成しました: icon${size}.png（${size} × ${size}）`);
    }
    if (process.argv[2] === '--preview') await contactSheet(page);
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error('アイコンを作成できませんでした。', error.message);
  process.exitCode = 1;
});
