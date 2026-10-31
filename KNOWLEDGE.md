# 実装に関する知見

公式仕様と、この拡張機能の実装上の判断を分けて記す。IDの用途は [設計背景](docs/background.md) を参照。

## Chrome拡張機能

Service WorkerはDOMへアクセスできない。本実装は `offscreen` 権限と理由 `CLIPBOARD` を使い、非表示のドキュメントへコピー処理を依頼する。offscreenドキュメントが利用できる拡張機能APIは `runtime` に限られるため、メッセージでやり取りする。[Chrome公式 offscreen API](https://developer.chrome.com/docs/extensions/reference/api/offscreen)

`runtime.getContexts()` はChrome 116で追加された。本実装はこのAPIでoffscreenドキュメントの有無を確かめるため、最低バージョンを116にしている。[Chrome公式 offscreen API](https://developer.chrome.com/docs/extensions/reference/api/offscreen)

Chromeの公式クリップボードサンプルは `offscreen` と `clipboardWrite` を宣言し、`document.execCommand('copy')` を使う。本実装もこの構成を採用する。[公式サンプルのmanifest](https://github.com/GoogleChrome/chrome-extensions-samples/blob/main/functional-samples/cookbook.offscreen-clipboard-write/manifest.json)、[コピー処理](https://github.com/GoogleChrome/chrome-extensions-samples/blob/main/functional-samples/cookbook.offscreen-clipboard-write/offscreen.js)

`content_scripts.matches` はコンテンツスクリプトを実行するサイトを指定し、権限警告の対象になる。本実装の対象は `https://mail.google.com/*` のみ。[Chrome公式 Content scripts](https://developer.chrome.com/docs/extensions/reference/manifest/content-scripts)

## Gmailの画面からの取得

以下は [gmail-dom.js](extension/lib/gmail-dom.js) が参照する画面上の要素。Gmail APIの公開仕様ではなく、本実装が依存するDOMの構造として扱う。

| 情報 | 主な取得元 |
|---|---|
| メールID | 右クリックした要素の祖先にある `data-legacy-message-id` と `data-message-id` |
| スレッドID | 近くの見出しの `data-legacy-thread-id` と `data-thread-perm-id` |
| スレッド件名 | スレッド見出しの文字列。画像の `alt` も含める |
| 送信者 | メール内の `span.gD[email]` など。`name` と `email` 属性を使う |
| 日時 | メール内の `span.g3` など。`title` 属性を優先する |

取得処理は、右クリックしたメールとその祖先の範囲から探す。スレッドの見出しは表示中のものに絞り、複数ある場合は対象を決めない。これにより、非表示で残っている別スレッドの要素を選ぶことを避ける。

## IDの変換

[gmail-ids.js](extension/lib/gmail-ids.js) は、`msg-f:` / `thread-f:` の10進数を `BigInt` で16進数へ変換する。`data-legacy-*` と異なる場合は、変換した値を優先する。`msg-a:` / `thread-a:` は変換対象にしない。

`data-message-id` が `msg-a:` 形式の場合は、自分が送ったメールとして扱う。メールIDがなくても、スレッドID・件名・送信者・日時が揃えばコピーできる。送信済みかどうかの確認は、文面を受け取る側で行う必要がある。

「照合前」の印は、受信メールのIDを `data-legacy-message-id` だけから取った場合に付ける。`msg-f:` 形式から取れた場合や、自分が送ったメールには付けない。これは実装上の条件であり、AI側で取得したメールとの一致を保証しない。

## データの保持

[content.js](extension/content.js) は、右クリック時に取得したIDと照合情報をメモリに保持する。メニューから要求されると、その記録を取り出して消す。記録から60秒を超えていればコピーに使わない。60秒経過だけで記録を消すタイマーはない。

[offscreen.js](extension/offscreen.js) は、書き込み用テキスト欄を処理後に空にする。クリップボードに書いた文字列を消す処理はない。拡張機能は `chrome.storage` などの永続保存APIを使わない。

## 検証の範囲

[単体テスト](tests/gmail-ids.test.js) はIDの変換や文面を確認する。[E2E検証](docs/verify/README.md) は架空画面を使い、実拡張の右クリックメニューからコピー・通知・バッジを確認する。

これらは実GmailのDOMの互換性や、AIエージェントのメール取得を保証しない。検証に含まれない項目は [検証手順の「注意点」](docs/verify/README.md#注意点) を参照。
