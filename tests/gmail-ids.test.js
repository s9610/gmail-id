// node --test tests/ で実行する。IDはすべて架空の値。
const test = require('node:test');
const assert = require('node:assert/strict');
const Ids = require('../extension/lib/gmail-ids.js');

test('欠落の扱い: null・空文字・文字列 undefined は欠落', () => {
  assert.equal(Ids.isAbsent(null), true);
  assert.equal(Ids.isAbsent(''), true);
  assert.equal(Ids.isAbsent('undefined'), true);
  assert.equal(Ids.isAbsent('x'), false);
});

test('16進数IDの正規化', () => {
  assert.equal(Ids.normalizeHexId('123456789ABCDEF0'), '123456789abcdef0');
  assert.equal(Ids.normalizeHexId(' 0fedcba987654321 '), 'fedcba987654321');
  assert.equal(Ids.normalizeHexId('xyz'), null);
  assert.equal(Ids.normalizeHexId('12345'), null);
  assert.equal(Ids.normalizeHexId('undefined'), null);
});

test('msg-f / thread-f の10進数を16進数に変換する（2^53を超える値も正確に）', () => {
  assert.equal(Ids.hexFromPermId('#msg-f:1311768467463790320', 'msg'), '123456789abcdef0');
  assert.equal(Ids.hexFromPermId('msg-f:12297848147757817309', 'msg'), 'aaaabbbbccccdddd');
  assert.equal(Ids.hexFromPermId('thread-f:1229801703532086340', 'thread'), '1111222233334444');
});

test('msg-a 形式や種類違いは変換しない', () => {
  assert.equal(Ids.hexFromPermId('#msg-a:r-1234567890', 'msg'), null);
  assert.equal(Ids.hexFromPermId('thread-a:r1234567890', 'thread'), null);
  assert.equal(Ids.hexFromPermId('thread-f:1229801703532086340', 'msg'), null);
  assert.equal(Ids.hexFromPermId('undefined', 'thread'), null);
});

test('メールID: 両方あり一致', () => {
  assert.deepEqual(
    Ids.resolveMessageId('123456789abcdef0', '#msg-f:1311768467463790320'),
    { id: '123456789abcdef0', conflict: false, source: 'both' },
  );
});

test('メールID: 先頭0の有無だけの違いは食い違いにしない', () => {
  assert.deepEqual(
    Ids.resolveMessageId('0fedcba987654321', '#msg-f:1147797409030816545'),
    { id: 'fedcba987654321', conflict: false, source: 'both' },
  );
});

test('メールID: 食い違うときは msg-f 側を使い、食い違いを知らせる', () => {
  assert.deepEqual(
    Ids.resolveMessageId('aaaabbbbccccdddd', '#msg-f:1311768467463790320'),
    { id: '123456789abcdef0', conflict: true, source: 'both' },
  );
});

test('メールID: どちらの値で決めたかを返す。msg-a だけなら決まらない', () => {
  assert.deepEqual(
    Ids.resolveMessageId(null, '#msg-f:1311768467463790320'),
    { id: '123456789abcdef0', conflict: false, source: 'perm' },
  );
  assert.deepEqual(
    Ids.resolveMessageId('123456789abcdef0', '#msg-a:r-1234'),
    { id: '123456789abcdef0', conflict: false, source: 'legacy' },
  );
  assert.deepEqual(Ids.resolveMessageId(null, '#msg-a:r-1234'), { id: null, conflict: false, source: null });
});

test('スレッドID: data-thread-perm-id が文字列 undefined でも legacy で決まる', () => {
  assert.deepEqual(
    Ids.resolveThreadId('1111222233334444', 'undefined'),
    { id: '1111222233334444', conflict: false, source: 'legacy' },
  );
});

