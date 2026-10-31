// 右クリックメニューを用意し、選ばれたらGmailのページから情報を受け取ってクリップボードへコピーする。
// 結果はGmailの画面への短い通知と、拡張機能アイコンのバッジ（OK / ERR）・説明文で知らせる。
importScripts('lib/gmail-ids.js');

const MENU_ID = 'copy-gmail-message-info';
const OFFSCREEN_PATH = 'offscreen.html';
const BADGE_CLEAR_MS = 5000;
const DEFAULT_TITLE = 'Gmail ID for AI';

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_ID,
      title: 'AI用にメール情報をコピー',
      contexts: ['page', 'selection', 'link', 'image'],
      documentUrlPatterns: ['https://mail.google.com/*'],
    });
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== MENU_ID || !tab || tab.id == null) return;
  handleClick(info, tab.id);
});

async function handleClick(info, tabId) {
  // コンテンツスクリプトは最上位のフレームだけで動く。別のフレームでの右クリックだと、
  // 前回右クリックしたメールの情報が残っている可能性があるため、取得しない。
  if (info.frameId !== 0) {
    await fail(tabId, { reason: 'not-top-frame' });
    return;
  }

  let response;
  try {
    response = await chrome.tabs.sendMessage(tabId, { type: 'gmail-id:get-last-contextmenu' }, { frameId: 0 });
  } catch (e) {
    await fail(tabId, { reason: 'no-receiver' });
    return;
  }

  if (!response || !response.ok) {
    await fail(tabId, response);
    return;
  }

  const checked = GmailIds.validateMessageInfo(response.data);
  if (!checked.ok) {
    await fail(tabId, { reason: 'missing-fields', missing: checked.missing });
    return;
  }

  try {
    await copyText(GmailIds.formatForClipboard(checked.data));
  } catch (e) {
    await showResult(tabId, false, GmailIds.failureMessage({ reason: 'copy-failed' }) + GmailIds.STALE_CLIPBOARD_WARNING);
    return;
  }
  const note = response.conflict ? '（画面上のIDが2通りあったため、URL形式のIDを使いました）' : '';
  await showResult(tabId, true, `メール情報をコピーしました${note}`);
}

// 失敗したら、クリップボードを失敗の文面で置き換える。前回コピーした別のメールの情報が残っていると、
// 気付かずに貼り付けて別のメールをAIに渡してしまうため。
async function fail(tabId, response) {
  const message = GmailIds.failureMessage(response);
  try {
    await copyText(GmailIds.formatFailureForClipboard(message));
  } catch (e) {
    // 置き換えにも失敗した場合は、前の内容が残っていることを画面とバッジで知らせる。
    await showResult(tabId, false, message + GmailIds.STALE_CLIPBOARD_WARNING);
    return;
  }
  await showResult(tabId, false, message);
}

const badgeTimers = new Map();

async function showResult(tabId, ok, message) {
  // Gmailの画面に通知を出す。コンテンツスクリプトがない（再読み込み前など）ときは出せない。
  chrome.tabs.sendMessage(tabId, { type: 'gmail-id:show-result', ok, message }, { frameId: 0 }).catch(() => {});

  clearTimeout(badgeTimers.get(tabId));
  await chrome.action.setBadgeBackgroundColor({ tabId, color: ok ? '#1e8e3e' : '#d93025' });
  await chrome.action.setBadgeText({ tabId, text: ok ? 'OK' : 'ERR' });
  await chrome.action.setTitle({ tabId, title: `${DEFAULT_TITLE}: ${message}` });
  badgeTimers.set(tabId, setTimeout(() => {
    badgeTimers.delete(tabId);
    chrome.action.setBadgeText({ tabId, text: '' }).catch(() => {});
    chrome.action.setTitle({ tabId, title: DEFAULT_TITLE }).catch(() => {});
  }, BADGE_CLEAR_MS));
}

// Service WorkerはクリップボードAPIを使えないため、offscreenドキュメントに書き込ませる。
let creatingOffscreen = null;

async function ensureOffscreenDocument() {
  const url = chrome.runtime.getURL(OFFSCREEN_PATH);
  const contexts = await chrome.runtime.getContexts({
    contextTypes: ['OFFSCREEN_DOCUMENT'],
    documentUrls: [url],
  });
  if (contexts.length) return;
  if (!creatingOffscreen) {
    creatingOffscreen = chrome.offscreen.createDocument({
      url: OFFSCREEN_PATH,
      reasons: ['CLIPBOARD'],
      justification: 'Gmailのメール情報をクリップボードへコピーするため',
    }).finally(() => {
      creatingOffscreen = null;
    });
  }
  await creatingOffscreen;
}

async function copyText(text) {
  await ensureOffscreenDocument();
  const result = await chrome.runtime.sendMessage({ target: 'offscreen', type: 'copy', text });
  if (!result || !result.ok) throw new Error('copy failed');
}
