// Gmailのページに常駐し、右クリックされた時点でそのメールの情報を取り出して保持する。
// Gmailは表示を頻繁に作り直すため、要素ではなく取り出した値を保持する。
// 外部への通信はしない。値は拡張機能のService Workerから求められたときだけ返す。
(function () {
  'use strict';

  const MAX_AGE_MS = 60 * 1000;
  const TOAST_MS = 4000;
  let last = null;
  let toastTimer = null;

  // Gmail側の処理に止められないよう、最も外側（window）のキャプチャ段階で受け取る。
  window.addEventListener('contextmenu', (event) => {
    let result;
    try {
      result = GmailDom.extractMessageInfo(event.target);
    } catch (e) {
      result = { ok: false, reason: 'exception', missing: [] };
    }
    last = { at: Date.now(), result };
  }, true);

  // コピーの結果を画面の下に短く表示する。文言は拡張機能が決めたものだけで、textContent で入れる。
  function showToast(ok, message) {
    const old = document.getElementById('gmail-id-for-ai-toast');
    if (old) old.remove();
    clearTimeout(toastTimer);
    const toast = document.createElement('div');
    toast.id = 'gmail-id-for-ai-toast';
    toast.setAttribute('role', 'status');
    toast.textContent = `${ok ? '✅' : '⚠️'} ${message}`;
    Object.assign(toast.style, {
      position: 'fixed',
      left: '50%',
      bottom: '24px',
      transform: 'translateX(-50%)',
      zIndex: '2147483647',
      maxWidth: '80vw',
      padding: '10px 16px',
      borderRadius: '8px',
      background: ok ? '#1e8e3e' : '#d93025',
      color: '#fff',
      font: '14px/1.4 sans-serif',
      boxShadow: '0 2px 8px rgba(0,0,0,.3)',
    });
    document.body.appendChild(toast);
    toastTimer = setTimeout(() => toast.remove(), TOAST_MS);
  }

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (sender.id !== chrome.runtime.id || !message) return false;

    if (message.type === 'gmail-id:get-last-contextmenu') {
      const entry = last;
      last = null;
      if (!entry || Date.now() - entry.at > MAX_AGE_MS) {
        sendResponse({ ok: false, reason: 'no-recent-contextmenu', missing: [] });
      } else {
        sendResponse(entry.result);
      }
    } else if (message.type === 'gmail-id:show-result') {
      showToast(message.ok === true, String(message.message));
    }
    return false;
  });
})();
