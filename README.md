# Winter Bingo!
冬休みビンゴのWebアプリ。確定したUI（React/Vite/R3F）と、Hono + Cloudflare Workers + D1 + Durable Objects を接続しています。従来のデザイン試作用サイトとは別環境です。

## ローカル起動（Cloudflareアカウント不要）
Node.js 22 以上（検証時は Node.js 24）を推奨。Mac のターミナルで、展開したこのディレクトリへ移動してください。

```sh
npm ci
npm run db:sync:local
npm run dev
```

- ビンゴ: http://127.0.0.1:8787/
- 管理者画面: http://127.0.0.1:8787/admin.html
- 初期表示は10班・各25マス（すべて未登録）。メンター11名、メンバー36名が作成者・達成者の選択肢になる。
- 管理画面 `/admin` の「CMCA班を反映する」でピナ班の次にCMCA班（りょう・めるつ・おかゆ）を表示する。3人は通常のメンバーで、管理者権限は付与しない。
- 「CMCA班の参加を取り消す」で一覧・ランキング・集計から外れる。ミッションと達成履歴は再参加時に復元される。全体・今日の達成率の分母は参加時275マス、不参加時250マス。
- 同じローカルサーバーを複数タブで開けば同期を確認できる。
- DB は .wrangler/state に保存。再起動してもデータを保持。seed は班名・ニックネーム・役割を更新し、ミッションを保持する。
- UIのみのHMR開発は上記のWorkerサーバーを起動したまま別ターミナルで npm run dev:ui を実行。Vite の /api はローカルWorkerへ転送する。

### QR公開をローカルで確認
```sh
cp .dev.vars.example .dev.vars
```
自分のエディタで ADMIN_PASSWORD を長いランダムな値にし、REWARD_URL を HTTPS のテスト用URLにする。値をチャット・Git・公開ファイルに貼らない。.dev.vars を変更したら Worker を再起動。
管理者画面でそのパスワードを入力して公開ON → ビンゴカード下の「カードを裏返す」を押す。QR非公開時、URLとQR画像はAPIから取得できない。正式な背景URLが未設定なら公開不可。

## 環境ごとのDB

| 環境 | 起動コマンド | 保存先・DB | 名簿 |
| --- | --- | --- | --- |
| ローカル開発 | `npm run dev` | `.wrangler/state` | 通常47名＋CMCA班3名 |
| ローカルのメンターテスト | `npm run dev:staging` | `.wrangler/staging` | 通常47名＋CMCA班3名 |
| Cloudflareテスト | `npm run deploy:staging` | winter-bingo-staging | 通常47名＋CMCA班3名 |
| Cloudflare本番 | `npm run deploy` | winter-bingo-production | 通常47名＋CMCA班3名 |

次の起動コマンドはローカルのテスト用DBにマイグレーションと名簿同期を自動適用する。既存の開発DBと進捗は保持される。

```sh
npm run dev:staging
```

テスト画面は http://127.0.0.1:8788/ 。10班にメンター11名・メンバー36名と班ごとの25マスを用意する。seedの再実行はミッションを消さない。テスト環境も本番と同じログイン不要・自己申告の操作方式とする。

管理画面を開くとログインモーダルが表示される。対象環境の `ADMIN_PASSWORD` を一度入力すると、QRと2枚目の公開、CMCA班の参加を切り替えられる。再読み込み時は再入力する。

QRのローカル設定は開発用の `.dev.vars` とテスト用の `.dev.vars.staging` を分ける。テスト側でQRを確認する場合は `.dev.vars.example` を `.dev.vars.staging` にコピーして値を設定する。テスト用ファイルがなければWranglerは `.dev.vars` を読むため、両環境で別の秘密値を使う場合は必ずテスト用ファイルを作る。ファイル変更後は再起動する。

## Cloudflareへの更新

