// Service Workerから受け取った文字列をクリップボードへ書き込む。
// offscreenドキュメントはフォーカスを持てず navigator.clipboard が使えないため、
// Chrome公式サンプル（cookbook.offscreen-clipboard-write）と同じく execCommand('copy') を使う。
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || !message || message.target !== 'offscreen' || message.type !== 'copy') {
    return false;
  }
  const textarea = document.getElementById('text');
  let ok = false;
  try {
    textarea.value = String(message.text);
    textarea.select();
    ok = document.execCommand('copy');
  } catch (e) {
    ok = false;
  } finally {
    textarea.value = '';
  }
  sendResponse({ ok });
  return false;
});
