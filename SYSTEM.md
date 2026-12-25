# Winter Bingo! システム実装仕様（ローカル初版）

## 構成・選定理由
- React + TypeScript + Vite: 確定したUIを維持し、SSRやNext.jsのサーバーは追加しない。
- R3F + Three.js: 既存のボクセル演出と2Dフォールバックを維持。
- Hono: HTTPルーティングと入力サイズ制限、Workersランタイムとの接続を軽量に実装。
- D1: SQLによる制約と永続化。Cloudflare上でWorkersから直接アクセス。
- Durable Object: 単一コーディネーターで更新を直列化。WebSocket Hibernation APIで接続を管理し、DB更新後の無効化通知を配信。QR公開状態はDOの永続KV。
- Workers Static Assets: Viteビルド成果物とAPIを同じオリジンで配信。

## DB定義（4テーブル）
型はSQLite/D1。実際の制約は migrations/0001_initial.sql を参照。

| テーブル | カラム | 型・役割 |
|---|---|---|
| groups | id / name | TEXT主キー（A・B・D〜L）/ 班名 |
| members | id / roster_key / group_id / name / role | INTEGER主キー / 所属 / ニックネーム / mentorまたはmember |
| bingo_cards | id / group_id / card_number / revision | INTEGER主キー / 所属 / カード番号 / 同時更新検出 |
| missions | id / bingo_card_id / group_id / position | INTEGER主キー / カード / 所属 / 0〜24のマス位置 |
| missions | title / creator_id | TEXT内容 / 作成者ID |
| missions | completed_by / completed_at | 達成者ID・UTC達成日時（未達成時NULL） |
| missions | created_at / updated_at | UTC日時 |

- 全11班に1枚目のカードを初期登録。ミッション未登録は行が存在しない状態。空フラグ・達成フラグを重複管理しない。
- 2枚目の公開時に全班のカード番号2を一括作成する。班とカード番号の組は一意で、再公開時は既存カードを使う。公開フラグは環境別のDurable Objectに保存する。ミッション、達成履歴、revisionはカードごとに独立する。
- 作成者・達成者の同班所属は複合外部キーでも制約。達成日時と達成者は同時にNULL/非NULL。
- 更新はDO経由に統一。クライアントの expectedRevision が現行 revision と異なる場合は409。データ不整合を避けるためD1 batchで変更とrevision更新を同時コミットする。
- シャッフルは全25マスの順列を生成。衝突を避けて同一トランザクション内で行を並べ替え、id・作成者・達成者・達成日時を保持する。成立ライン数のみ再計算される。

テーブルの関係（ER図）。missions が group_id を持ち、作成者・達成者が同じ班であることを複合外部キーで保証する。

```mermaid
erDiagram
  GROUPS ||--o{ MEMBERS : "所属する"
  GROUPS ||--o{ BINGO_CARDS : "持つ"
  BINGO_CARDS ||--o{ MISSIONS : "最大25マス"
  MEMBERS ||--o{ MISSIONS : "作成する"
  MEMBERS |o--o{ MISSIONS : "達成する"
  GROUPS {
    text id PK "A・B・D〜L（LはCMCA班）"
    text name UK "班名"
  }
  MEMBERS {
    int id PK
    text group_id FK
    text name "班内で一意"
    text role "mentor / member"
  }
  BINGO_CARDS {
    int id PK
    text group_id FK
    int card_number "1または2"
    int revision "同時更新の検出"
  }
  MISSIONS {
    int id PK
    int bingo_card_id FK
    text group_id FK
    int position "0〜24"
    text title "1〜120文字"
    int creator_id FK "同じ班"
    int completed_by FK "未達成ならNULL"
    text completed_at "達成者と同時にNULL"
    text created_at
    text updated_at
  }
```

## API
すべて同じオリジン。JSON、Cache-Control: no-store。未知/不正の操作は400/404、競合は409、未認証の管理者操作は401。

| Method | Path | 機能 |
|---|---|---|
| GET | /api/state | 参加班の名簿・1枚目のカード・公開中のみ各班の secondCard・達成時刻から算出した当日達成分・公開フラグ・revision・サーバー時刻 |
| PATCH | /api/groups/:id/card | 指定カードの登録 / 編集 / 達成 / 取り消し / 削除 / シャッフル |
| GET | /api/ws | WebSocket接続。更新後に invalidate を配信（DBの内容やパスワードは送らない） |
| GET | /api/reward | 公開中のみ、正式なHTTPS URLとQR画像を返す。未公開404。 |
| PUT | /api/admin/second-card | 管理者認証付きで `{"published":true}` または `{"published":false}` を送り、secondCardPublished を更新 |
| PUT | /api/admin/qr | X-Admin-Password ヘッダー認証でQR公開を設定 |