test('テキストの整形: 改行・連続空白をまとめ、長すぎる値は切り詰める', () => {
  assert.equal(Ids.cleanText('  a\n\tb   c '), 'a b c');
  const long = Ids.cleanText('あ'.repeat(400));
  assert.equal(long.length, 301);
  assert.ok(long.endsWith('…'));
});

const valid = {
  messageId: '123456789ABCDEF0',
  messageIdVerified: true,
  sentByMe: false,
  threadId: '1111222233334444',
  subject: ' 打ち合わせの件\n',
  sender: { name: '山田 太郎', email: 'taro@example.com' },
  date: '2026年10月30日(金) 18:00',
};

const sent = {
  ...valid,
  messageId: 'fedcba987654321',
  messageIdVerified: false,
  sentByMe: true,
  sender: { name: '自分', email: 'me@example.com' },
};

test('検証: 正しい入力は正規化して通す', () => {
  const r = Ids.validateMessageInfo(valid);
  assert.equal(r.ok, true);
  assert.equal(r.data.messageId, '123456789abcdef0');
  assert.equal(r.data.subject, '打ち合わせの件');
});

test('検証: 欠けた項目名だけを返す', () => {
  const r = Ids.validateMessageInfo({ ...valid, threadId: 'undefined', sender: null, date: '' });
  assert.deepEqual(r, { ok: false, missing: ['threadId', 'sender', 'date'] });
  assert.equal(Ids.validateMessageInfo(null).ok, false);
});

test('整形: 仕様どおりの文面になる', () => {
  const r = Ids.validateMessageInfo(valid);
  assert.equal(Ids.formatForClipboard(r.data), [
    'Gmailメール',
    '- メールID: 123456789abcdef0',
    '- スレッドID: 1111222233334444',
    '- スレッド件名: 打ち合わせの件',
    '- 送信者: 山田 太郎 <taro@example.com>',
    '- 日時: 2026年10月30日(金) 18:00',
  ].join('\n'));
});

test('整形: 名前がないときはメールアドレスだけ', () => {
  const r = Ids.validateMessageInfo({ ...valid, sender: { name: '', email: 'taro@example.com' } });
  assert.match(Ids.formatForClipboard(r.data), /- 送信者: taro@example\.com$/m);
});

test('検証: 受信メールはメールIDが必須', () => {
  const r = Ids.validateMessageInfo({ ...valid, messageId: null });
  assert.deepEqual(r, { ok: false, missing: ['messageId'] });
});

test('検証: 自分が送ったメールはメールIDがなくても通す（スレッドIDは必須）', () => {
  const r = Ids.validateMessageInfo({ ...sent, messageId: null });
  assert.equal(r.ok, true);
  assert.equal(r.data.messageId, null);
  assert.equal(r.data.messageIdVerified, false);
  assert.deepEqual(
    Ids.validateMessageInfo({ ...sent, messageId: null, threadId: null }),
    { ok: false, missing: ['threadId'] },
  );
});

test('検証: 照合済みの印は true のときだけ、IDがあるときだけ付く', () => {
  assert.equal(Ids.validateMessageInfo({ ...valid, messageIdVerified: 'true' }).data.messageIdVerified, false);
  assert.equal(Ids.validateMessageInfo({ ...valid, sentByMe: 'true' }).data.sentByMe, false);
  const noId = Ids.validateMessageInfo({ ...sent, messageId: null, messageIdVerified: true });
  assert.equal(noId.data.messageIdVerified, false);
});

test('検証: 自分が送った印が true 以外なら、メールIDなしは中止', () => {
  for (const fake of ['true', 1, {}]) {
    assert.deepEqual(
      Ids.validateMessageInfo({ ...valid, messageId: null, sentByMe: fake }),
      { ok: false, missing: ['messageId'] },
    );
  }
});

