// Gmailの画面（DOM）から、右クリックされたメールのIDと照合情報を取り出す。
// Gmailの画面構造は公開されていないため、公開情報（gmail.js・InboxSDK等）で確認できた属性名を順に試す。
// メール本文（.a3s / .ii.gt）は読まない。
(function (root) {
  'use strict';

  const Ids = root.GmailIds;

  const MESSAGE_ID_ATTRS = '[data-legacy-message-id], [data-message-id]';
  const THREAD_HEADING = 'h2[data-legacy-thread-id], h2[data-thread-perm-id], h2.hP';
  const SENDER_SELECTORS = ['span.gD[email]', 'td.gF span[email]', 'h3.iw span[email]'];
  const DATE_SELECTORS = ['.gK .g3[title]', 'span.g3[title]', '.g3'];

  function firstMatch(scope, selectors) {
    for (const selector of selectors) {
      const el = scope.querySelector(selector);
      if (el) return el;
    }
    return null;
  }

  function isVisible(el) {
    return typeof el.checkVisibility === 'function'
      ? el.checkVisibility({ visibilityProperty: true, opacityProperty: true })
      : true;
  }

  // 右クリックされた要素から、そのメール1件を表す要素を探す。
  // ページ全体を検索すると、Gmailが裏に残している一覧の行を拾うため、必ず祖先から辿る。
  function findMessageElement(target) {
    const start = target && target.nodeType === 1 ? target : target && target.parentElement;
    if (!start || typeof start.closest !== 'function') return null;
    const direct = start.closest(MESSAGE_ID_ATTRS);
    if (direct) return direct;
    // メールの枠の余白などを右クリックした場合。枠の中にIDつき要素が1つだけのときに限り採用する。
    const wrapper = start.closest('[role="listitem"]');
    if (!wrapper) return null;
    const candidates = wrapper.querySelectorAll(MESSAGE_ID_ATTRS);
    return candidates.length === 1 ? candidates[0] : null;
  }

  // メール要素から祖先へ辿り、件名の見出しを含む最も近い要素（そのスレッドの表示領域）を探す。
  // 同じ段階で表示中の見出しが2つ以上あるときは、どちらのスレッドか決められないため null を返す。
  function findThreadHeading(messageEl) {
    for (let el = messageEl.parentElement; el; el = el.parentElement) {
      const headings = Array.from(el.querySelectorAll(THREAD_HEADING)).filter(isVisible);
      if (headings.length === 1) return headings[0];
      if (headings.length > 1) return null;
    }
    return null;
  }

  // 件名に絵文字の画像が含まれる場合があるため、画像のalt属性も文字として扱う。
  function headingText(heading) {
    let text = '';
    const walk = (node) => {
      if (node.nodeType === 3) {
        text += node.nodeValue;
      } else if (node.nodeType === 1) {
        if (node.tagName === 'IMG') text += node.getAttribute('alt') || '';
        node.childNodes.forEach(walk);
      }
    };
    walk(heading);
    return text;
  }

  function extractMessageInfo(target) {
    const messageEl = findMessageElement(target);
    if (!messageEl) return { ok: false, reason: 'no-message', missing: [] };

    const syncId = messageEl.getAttribute('data-message-id');
    const message = Ids.resolveMessageId(messageEl.getAttribute('data-legacy-message-id'), syncId);
    // 自分が送ったメールは 'msg-a:r…' 形式で、この数値は内部IDに変換できない（2026-10-31に確認）。
    // data-legacy-message-id だけで決まったIDは照合前として渡す（印と注意を付けるかは整形側で決める）。
    const sentByMe = !Ids.isAbsent(syncId) && /^#?msg-a:/.test(syncId);
    const messageIdVerified = Ids.isMessageIdVerified(message.source);

    const heading = findThreadHeading(messageEl);
    const thread = heading
      ? Ids.resolveThreadId(
        heading.getAttribute('data-legacy-thread-id'),
        heading.getAttribute('data-thread-perm-id'),
      )
      : { id: null, conflict: false };

    const senderEl = firstMatch(messageEl, SENDER_SELECTORS);
    const dateEl = firstMatch(messageEl, DATE_SELECTORS);

    const data = {
      messageId: message.id,
      messageIdVerified,
      sentByMe,
      threadId: thread.id,
      subject: heading ? headingText(heading) : '',
      sender: senderEl
        ? { name: senderEl.getAttribute('name') || senderEl.textContent, email: senderEl.getAttribute('email') }
        : null,
      date: dateEl ? dateEl.getAttribute('title') || dateEl.textContent : '',
    };

    const checked = Ids.validateMessageInfo(data);
    if (!checked.ok) return { ok: false, reason: 'missing-fields', missing: checked.missing };
    return { ok: true, data: checked.data, conflict: message.conflict || thread.conflict };
  }

  const api = { findMessageElement, findThreadHeading, headingText, extractMessageInfo };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.GmailDom = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
