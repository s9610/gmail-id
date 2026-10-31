// GmailのIDの変換・検証と、クリップボードへ書く文面の整形。
// コンテンツスクリプト・Service Worker・Nodeのテストから共通で読み込む（DOMやchrome.*に依存しない）。
(function (root) {
  'use strict';

  const HEX_ID = /^[0-9a-f]{10,20}$/;
  const FIELD_MAX = 300;

  // Gmailは属性値に文字列 'undefined' を入れることがあるため、欠落と同じに扱う。
  function isAbsent(value) {
    return value == null || value === '' || value === 'undefined';
  }

  function normalizeHexId(value) {
    if (isAbsent(value)) return null;
    // 先頭の0は、10進数から変換した値と比べられるように取り除く。
    const v = String(value).trim().toLowerCase().replace(/^0+(?=.)/, '');
    return HEX_ID.test(v) ? v : null;
  }

  // '#msg-f:<10進数>' / 'thread-f:<10進数>' を16進数のIDにする。
  // 'msg-a:r…' など '-f:' 以外の形は変換方法が未確認のため null を返す。
  function hexFromPermId(value, kind) {
    if (isAbsent(value)) return null;
    const m = String(value).trim().replace(/^#/, '').match(/^(msg|thread)-f:(\d+)$/);
    if (!m || m[1] !== kind) return null;
    return normalizeHexId(BigInt(m[2]).toString(16));
  }

  // data-legacy-*（16進数）と '-f:'形式（10進数）の両方から決める。
  // 食い違うときは、下書きのIDが残る既知の事例や他の拡張機能による書き換えを避けるため、'-f:'形式を優先する。
  // source は、どちらの値で決めたか（'both' / 'perm' / 'legacy' / null）。
  function resolveId(legacyValue, permValue, kind) {
    const fromLegacy = normalizeHexId(legacyValue);
    const fromPerm = hexFromPermId(permValue, kind);
    if (fromLegacy && fromPerm) {
      return { id: fromPerm, conflict: fromLegacy !== fromPerm, source: 'both' };
    }
    if (fromPerm) return { id: fromPerm, conflict: false, source: 'perm' };
    if (fromLegacy) return { id: fromLegacy, conflict: false, source: 'legacy' };
    return { id: null, conflict: false, source: null };
  }

  function resolveMessageId(legacyValue, syncValue) {
    return resolveId(legacyValue, syncValue, 'msg');
  }

  function resolveThreadId(legacyValue, permValue) {
    return resolveId(legacyValue, permValue, 'thread');
  }

  // 改行や連続する空白を1つにまとめ、長すぎる値を切り詰める。
  function cleanText(value) {
    if (isAbsent(value)) return '';
    const v = String(value).replace(/\s+/g, ' ').trim();
    return v.length > FIELD_MAX ? v.slice(0, FIELD_MAX) + '…' : v;
  }

  // コンテンツスクリプトから受け取った値を検証する。
  // ページ側の値は信頼できないため、形式を確かめてから文面にする。
  // sentByMe: 自分が送ったメール（'msg-a:r…' 形式）。メールIDが取れなくても、
  //   スレッドIDと送信者・日時でスレッド内から特定できるため、メールIDなしを許す。
  // messageIdVerified: メールIDを '-f:' 形式で照合できたか。
  function validateMessageInfo(info) {
    const missing = [];
    if (!info || typeof info !== 'object') {
      return { ok: false, missing: ['messageId', 'threadId', 'subject', 'sender', 'date'] };
    }
    const sentByMe = info.sentByMe === true;
    const messageId = normalizeHexId(info.messageId);
    const messageIdVerified = Boolean(messageId) && info.messageIdVerified === true;
    const threadId = normalizeHexId(info.threadId);
    const subject = cleanText(info.subject);
    const senderName = cleanText(info.sender && info.sender.name);
    const senderEmail = cleanText(info.sender && info.sender.email);
    const date = cleanText(info.date);
    if (!messageId && !sentByMe) missing.push('messageId');
    if (!threadId) missing.push('threadId');
    if (!subject) missing.push('subject');
    if (!senderEmail) missing.push('sender');
    if (!date) missing.push('date');
    if (missing.length) return { ok: false, missing };
    return {
      ok: true,
      data: {
        messageId,
        messageIdVerified,
        sentByMe,
        threadId,
        subject,
        sender: { name: senderName, email: senderEmail },
        date,
      },
    };
  }

  function formatForClipboard(data) {
    const sender = data.sender.name && data.sender.name !== data.sender.email
      ? `${data.sender.name} <${data.sender.email}>`
      : data.sender.email;
    // 自分が送ったメールは、画面の data-legacy-message-id がコネクタの内部IDと一致した実例がある
    // （2026-10-31、1件）ため、'-f:' 形式で照合できなくても印と注意を付けない。
    const unverified = Boolean(data.messageId) && !data.messageIdVerified && !data.sentByMe;
    let messageIdLine = `- メールID: ${data.messageId}`;
    if (!data.messageId) messageIdLine = '- メールID: 取得できませんでした';
    else if (unverified) messageIdLine += '（照合前）';
    const lines = [
      'Gmailメール',
      messageIdLine,
      `- スレッドID: ${data.threadId}`,
      `- スレッド件名: ${data.subject}`,
      `- 送信者: ${sender}`,
      `- 日時: ${data.date}`,
    ];
    if (data.sentByMe) lines.push('- 種別: 自分が送ったメール');
    // 画面の日時は分までのため、同じ分のメールが複数あり得る。その場合は一つに決めず確認してもらう。
    const pickFromThread = '一致するメールが複数あるときは、どれか一つに決めずに確認してください。';
    const sentCheck = data.sentByMe ? '下書きではなく送信済みのメールであることも確かめてください。' : '';
    if (!data.messageId) {
      lines.push(`- 注意: スレッドIDのスレッドの中から、送信者と日時が一致するメールを探してください。${pickFromThread}${sentCheck}`);
    } else if (unverified) {
      lines.push(`- 注意: メールIDは画面の値をそのまま使っています。取得したメールの送信者と日時が一致するか確かめてください。一致しないときや取得できないときは、スレッドIDのスレッドの中から送信者と日時で探してください。${pickFromThread}${sentCheck}`);
    }
    return lines.join('\n');
  }

  // resolveMessageId の source から、メールIDを '-f:' 形式で照合できたかを判定する。
  function isMessageIdVerified(source) {
    return source === 'perm' || source === 'both';
  }

  const FIELD_LABELS = {
    messageId: 'メールID',
    threadId: 'スレッドID',
    subject: 'スレッド件名',
    sender: '送信者',
    date: '日時',
  };

  const REASON_MESSAGES = {
    'no-message': 'メールの上で右クリックしてください（件名やメールの外では取得できません）。',
    'missing-fields': 'メールを展開してから、そのメールの上で右クリックしてください。',
    'no-recent-contextmenu': '右クリックした情報が見つかりません。もう一度右クリックしてください。',
    'not-top-frame': 'この場所では取得できません。メールの見出しや本文の上で右クリックしてください。',
    'no-receiver': 'Gmailのタブを再読み込みしてから、もう一度試してください。',
    'exception': 'メール情報の取得中にエラーが起きました。Gmailを再読み込みしてください。',
    'copy-failed': 'クリップボードへのコピーに失敗しました。',
  };

  // コピーも失敗時の置き換えもできなかったときに付け足す注意。
  const STALE_CLIPBOARD_WARNING = 'クリップボードには前にコピーした内容が残っている可能性があります。貼り付けないでください。';

  // 失敗の知らせ。決まった文言と項目名だけで組み立て、ページから来た文字列は含めない。
  function failureMessage(response) {
    const reason = response && Object.prototype.hasOwnProperty.call(REASON_MESSAGES, response.reason)
      ? response.reason
      : 'exception';
    const missing = response && Array.isArray(response.missing)
      ? response.missing
        .filter((key) => Object.prototype.hasOwnProperty.call(FIELD_LABELS, key))
        .map((key) => FIELD_LABELS[key])
      : [];
    const detail = missing.length ? `（取得できなかった項目: ${missing.join('、')}）` : '';
    return REASON_MESSAGES[reason] + detail;
  }

  // 失敗時にクリップボードへ書く文面。前回コピーした別のメールの情報を貼り付けてしまわないようにする。
  function formatFailureForClipboard(message) {
    return `Gmailメール情報の取得に失敗しました。${message}`;
  }

  const api = {
    isAbsent,
    normalizeHexId,
    hexFromPermId,
    resolveMessageId,
    resolveThreadId,
    cleanText,
    validateMessageInfo,
    formatForClipboard,
    isMessageIdVerified,
    failureMessage,
    formatFailureForClipboard,
    STALE_CLIPBOARD_WARNING,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.GmailIds = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