本番サイトは [冬休みビンゴ](https://aut-school-winter-bingo.kinon-school.workers.dev/) 。本番Worker名は `aut-school-winter-bingo`、本番D1名は `winter-bingo-production`。

テスト環境と本番環境は構築済みで、それぞれ専用のWorkerとD1を使用する。ローカル確認後に変更をmainへpushし、テスト環境は `npm run deploy:staging`、実機確認後の本番反映は `npm run deploy` を実行する。各コマンドはビルド、対象DBへのマイグレーションと名簿同期、Workerのデプロイを順に行う。

管理者パスワードの変更や正式なQRリンク先の登録には `npx wrangler secret put ADMIN_PASSWORD --env production` または `npx wrangler secret put REWARD_URL --env production` を使う。テスト環境では `--env staging` を指定する。

## Discord通知

ミッションの達成（1件ずつ）と季節の切り替わり（日本時間 2026/12/26 0:00・2027/1/1 0:00）を、Discordのウェブフックで投稿する。季節の通知は本番だけで動く。

1. Discordの「チャンネルの編集」→「連携サービス」→「ウェブフック」で、投稿先のチャンネルのウェブフックを作り、URLをコピーする。テスト用と本番用は別のチャンネルにする。
2. `npx wrangler secret put DISCORD_WEBHOOK_URL --env staging`（本番は `--env production`）を実行し、入力を求められたらURLを貼り付ける。URLを知る人は誰でも投稿できるため、チャット・Gitに貼らない。

登録するまでは何も投稿しない。通知を止めるときは `npx wrangler secret delete DISCORD_WEBHOOK_URL --env production` を実行する。文面は `worker/notify.ts` で変更する。詳細は[設計書](docs/superpowers/specs/2026-12-23-discord-notify-design.md)を参照。

## 2枚目のビンゴカード

管理画面で「2枚目を公開する」を押すと、1枚目の進捗にかかわらず、参加中の全班がカード右下で1枚目と2枚目を切り替えられる。初期状態は非公開。非公開に戻すと2枚目はランキングから外れ、再公開すると保存済みのミッションと達成状況が戻る。

トップのカード一覧、全体達成率、今日の達成率は1枚目のみを使う。ランキングは公開中のカードを合算し、両方完成すると200%・24ラインになる。

ローカル用のトップレベル設定はそのまま維持している。リモート操作時は必ず対象の `--env` を指定する。各環境のQR公開状態とWebSocket接続も別WorkerのDurable Objectへ保存される。

## データと安全性
ユーザーの方針どおり一般操作はログインなし・自己申告。作成者・達成者の同班所属はサーバーで検証するが、実際の操作者本人を認証することはできない。URLを知る人が閲覧・変更できるため、サイトの共有範囲はスクールの運用方針に従う。ニックネームと班所属を含む初期名簿は、公開了承のうえでGitHubで管理する。noindexは検索対策にすぎず、アクセス制御ではない。学校の運用上必要なら共有用アクセス制限を公開前に検討する。

管理者パスワード・お年玉URL・DiscordのウェブフックURLはWorkerのsecret、公開フラグはDurable Objectの永続ストレージ。D1にテーブルを追加せずにQR公開状態を管理。

## ドキュメント
- DESIGN.md: 現行のUIデザイン基準
- [達成モーダルの仕様](docs/superpowers/specs/mission-completion-message.md)
- SYSTEM.md: 本番用のDB・API・リアルタイム同期・実装上の制約
- migrations/0001_initial.sql: 4テーブルのDB定義
- seed/roster.sql: 11班50名のニックネーム入り初期名簿。GitHubに含まれ、clone後にそのままDB初期化に利用できる

## 検証状況
達成モーダルとスマホのナビ表示を含むコミット `9875ff6` はテスト環境で実機確認後、本番に反映済み。公開後に両環境の配信ファイルの一致と本番の状態APIの応答を確認した。
ローカルの実際のD1/Worker/DOエミュレータで10班47名・初期空マス、登録、他班拒否、同時編集の競合検知、達成・取り消し、編集リセット、シャッフル時の達成日時維持、削除、QR公開/非公開と管理者認証、WebSocket通知を確認。TypeScript検査とViteビルドも成功。カードの更新ルール（`worker/bingo.ts`）は `npm test` で検証できる（Node.js 22.18以上。名簿は架空データ）。実端末でのQR読み取りは未検証。

### stagingの管理者テスト操作
管理者画面で「まっさらな状態」「中盤のサンプル」と季節（クリスマス・年末・正月・自動）を選べる。進捗の操作は参加中の班の公開中のカードにあるミッションを置き換え、名簿を保持する。中盤のサンプルは約半数の班の1枚目に20件ずつのミッションを登録し、達成数に差をつける。季節は参加者の画面に同期し、表示だけを変更する。日付に基づくお助け達成の条件は実際の日付を使う。stagingの TEST_CONTROLS=true で有効になり、本番では無効。

### 名簿の更新

名簿を編集して `npm run deploy:staging`（テスト）または `npm run deploy`（本番）を実行すると、ビルド → 対象DBのマイグレーション → 名簿同期 → Worker公開の順に処理する。毎回、固定キーを使って同期し、既存のミッションや達成状況を保持する。ビルドやDB同期が失敗した場合は、その後の処理を停止する。Worker公開だけが失敗した場合、完了済みのDB更新は残るため、修正後に同じコマンドを再実行する。

名簿だけを更新する場合は、次の同期コマンドを使う。`wrangler deploy` を直接実行した場合は自動同期されない。

| 対象 | コマンド |
| --- | --- |
| ローカル開発 | `npm run db:sync:local` |
| ローカルのテスト環境 | `npm run db:sync:staging:local` |
| Cloudflareのテスト環境 | `npm run db:sync:staging` |
| Cloudflareの本番環境 | `npm run db:sync:production` |

`seed/roster.sql` のメンバー行は `(roster_key, group_id, name, role)` の順。たとえば `('A-01','A','くどう','mentor')` のニックネームを変える場合は3番目だけを編集する。同じ人物の `roster_key` は変更せず、新しい人物には未使用のキーを割り当てる。キーは名前変更後も保持し、再利用しない。班名はgroupsのnameを編集し、班のidを維持する。

同期は既存の数値IDを保持し、ミッション本文・配置・作成者ID・達成者ID・達成日時を保持する。追加メンバーも登録できる。ファイルから削除した人物や班はDBに残る。既存のミッションに関係する人物の班移動は外部キー制約で拒否される。削除やそのような班移動が必要な場合は履歴の扱いを決めてから個別に移行する。D1を直接更新した場合は状態キャッシュの更新後に画面へ反映される（SYSTEM.md「リアルタイム同期」参照）。

初回の0002マイグレーションは従来の班とニックネームの組み合わせで固定キーを設定する。DBを直接編集して従来の名前を変更していた場合は、同期前に該当人物の対応を確認する。

## くどう・ももんぐ班への統合

0003の適用前に対象DBをバックアップする。C班のカードとミッション・達成履歴を削除し、メンバーはIDと roster_key を維持してA班へ移す。Cは欠番とし、旧カードURLの group=C は group=A に読み替える。A班の進捗と隠し絵を引き継ぐ。
