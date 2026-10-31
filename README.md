# Gmail ID for AI

Gmailで右クリックしたメールのIDと照合情報を、クリップボードへコピーするChrome拡張機能です。Gmailを読めるAIエージェントに貼り付けて、対象メールを指定できます。メール本文はコピーしません。

個人のGmailとGoogle Workspaceを対象にしています。動作するサイトは `https://mail.google.com/*` です。Chrome 116以降が必要です。画面表示とコピー文面は日本語です。

## 画面例

メールを開いて右クリックし、「AI用にメール情報をコピー」を選びます。

![架空のメール画面でコピー用の右クリックメニューを選ぶ](docs/images/screenshot-1-menu-ja-1280x800.png)

コピーが成功すると、画面下部に通知が出ます。画像右上のパネルは、コピー内容を示す説明用の表示です。拡張機能の画面には出ません。画像内のメールはすべて架空です。

![コピー成功の通知と、コピー内容を示す説明用パネル](docs/images/screenshot-2-copied-ja-1280x800.png)

## インストール

Chrome ウェブストア（公開後にリンクを追加します）。

ソースから使う場合は、次の手順で読み込みます。

1. このリポジトリをダウンロードし、必要ならZIPを展開します。
2. Chromeで `chrome://extensions` を開き、「デベロッパー モード」をオンにします。
3. 「パッケージ化されていない拡張機能を読み込む」を選び、リポジトリ内の `dist/gmail-id-for-ai` を指定します。
4. 開いているGmailのタブを再読み込みします。