PATCH body: expectedRevision（現在のカードrevision）と action。cardNumber は1または2（省略時は1）。非公開の2枚目への更新は404。
- save: position, title, creatorId。登録済みなら編集（内容・作成者変更時は達成状態リセット）。
- complete: position, achieverId。通常は作成者のみ。JST 2027/1/8 は同じ班の他メンバーも選択可能。
- undo: position。達成取り消し。
- delete: position。未登録に戻す。
- shuffle: 追加フィールド不要。
成功時は更新済みの state を返す。競合時は最新データを再取得し、古い操作は適用しない。

マスの状態遷移。変更をコミットしたカードの revision が1増える。同じ内容の再保存など、変更のない操作は元の revision を返す。達成できるのは作成者のみ（JST 2027/1/8 は同じ班の誰でも可）。

```mermaid
stateDiagram-v2
  direction LR
  state "未登録（行なし）" as Empty
  state "未達成" as Open
  state "達成済み" as Done
  [*] --> Empty
  Empty --> Open: 登録（save）
  Open --> Done: 達成（complete）
  Done --> Open: 取り消し（undo）／内容・作成者の編集（save）
  Open --> Empty: 削除（delete）
  Done --> Empty: 削除（delete）
  note right of Done
    シャッフルは位置だけを入れ替え、状態・達成者・達成日時を保持
  end note
```

## 達成確定時の画面更新

操作した端末はカード番号・ミッションID・revisionと達成状態を確認し、達成が確定したときだけ演出後にお祝いモーダルを表示する。表示率は1枚目ではそのカードのみ、2枚目では両カードの合算。同期通知や再読み込みでモーダルを再表示しない。

## Discord通知

- 達成：`BingoCoordinator` で `change()` が `true` を返した complete のときだけ、`waitUntil` で `worker/notify.ts` の `send()` を呼ぶ。応答と更新の直列化には影響しない。取り消し後の再達成では再び投稿する。
- 季節：本番のCron Trigger（UTC 12/25・12/31 の15:00）が `scheduled` を呼ぶ。`seasonText()` は対象日だけ文面を返すため、翌年は投稿しない。日付を変えるときは `public/season.js`・`worker/notify.ts`・`wrangler.jsonc` を揃える（`tests/notify.test.mjs` が不一致を検出する）。
- `DISCORD_WEBHOOK_URL` は環境別のWorker Secret。未登録なら投稿しない。投稿内のURLは環境ごとの変数 `SITE_URL` から作る。
- メンションは無効、利用者の入力はMarkdownをエスケープする。429は1回だけ再送し、それ以外の失敗は状態コードだけをログに残す。

## リアルタイム同期
- 初回は /api/state。
- /api/state はDOがD1から読んだ結果をメモリに保持し、DO経由の書き込み・JSTの日付変更・DO再起動まで使い回す（D1の読み取り量を抑えるため）。`wrangler d1 execute` などDOを通さない変更は、その時点まで画面に出ない。
- 更新正常コミット後のみ全クライアントに invalidate を送る。受け取った画面はデータを再取得してランキング・カード・達成率を再計算。
- 再接続・タブ復帰・日付変更時に再取得。ブラウザに進捗を保存しない。
- 受信タイミングの競合による古い変更を revision で排除。通信失敗時は完了扱いにしない。
- JSTはサーバー時刻で判定。当日達成分は completed_at から算出し、翌日0時以降は通常色に戻る。12/19以降の未登録マスは金色の破線で強調。
- フロントエンドは以前と同じく現在のシーズンを選択（過去シーズンの表示クエリは見た目のみ変更）。

