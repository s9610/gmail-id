# 検証手順

リポジトリのルートで、次の1コマンドを実行します。

```sh
sh scripts/verify-e2e.sh
```

拡張機能をビルドし、架空のGmail画面で右クリックからコピーまで確認します。
コピーした全文、通知、バッジが期待どおりなら成功します。
一つでも一致しなければ、終了コードは0以外になります。

[機能一覧](features/README.md) に確認範囲をまとめています。

## 必要な環境

Linux、Node.js 20以降、npm、`xvfb-run`、Xvfb、`xauth`、`setsid` を使います。
専用画面の撮影には、Python 3とPillowの `ImageGrab` が必要です。
実際のメニューの選択には `xdotool` を使います。なければ代替方法を使います。
Playwrightと専用Chromiumは、コマンドが不足分を導入します。
OSのパッケージは導入しません。

- npmの依存先は `tests/e2e/node_modules/` です。
- Playwrightのバージョンは `1.58.2` です。
- npmのキャッシュは `.cache/npm/` です。
- Chromiumの保存先は `.cache/ms-playwright/` です。
- 初回の依存導入とブラウザの取得には通信が必要です。
- 導入済みなら再利用します。ロックファイルが変わった場合は依存を更新します。

通常の単体テストは、次のコマンドで別に実行できます。

```sh
node --test tests/*.test.js
```

## 起動と事前確認

`scripts/verify-e2e.sh` は、次の順で進めます。

1. `scripts/build.sh` で `dist/gmail-id-for-ai/` を作り直す。
2. 不足している依存とChromiumをリポジトリ内に導入する。
3. ビルド済みのmanifestと、4サイズのアイコンPNGを確認する。
4. 専用のXvfbと一時プロファイルでChromiumを起動する。
5. 拡張機能のService Workerが起動したことを確認する。
6. `chrome://extensions` でアイコンを撮影する。
7. 架空の画面を開き、各機能を確認する。

事前確認では、名前が `Gmail ID for AI`、バージョンが `0.1.0` であることを確認します。
権限は `contextMenus`、`offscreen`、`clipboardWrite` の3つです。
コンテンツスクリプトの対象は `https://mail.google.com/*` だけです。
これらが変わった場合は、期待値との差を調べてから確認処理を更新します。

アイコンの事前確認では、`dist/gmail-id-for-ai/icons/` の `icon16.png`、`icon32.png`、`icon48.png`、`icon128.png` の存在と寸法を確認します。
PNGのIHDRをNode.jsで読み、幅と高さが各サイズに一致するか調べます。
単体テストでは、manifestの `icons` と `action.default_icon` の参照先、元のPNGの寸法、ビルド前後のバイト一致も確認します。

## 操作と確認範囲

`tests/fixtures/gmail-thread.html` を使います。
Playwrightのリクエスト処理で、GmailのURLに架空の画面を返します。
実際のGmailにはアクセスしません。
架空の画面以外のリクエストは中止します。
ページ内の画像は、HTMLに含むデータだけを使います。
fixtureにある抽出確認用のスクリプトは、ページの実行制限で止めます。
メール情報を取り出すのは、読み込んだ拡張機能だけです。
アドレスは `example.com`、IDと件名は架空の値です。

リクエストとWebSocketは、確認側の処理で遮断します。
架空の外部URLへの要求を一度作り、送信前に中止されたことを確かめます。
Chromiumには接続不能なプロキシと名前解決の遮断も設定します。

| 確認する動作 | 方法 |
|---|---|
| 通常の受信メール | `/mail/u/0/` でコピーした全文を比較する |
| 2つ目のアカウントのURL | `/mail/u/1/` でも同じコピーができるか確認する |
| 自分が送ったメール | IDありの文面と、IDなしの注意文を比較する |
| 照合前の受信メール | 印と注意文を含む全文を比較する |
| メールの外での失敗 | 成功後のクリップボードを失敗文で置き換えるか確認する |
| 通知とバッジ | ページ内の通知、`OK` / `ERR`、アイコンの説明文を確認する |

右クリックは `page.mouse` で行います。
拡張機能の `contextmenu` リスナーが対象を記録します。
情報の抽出、Service Workerとの通信、offscreenページからのコピーは、読み込んだ拡張機能の処理です。
確認用ブラウザのGmailオリジンに読み書きの許可を与え、`navigator.clipboard.readText()` で読みます。
拡張機能に権限は追加しません。
実際に読んだ内容を、`expected.cjs` に固定した期待文と比較します。

Chromeの右クリックメニューは、ページのHTMLではありません。
専用Xvfb上の `xdotool` で実際のメニューを選ぶ方法を先に試します。
キーは `End`、`Up`、`Up`、`Return` の順に送ります。
現在のメニューでは「Inspect」「View page source」の上に拡張機能の項目があります。
先頭ケースで選べなかった場合はメニューを閉じ、Service Workerの `handleClick()` を呼びます。
この場合も、実際のタブID、メニューID、フレームID、ページURLを渡します。
代替するのはメニュー項目を選ぶ部分です。
実際に使った方法は、各実行の結果ログで確認します。
実際のメニューで一度成功した後に選択できなくなった場合は、その実行を失敗にします。
メニューの並びが変わった場合は、`native-menu.png` を見てキー操作を見直します。

## 証拠