test('照合済みの判定: msg-f 形式で決まったときだけ照合済み', () => {
  assert.equal(Ids.isMessageIdVerified(Ids.resolveMessageId('123456789abcdef0', '#msg-f:1311768467463790320').source), true);
  assert.equal(Ids.isMessageIdVerified(Ids.resolveMessageId('aaaabbbbccccdddd', '#msg-f:1311768467463790320').source), true);
  assert.equal(Ids.isMessageIdVerified(Ids.resolveMessageId(null, '#msg-f:1311768467463790320').source), true);
  assert.equal(Ids.isMessageIdVerified(Ids.resolveMessageId('123456789abcdef0', null).source), false);
  assert.equal(Ids.isMessageIdVerified(Ids.resolveMessageId('123456789abcdef0', '#msg-a:r-1').source), false);
  assert.equal(Ids.isMessageIdVerified(Ids.resolveMessageId(null, null).source), false);
});

test('整形: 自分が送ったメールは、照合前のIDでも印と注意を付けず種別だけ付ける', () => {
  const r = Ids.validateMessageInfo(sent);
  assert.equal(r.data.messageIdVerified, false);
  assert.equal(Ids.formatForClipboard(r.data), [
    'Gmailメール',
    '- メールID: fedcba987654321',
    '- スレッドID: 1111222233334444',
    '- スレッド件名: 打ち合わせの件',
    '- 送信者: 自分 <me@example.com>',
    '- 日時: 2026年10月30日(金) 18:00',
    '- 種別: 自分が送ったメール',
  ].join('\n'));
});

test('整形: 受信メールで照合前のIDは、印と注意を付けるが種別は付けない', () => {
  const text = Ids.formatForClipboard(Ids.validateMessageInfo({ ...valid, messageIdVerified: false }).data);
  assert.match(text, /^- メールID: 123456789abcdef0（照合前）$/m);
  assert.match(text, /^- 注意: メールIDは画面の値をそのまま使っています。/m);
  assert.ok(!text.includes('種別'));
  assert.ok(!text.includes('下書きではなく'));
});

test('整形: メールIDがない自分が送ったメールは、スレッド内で探すよう注意を付ける', () => {
  const r = Ids.validateMessageInfo({ ...sent, messageId: null });
  const text = Ids.formatForClipboard(r.data);
  assert.match(text, /^- メールID: 取得できませんでした$/m);
  assert.match(text, /^- 種別: 自分が送ったメール$/m);
  assert.match(text, /^- 注意: スレッドIDのスレッドの中から、送信者と日時が一致するメールを探してください。一致するメールが複数あるときは、どれか一つに決めずに確認してください。下書きではなく送信済みのメールであることも確かめてください。$/m);
});

test('整形: 照合済みの受信メールには種別・注意を付けない', () => {
  const text = Ids.formatForClipboard(Ids.validateMessageInfo(valid).data);
  assert.ok(!text.includes('種別'));
  assert.ok(!text.includes('注意'));
  assert.ok(!text.includes('照合前'));
});

test('失敗の知らせ: 決まった文言と項目名だけで、ページから来た文字列は含めない', () => {
  assert.equal(
    Ids.failureMessage({ reason: 'missing-fields', missing: ['threadId', 'sender'] }),
    'メールを展開してから、そのメールの上で右クリックしてください。（取得できなかった項目: スレッドID、送信者）',
  );
  const injected = Ids.failureMessage({ reason: '秘密の件名', missing: ['秘密の件名', 'date', '__proto__'] });
  assert.ok(!injected.includes('秘密'));
  assert.ok(injected.includes('日時'));
  assert.equal(Ids.failureMessage(undefined), Ids.failureMessage({ reason: 'exception' }));
  assert.equal(Ids.failureMessage({ reason: 'toString' }), Ids.failureMessage({ reason: 'exception' }));
});

test('失敗時のクリップボード文面は失敗と分かる形にする', () => {
  const text = Ids.formatFailureForClipboard(Ids.failureMessage({ reason: 'no-message' }));
  assert.match(text, /^Gmailメール情報の取得に失敗しました。/);
  assert.ok(!text.includes('メールID:'));
});