## 運用・残項目
- 11班分のカード・33種類の季節/班イラストを用意。初期データは名簿のみ、全マス未登録。
- 管理者パスワードと背景URLは環境別のWorker Secretで管理する。正式なQRはURLからサーバー生成。
- QR公開、達成の自己申告方式は仕様通り。身元認証を省略するため荒らし対策は運用依存。QR管理者には強い秘密値を設定する。公開前に共有範囲と必要なら追加アクセス制限を決める。
- D1/Workers/DOの無料枠は共有アカウント全体の利用量に依存する。無料枠に適した構成だが、利用上限超過・大量アクセス・複数サービス併用には注意。管理画面で使用量を確認する。
- 本番Worker `aut-school-winter-bingo` は [本番URL](https://aut-school-winter-bingo.kinon-school.workers.dev/) で稼働し、D1 `winter-bingo-production` を使用する。2枚目のカードは管理者が公開できる。活動履歴グラフは未実装。
- 達成のFacebook共有は、投稿文のコピーと指定グループを開く操作だけをブラウザ内で行う（`public/share.js`）。Facebookへの自動投稿はせず、APIとDBも使わない。共有文の季節は共有時点の日本時間を使う。Facebook共有はテスト環境で実機確認後、本番反映済み。

## 環境分離

- 既存のローカル開発は8787番、D1とDOの永続状態は `.wrangler/state` を維持する。
- メンター向けのローカルテストは `--env staging --persist-to .wrangler/staging`、8788番（inspector 9231番）を使う。Git管理しているニックネーム名簿 seed/roster.sql から11班50名を登録する。
- Cloudflareはstagingとproductionを別Worker・別D1・別DO名前空間として定義する。両環境ともリモートDBを作成し、初回デプロイ済み。
- テスト用名簿は利用者認証を追加しない。stagingも本番と同じ一般操作・管理者認証を使い、進捗とQR公開状態を環境ごとに保存する。
- DBリセットは行わず、seedは既存ミッションを保持する。

名簿の同期は固定の roster_key を使ったUPSERTで行う。0002_roster_keys.sql は既存の数値IDを保持してキーを付与する。名前・役割と班名の更新でミッションの参照や日時は変更しない。省略行の削除は行わない。D1の直接更新はDOのキャッシュを無効化しない。次のDO経由の更新、JSTの日付変更、またはDO再起動後に新しい名簿を取得する。

デプロイスクリプトはビルド成功後に対象環境のdb:syncを実行し、同期成功後にWorkerを公開する。同期の失敗はデプロイを停止する。DB更新とWorker公開は別操作のため、公開失敗時も完了済みのDB更新は保持される。

## CMCA班の参加管理

管理者認証付きの `PUT /api/admin/cmca` に `{"enabled":true}` または `{"enabled":false}` を送る。環境ごとの BingoCoordinator が `cmcaEnabled` を永続化し、未設定時は不参加とする。名簿同期で参加状態は変わらない。

不参加時は班Lを配信対象から除外し、カード更新は404で拒否する。テスト用の進捗初期化とサンプル作成も非参加の班には適用しない。変更はWebSocket経由で通知し、参加取り消し時に開いていた班Lのカードは一覧に戻す。

## アーキテクチャ図

1環境分の構成。stagingとproductionは同じ構成で、Worker・D1・Durable Objectをそれぞれ別に持つ。

```mermaid
flowchart TB
  subgraph Browser["ブラウザ（参加者・管理者）"]
    Home["トップ画面<br/>src/main.tsx・home.tsx（React・R3F）"]
    Card["班のビンゴカード<br/>public/card-preview.js"]
    Admin["管理画面<br/>worker/admin.html"]
    Live["public/live-data.js<br/>状態の取得・WebSocket接続"]
    Home --> Live
    Card --> Live
  end

  subgraph Cloudflare["Cloudflare"]
    Assets["静的アセット<br/>dist/（Viteビルド成果物）"]
    Router["Honoルーター（worker/index.ts）<br/>送信元検査・8KB制限・管理者認証"]
    DO["Durable Object：BingoCoordinator<br/>更新の直列化・WebSocket・QR公開状態"]
    D1[("D1（SQLite）<br/>groups・members・bingo_cards・missions")]
    Secrets["Secrets<br/>ADMIN_PASSWORD・REWARD_URL<br/>DISCORD_WEBHOOK_URL"]
    Migr["migrations/・seed/roster.sql<br/>スキーマと名簿"]
  end

  Browser -->|"HTML・JS・画像"| Assets
  Live -->|"/api/state・PATCH・/api/ws"| Router
  Admin -->|"/api/admin/*（X-Admin-Password）"| Router
  Router --> DO
  DO -->|"D1 batchで一括書き込み"| D1
  Secrets -.-> Router
  Secrets -.-> DO
  Migr -.-> D1
  DO -.->|"invalidate"| Live
  DO -.->|"達成の通知"| Discord["Discord<br/>ウェブフック"]
  Cron["Cron Trigger（本番のみ）"] -.->|"季節の通知"| Discord
```

カード更新とリアルタイム同期の流れ。

```mermaid
sequenceDiagram
  participant A as 操作した画面
  participant W as Honoルーター
  participant O as Durable Object
  participant D as D1
  participant B as 他の画面

  A->>W: PATCH /api/groups/:id/card（expectedRevision・action）
  W->>O: 転送
  Note over O: 1件ずつ直列に処理
  O->>D: 現在のrevisionを取得
  alt revisionが一致しない
    O-->>A: 409（別の端末で更新済み）
    A->>W: GET /api/state で再取得
  else 一致する
    O->>D: batch（変更＋revision+1）
    O-->>A: 更新後のstate
    O-)B: WebSocketで invalidate（中身は送らない）
    B->>W: GET /api/state で再取得
  end
```

## くどう・ももんぐ班への統合

0003の適用前に対象DBをバックアップする。C班のカードとミッション・達成履歴を削除し、メンバーはIDと roster_key を維持してA班へ移す。Cは欠番とし、旧カードURLの group=C は group=A に読み替える。A班の進捗と隠し絵を引き継ぐ。

## 全班共通の作成者

めるつ・おかゆ（L-02・L-03）はCMCA班の参加状態にかかわらず各班の両カードで作成者に選べる。名簿同期時に通常10班に各2件の登録用IDを作り、同じ班のIDを参照する外部キーを維持する。`guest:` で始まる roster_key の20件はAPIの guestCreators に分け、人数集計・サンプル生成から除外する。本人が作成したミッションは通常どおり達成できる。他人のミッションのお助け達成は所属班のルールに従う。
