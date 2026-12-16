# Winter Bingo!
冬休みビンゴの本番向けローカル開発版。確定したUI（React/Vite/R3F）と、Hono + Cloudflare Workers + D1 + Durable Objects を接続しています。従来のデザイン試作用サイトとは別環境です。

## ローカル起動（Cloudflareアカウント不要）
Node.js 22 以上（検証時は Node.js 24）を推奨。Mac のターミナルで、展開したこのディレクトリへ移動してください。

```sh
npm ci
npm run db:migrate:local
npm run db:seed:local
npm run dev
```

- ビンゴ: http://127.0.0.1:8787/
- 管理者画面: http://127.0.0.1:8787/admin.html
- 初期状態は11班・各25マス（すべて未登録）。メンター11名、メンバー36名が作成者・達成者の選択肢になる。
- 同じローカルサーバーを複数タブで開けば同期を確認できる。
- DB は .wrangler/state に保存。再起動してもデータを保持。seed は繰り返してもミッションを上書きしない。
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
| ローカル開発 | `npm run dev` | `.wrangler/state` | 全47名 |
| ローカルのメンターテスト | `npm run dev:staging` | `.wrangler/staging` | 全47名 |
| Cloudflareテスト | `npm run deploy:staging` | winter-bingo-staging | 全47名 |
| Cloudflare本番 | `npm run deploy` | winter-bingo-production | 全47名 |

ローカルのテスト用DBは次の手順で初期化する。既存の開発DBと進捗は保持される。

```sh
npm run db:migrate:staging:local
npm run db:seed:staging:local
npm run dev:staging
```

テスト画面は http://127.0.0.1:8788/ 。11班にメンター11名・メンバー36名と班ごとの25マスを用意する。seedの再実行はミッションを消さない。テスト環境も本番と同じログイン不要・自己申告の操作方式とする。

管理画面を開くとログインモーダルが表示される。対象環境の `ADMIN_PASSWORD` を一度入力すると、そのページでQR公開状態を変更できる。再読み込み時は再入力する。

QRのローカル設定は開発用の `.dev.vars` とテスト用の `.dev.vars.staging` を分ける。テスト側でQRを確認する場合は `.dev.vars.example` を `.dev.vars.staging` にコピーして値を設定する。テスト用ファイルがなければWranglerは `.dev.vars` を読むため、両環境で別の秘密値を使う場合は必ずテスト用ファイルを作る。ファイル変更後は再起動する。

## Cloudflare環境の準備

stagingのDB作成・デプロイは実施済み。`wrangler.jsonc` の `env.staging` と `env.production` にそれぞれ別のWorker名・D1・Durable Objectを定義している。productionのdatabase_idは仮IDなので、本番準備時に実際のIDへ置換する。

1. `npx wrangler login` で認証する。
2. `npx wrangler d1 create winter-bingo-staging` と `npx wrangler d1 create winter-bingo-production` でDBを作成し、それぞれの環境のIDを設定する。
3. テストは `npx wrangler d1 migrations apply DB --env staging --remote`、本番は `npx wrangler d1 migrations apply DB --env production --remote` で初期化する。
4. テストは `npx wrangler d1 execute DB --env staging --remote --file=seed/roster.sql`、本番は `npx wrangler d1 execute DB --env production --remote --file=seed/roster.sql` を実行する。
5. 環境ごとに `npx wrangler secret put ADMIN_PASSWORD --env staging` と `npx wrangler secret put REWARD_URL --env staging` を設定する。本番は `--env production` を指定する。
6. テストは `npm run deploy:staging`、本番は `npm run deploy`。一般画面はログイン不要とし、管理者のQR公開操作はパスワードで認証する。

ローカル用のトップレベル設定はそのまま維持している。リモート操作時は必ず対象の `--env` を指定する。各環境のQR公開状態とWebSocket接続も別WorkerのDurable Objectへ保存される。

## データと安全性
ユーザーの方針どおり一般操作はログインなし・自己申告。作成者・達成者の同班所属はサーバーで検証するが、実際の操作者本人を認証することはできない。URLを知る人が閲覧・変更できるため、スクール内の共有に限定し、公開Gitに名簿を入れない。noindexは検索対策にすぎず、アクセス制御ではない。学校の運用上必要なら共有用アクセス制限を公開前に検討する。

管理者パスワードとお年玉URLはWorkerのsecret、公開フラグはDurable Objectの永続ストレージ。D1にテーブルを追加せずにQR公開状態を管理。

## ドキュメント
- DESIGN.md: 確定済みのUIデザイン基準（1.11）
- SYSTEM.md: 本番用のDB・API・リアルタイム同期・実装上の制約
- migrations/0001_initial.sql: 4テーブルのDB定義
- seed/roster.sql: 11班の初期名簿（個人情報のため公開しない）

## 検証状況
ローカルの実際のD1/Worker/DOエミュレータで11班47名・初期空マス、登録、他班拒否、同時編集の競合検知、達成・取り消し、編集リセット、シャッフル時の達成日時維持、削除、QR公開/非公開と管理者認証、WebSocket通知を確認。TypeScript検査とViteビルドも成功。カードの更新ルール（`worker/bingo.ts`）は `npm test` で検証できる（Node.js 22.18以上。名簿は架空データ）。本番Cloudflare・実端末での接続とQR読み取りは未検証。

### stagingの管理者テスト操作
管理者画面で「まっさらな状態」「中盤のサンプル」と季節（クリスマス・年末・正月・自動）を選べる。進捗の操作は全班のミッションを置き換え、名簿を保持する。中盤のサンプルは約半数の班に20件ずつのミッションを登録し、達成数に差をつける。季節は参加者の画面に同期し、表示だけを変更する。日付に基づくお助け達成の条件は実際の日付を使う。stagingの TEST_CONTROLS=true で有効になり、本番では無効。