実行ごとに `test-output/e2e/` の日時付きフォルダへ保存します。
日時は日本時間の24時間表記です。
コマンドの最後に、その実行の保存先を表示します。

| ファイル | 内容 |
|---|---|
| `00-extension-icon.png` | `chrome://extensions` に表示された拡張機能のアイコン |
| `<ケースID>-right-click.png` | 右クリック後のページ |
| `<ケースID>-native-menu.png` | 右クリックメニューを含む専用画面 |
| `<ケースID>-after-copy.png` | コピー結果の通知が出ているページ |
| `<ケースID>-clipboard.txt` | 実際に読み取ったクリップボードの全文 |
| `result.json` | 事前確認、各ケースの結果、実測値、メニューの選択方法、要求の遮断記録 |
| `result.txt` | 実行結果の短い記録 |
| `setup.log` | 依存の導入記録 |
| `xvfb.log` | 専用画面の起動記録 |

ケースIDは `01-received-u0`、`02-received-u1`、`03-sent`、`04-sent-without-id`、`05-unverified`、`06-outside` です。
代替方法で右クリックをやり直した画像には、`-fallback` が付きます。
途中で失敗した場合は、可能なら `failure.png` も保存します。
起動や依存導入に失敗した場合は、結果JSONや画像がない場合があります。

画像だけではクリップボードの内容は分かりません。結果ログの実測値も確認します。
ページの画像にはChromeのメニューやツールバーが入りません。
実際のメニューは `native-menu.png` を確認します。
出力先はGit管理外です。

## 後片付け

成功時も失敗時も、この実行で起動したChromiumを閉じます。
一時プロファイルを削除し、専用Xvfbを終了します。
プロファイルとXDGの設定・キャッシュは、実行フォルダの `runtime/` に置きます。
一時ファイルは `test-output/tmp-XXXXXX/` に置きます。
Chromiumのソケット名の長さ制限に収めるため、短いパスにしています。
最後に両方のフォルダを削除します。
共有ディスプレイや、普段使っているChromeは操作しません。
証拠、npmの依存、Chromiumのキャッシュは残します。

強制終了やOS停止では、後片付けが完了しない場合があります。
その場合は、該当する実行のプロセスが終了したことを確認してから、一時プロファイルを削除します。
他のChromeやXvfbのプロセスをまとめて終了しないでください。

## 補助ファイル

| ファイル | 役割 |
|---|---|
| `scripts/build-icons.sh` | SVGから4サイズのPNGを作る。`--preview` で見比べ用の画像も作る |
| `scripts/build-icons.cjs` | Chromiumで透過PNGを描画し、寸法を確認する |
| `scripts/build.sh` | 拡張機能の読み込み用フォルダを作る |
| `scripts/verify-e2e.sh` | 導入、起動、検証、後片付けをまとめて実行する |
| `tests/e2e/verify.cjs` | 事前確認、ブラウザ操作、結果保存を行う |
| `tests/e2e/expected.cjs` | コピー結果の期待文を定義する |
| `tests/e2e/package-lock.json` | 検証用の依存を固定する |
| `tests/fixtures/gmail-thread.html` | 架空のメールを置く |
| `tests/gmail-ids.test.js` | ID変換や文面の分岐を単体で確認する |
| `tests/icons.test.js` | manifestの参照先、PNGの寸法、ビルド前後の一致を確認する |

`dist/` は手で編集しません。修正する場合はソースを直して再実行します。

アイコンの生成には、導入済みのPlaywrightと専用Chromiumを使います。
`sh scripts/build-icons.sh --preview` は、4サイズのPNGに加え、`test-output/gmail-id-icons-preview.png` に比較用の画像を保存します。
この画像はGit管理外です。

## 注意点

- Google Chrome stableは使いません。Playwrightの専用Chromiumを使います。
- 共有画面を使わず、`xvfb-run -a` で専用画面を作ります。
- Gmailへのログイン、実メールの読み取り、AIによる取得は確認しません。
- Gmailの実際の画面構造が変わっても、架空の画面での確認は通る場合があります。
- 導入時の権限警告、Chromeのピン留め表示、クリップボード書き込み拒否は、この検証に含みません。
- 個人GmailとGoogle Workspaceは同じ対象URLです。この検証はアカウントの種類を判別しません。
- Google Workspaceアカウントでは、所属組織の利用規則を確認してください。

## 公式資料

- 拡張機能の読み込みには、Playwright同梱のChromiumと永続コンテキストを使います。[Playwrightの拡張機能テスト](https://playwright.dev/docs/chrome-extensions)
- `route()` では、Service Workerが処理した要求を捕捉できません。ページ側のService Workerを `block` にする設定を使います。[Playwrightのリクエスト処理](https://playwright.dev/docs/api/class-browsercontext#browser-context-route)
- 拡張機能をブラウザに読み込み、利用者の操作と結果を確認します。この検証ではクリップボードの全文と通知を確認します。[Chrome拡張機能のE2Eテスト](https://developer.chrome.com/docs/extensions/how-to/test/end-to-end-testing)
- アイコンはPNGで用意し、`icons` と `action.default_icon` にサイズ別のパスを指定します。[Chromeのicons設定](https://developer.chrome.com/docs/extensions/reference/manifest/icons)、[actionのアイコン設定](https://developer.chrome.com/docs/extensions/reference/api/action)
