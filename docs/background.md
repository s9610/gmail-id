# メールを指定するための設計背景

Gmailで開いているメールをAIエージェントに指定するには、対象を識別する情報が必要になる。この拡張機能はGmail内部のメールIDとスレッドIDをコピーし、照合用に送信者・日時・スレッド件名を添える。

## URL・IDの扱い

次の3種類のIDを区別する。

| 種類 | 用途 | この拡張機能 |
|---|---|---|
| ヘッダーの `Message-ID` | Gmailの `rfc822msgid:` 検索で対象を探す | 取得しない |
| Gmail内部のメールID | Gmail APIの `users.messages.get` などで個別メールを取得する | メールIDとしてコピーする |
| Gmail内部のスレッドID | Gmail APIの `users.threads.get` などで会話を取得する | スレッドIDとしてコピーする |

Gmail APIのメッセージには `id` と `threadId` が別々に定義されている。ヘッダーの `Message-ID` はこれらとは別に扱う。[Gmail API Message](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages)、[Gmailの検索演算子](https://support.google.com/mail/answer/7190?hl=ja)

Gmail APIの取得処理にはメールIDまたはスレッドIDと認可が必要になる。AIエージェントへIDを渡すだけではアクセス権は増えない。利用するGmail連携が受け付ける形式を確認し、コピー元と接続先アカウントを合わせる。[users.messages.get](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/get)、[users.threads.get](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.threads/get)

ブラウザURL中の文字列を、そのまま内部IDとして扱わない。本実装が使う画面属性と変換条件は [KNOWLEDGE.md](../KNOWLEDGE.md) にまとめる。

## 照合情報を添える理由

AIエージェントが取得したメールを、送信者・日時・スレッド件名で確認できるようにする。スレッド件名は個々の返信メールの件名とは異なる場合がある。また、画面の日時だけでは同じ分に届いた複数のメールを区別できない場合がある。複数の候補が一致したときは、1件へ決めつけずに確認する。

## データの扱い

拡張機能はメール本文をコピーせず、AIサービスへの送信も行わない。コピーした情報をどこに貼り付けるかは利用者が決める。Google Workspaceアカウントで使う場合は、所属組織のルールを確認する。

実際の出力形式は [READMEの「コピーする内容」](../README.md#コピーする内容)、実装上の制約は [KNOWLEDGE.md](../KNOWLEDGE.md)、データ処理の説明は [PRIVACY.md](../PRIVACY.md) を参照。
