# Gmail ID for AI プライバシーポリシー

## プライバシーポリシー（日本語）

最終更新日: 2026年10月31日

Gmail ID for AI（以下「本拡張機能」）は、メールを特定するための情報を端末内で処理します。開発者による情報の収集や外部への送信は行いません。

### 1. 扱う情報

本拡張機能は、Gmail（`https://mail.google.com/*`）でメールを右クリックした時点で、そのメールのメールID、スレッドID、スレッド件名、送信者の名前とメールアドレス、表示された日時を画面から読み取ります。画面上のID形式から、自分が送ったメールかどうかも判定します。メール本文は読み取らず、コピーしません。

### 2. 情報の使い方

読み取った情報は、ユーザーが「AI用にメール情報をコピー」を選んだときに、端末のクリップボードへコピーするために使います。本拡張機能からAIサービスへ送信する機能はありません。

### 3. 保存と送信

本拡張機能は、情報をサーバーや第三者へ送信しません。外部と通信する機能はありません。取得した情報をファイルやブラウザのストレージに永続保存することもありません。

直前に右クリックしたメールの情報は、ページ内のメモリーに保持します。メニュー選択時の取得要求で保持した情報を消去し、次の右クリックでは置き換えます。ページの再読み込みや終了でも消えます。60秒を超えた情報はコピーに使いませんが、時間経過だけで自動消去する処理はありません。クリップボードへの書き込みに使う非表示ページの入力欄は、書き込み処理の後に空にします。

コピーした情報は、端末のクリップボードに残ります。

### 4. 第三者への提供

本拡張機能は、情報を販売したり、第三者へ送信したりしません。広告や分析のツールは使いません。外部のコードも読み込みません。

### 5. Gmailへの変更

メールの送信、下書きの保存、既読化など、メールの内容や状態を変更する操作はしません。操作結果を知らせる通知をGmailの画面に表示します。

### 6. ユーザーへの注意

クリップボードの内容を他のサービスへ貼り付けるかどうかは、ユーザーが決めます。貼り付け先のAIサービスなどによる情報の扱いは、そのサービスの規約を確認してください。クリップボードの履歴を残すツールを使っている場合は、その設定も確認してください。

### 7. 変更

このポリシーを変更する場合は、このページを更新します。

### 8. お問い合わせ

[GitHub Issues](https://github.com/s9610/gmail-id/issues) で受け付けます。公開の窓口なので、実メールのURL・ID・件名・送信者・本文や秘密情報は投稿しないでください。

## Privacy policy (English)

Last updated: October 31, 2026

Gmail ID for AI ("the extension") processes information on your device to identify an email. The developer does not collect this information, and the extension does not transmit it externally.

### 1. Information the extension handles

When you right-click an email in Gmail (`https://mail.google.com/*`), the extension reads its message ID, thread ID, thread subject, sender name and email address, and displayed date from the page. It also uses the on-screen ID format to determine whether the message was sent by you. It does not read or copy the message body.

### 2. How the information is used

The information is used to copy the message details to your device's clipboard when you select `AI用にメール情報をコピー`. The extension has no feature that sends information to an AI service.

### 3. Storage and transmission

The extension does not send information to a server or a third party. It has no network features and does not persist the information in files or browser storage.

Details of the most recently right-clicked message are held in page memory. This record is cleared when the menu action requests it, replaced on the next right-click, and removed when the page reloads or closes. Information older than 60 seconds is not used for copying, but elapsed time alone does not automatically erase it. The text field in the hidden page used for clipboard writing is cleared after the write attempt.

Copied information remains on your device's clipboard.

### 4. Sharing

The extension does not sell information or transmit it to third parties. It uses no advertising or analytics tools and loads no remote code.

### 5. Changes to Gmail

The extension does not send mail, save drafts, mark mail as read, or otherwise change message content or state. It displays a notification on the Gmail page to report the result of the operation.

### 6. Your clipboard

You decide whether to paste clipboard contents into another service. Check the terms of any service, such as an AI service, where you paste the text. If you use a clipboard history tool, check its settings as well.

### 7. Changes to this policy

Any changes will be posted on this page.

### 8. Contact

Use [GitHub Issues](https://github.com/s9610/gmail-id/issues). This is a public channel. Do not post real email URLs, IDs, subjects, senders, bodies, or secrets.