ツールバーに拡張機能をピン留めすると、結果のバッジ（`OK` / `ERR`）も確認できます。読み込み方法は [Chromeの公式手順](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world#load-unpacked) を参照してください。

## 使い方

1. Gmailでスレッドを開き、対象のメールを展開します。
2. そのメールの送信者・日時の付近か本文の上で右クリックします。
3. 「AI用にメール情報をコピー」を選びます。
4. 「メール情報をコピーしました」と表示されたら、AIエージェントに貼り付けます。「このメールの返信案を考えて」などと依頼します。

AI側には、対象のGmailを読み取る機能とアクセス許可が必要です。コピー元とAIの接続先が同じアカウントか確認してください。取得したメールは件名・送信者・日時でも照合してください。この拡張機能自体はAIに接続しません。

受信トレイの一覧や、折りたたまれたメールでは使えません。情報の取得に失敗すると理由を表示し、クリップボードを失敗の文面で置き換えます。クリップボードへの書き込みにも失敗した場合は、前の内容が残る可能性を通知します。その場合は貼り付けないでください。

Google Workspaceのアカウントで使う場合は、組織の拡張機能導入・情報取り扱いのルールを確認してください。Gmailの画面構造に依存するため、画面の変更や表示条件によって取得できない場合があります。

## コピーする内容

通常は次の6行をコピーします。以下はテストでも使っている架空の値です。

```text
Gmailメール
- メールID: 123456789abcdef0
- スレッドID: 1111222233334444
- スレッド件名: 【架空】打ち合わせの件 📅日程
- 送信者: 山田 太郎 <taro@example.com>
- 日時: 2026年10月30日(金) 18:00
```

メールIDはGmail内部のID（16進数）です。メールヘッダーの `Message-ID` とは異なります。スレッドIDは会話全体を指します。URLや本文、受信者、添付ファイルはコピーしません。

送信者名がない場合や名前とアドレスが同じ場合は、メールアドレスだけを出力します。件名・名前・アドレス・日時の改行と連続する空白は1つの空白にまとめます。各値が300文字を超える場合は、先頭300文字に切り詰め、末尾に「…」を付けます。

自分が送ったメールと判定した場合は、末尾に次の行を付けます。

```text
- 種別: 自分が送ったメール
```

メールIDが取れない場合でも、自分が送ったメールではスレッド情報をコピーします。その場合の全文は次の形です。

```text
Gmailメール
- メールID: 取得できませんでした
- スレッドID: 1111222233334444
- スレッド件名: 【架空】打ち合わせの件 📅日程
- 送信者: 自分 <me@example.com>
- 日時: 2026年10月30日(金) 21:00
- 種別: 自分が送ったメール
- 注意: スレッドIDのスレッドの中から、送信者と日時が一致するメールを探してください。一致するメールが複数あるときは、どれか一つに決めずに確認してください。下書きではなく送信済みのメールであることも確かめてください。
```

自分が送ったメール以外で、メールIDを画面の別形式のIDと照合できなかった場合は、「（照合前）」と注意文を付けます。

```text
Gmailメール
- メールID: 123456789abcdef0（照合前）
- スレッドID: 1111222233334444
- スレッド件名: 【架空】打ち合わせの件 📅日程
- 送信者: 鈴木 次郎 <jiro@example.com>
- 日時: 2026年10月30日(金) 19:30
- 注意: メールIDは画面の値をそのまま使っています。取得したメールの送信者と日時が一致するか確かめてください。一致しないときや取得できないときは、スレッドIDのスレッドの中から送信者と日時で探してください。一致するメールが複数あるときは、どれか一つに決めずに確認してください。
```

失敗時は `Gmailメール情報の取得に失敗しました。` に理由を続けた文面になります。出力の定義は [整形処理](extension/lib/gmail-ids.js)、代表例は [E2Eの期待値](tests/e2e/expected.cjs) にあります。

## プライバシー

拡張機能はメール本文を読み取らず、コピーしません。外部通信、外部コードの読み込み、広告、分析ツールはありません。メールの送信・下書き保存・既読化など、メールを変更する操作もしません。

拡張機能は取得した情報をファイルやブラウザのストレージへ永続保存しません。右クリック時にID・件名・送信者・日時をページ内のメモリーに保持します。メニュー選択時の取得要求で消去し、次の右クリックでは置き換えます。ページの再読み込みや終了でも消えます。60秒を超えた情報はコピーに使いませんが、時間経過だけで自動消去する処理はありません。

コピー後の情報はクリップボードに残ります。クリップボード履歴や、貼り付け先のAIサービスによる扱いは、それぞれの設定と規約を確認してください。詳細は [プライバシーポリシー（日英）](PRIVACY.md) を参照してください。

## 権限

| 権限・設定 | 使用目的 |
|---|---|
| `contextMenus` | Gmailの右クリックメニューにコピー項目を追加します。 |
| `offscreen` | クリップボードへの書き込みを行う、非表示の拡張機能ページを作ります。 |
| `clipboardWrite` | コピーする文面をクリップボードへ書き込みます。 |
| コンテンツスクリプトの `https://mail.google.com/*` | 右クリックしたメールのIDと照合情報をGmailの画面から読み取ります。 |
| `action`（権限ではなく設定） | アイコンのバッジと説明文で結果を知らせます。 |

Gmailページへのアクセスは、メール本文を含むページ情報に触れられる権限です。本実装では抽出対象をIDと照合情報に限定しています。設定は [manifest.json](extension/manifest.json)、設計理由は [実装に関する知見](KNOWLEDGE.md#chrome拡張機能) にあります。

## 開発

ソースは `extension/`、Chromeに読み込む配布物は `dist/gmail-id-for-ai/` にあります。`dist/` はGit管理対象です。直接編集せず、ソースから再生成します。

```sh
sh scripts/build.sh
node --test tests/*.test.js
sh scripts/verify-e2e.sh
```

単体テストにはNode.js 18以降が必要です。E2EにはNode.js 20以降、npm、LinuxのXvfb・xauth・setsid、Python 3とPillowが必要です。実際の右クリックメニューを操作するにはxdotoolも導入してください。xdotoolがない場合は、メニューのクリックイベントを代用します。

E2Eスクリプトはビルドを行い、PlaywrightとChromiumが未導入なら取得します。この準備には通信が必要です。ブラウザでの検証には架空のGmail画面を使い、それ以外のWebリクエストを遮断します。結果はGit管理外の `test-output/e2e/` に保存します。手順と検証範囲は [検証手順](docs/verify/README.md) と [機能一覧](docs/verify/features/README.md) を参照してください。

ソースを更新した後は、ビルドを実行し、`chrome://extensions` で拡張機能を再読み込みしてください。Gmailのタブも再読み込みします。

### アイコン

SVG原稿とPNGは `extension/icons/` にあります。16・32pxには専用原稿を使い、48・128pxは共通原稿から作ります。次のコマンドには、導入済みの `tests/e2e/node_modules/playwright` と `.cache/ms-playwright/` のChromiumが必要です。これらはE2Eスクリプトが準備します。

```sh
sh scripts/build-icons.sh
sh scripts/build.sh
```

`sh scripts/build-icons.sh --preview` を実行すると、Git管理外の `test-output/gmail-id-icons-preview.png` に比較用画像も作ります。アイコン生成自体は外部通信を行いません。

実装の根拠と制約は [KNOWLEDGE.md](KNOWLEDGE.md)、検証範囲は [検証手順](docs/verify/README.md) にまとめています。

実Gmailの表示条件は、すべてを確認できているわけではありません。右クリックの記録を取りこぼすと、直前60秒以内に右クリックした別のメールの情報が使われる可能性があります。

## 問い合わせ

不具合や提案は [GitHub Issues](https://github.com/s9610/gmail-id/issues) へお願いします。実メールのURL・ID・件名・送信者・本文や、秘密情報は投稿しないでください。再現例には架空の値を使ってください。

## 商標

GmailはGoogle LLCの商標です。このプロジェクトはGoogleと提携しておらず、Googleが提供・承認したものではありません。アイコンはメールを表す一般的な封筒の見た目を参考にしています。

## ライセンス

MITライセンスで公開しています（[LICENSE](LICENSE)）。

## English

Gmail ID for AI is a Chrome MV3 extension that copies a right-clicked Gmail message's internal ID, thread ID, thread subject, sender and displayed date. Paste the text into an AI agent with access to the same Gmail account, then verify that the message details match. The extension does not connect to an AI service. Its interface and copied text are in Japanese.

Requires Chrome 116 or later. The Chrome Web Store link will be added after publication. To install manually, download and extract this repository, open `chrome://extensions`, enable Developer mode, and use **Load unpacked** to select `dist/gmail-id-for-ai`. Reload Gmail, open a thread, expand a message, right-click its header or body, and choose `AI用にメール情報をコピー`.

The extension does not read or copy message bodies, make network requests, persist message data, or modify mail. It temporarily holds metadata in page memory, and copied text remains on your clipboard. See the [English privacy policy](PRIVACY.md#privacy-policy-english). For Google Workspace accounts, check your organization's rules.

Report bugs or suggestions through [GitHub Issues](https://github.com/s9610/gmail-id/issues), using fictional data only. This project is released under the [MIT License](LICENSE). Gmail is a trademark of Google LLC. This project is not affiliated with or endorsed by Google. The icon uses a general envelope design.
