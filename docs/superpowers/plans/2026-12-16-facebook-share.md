# Facebookグループ共有 実装計画

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ミッション達成後に、編集できる投稿文をコピーしてFacebookグループを開く共有画面をカード画面に追加する。

**Architecture:** 投稿文の生成とグループURLを `public/share.js`（`season.js` と同じ、グローバルに1つのオブジェクトを出すクラシックスクリプト）に置き、Nodeのテストで検証する。共有画面とボタンは `public/card-preview.js` の既存ダイアログ（`show` / `actionRow` / `action` / `field` / `node`）で作る。DB・API・Workerは変更しない。

**Tech Stack:** 素のJavaScript（クラシックスクリプト）、`node --test`、Clipboard API、`window.open`。

**Spec:** `docs/superpowers/specs/2026-12-16-facebook-share-design.md`

## 実装時の変更（2026-12-18）

以下は計画より優先する。コードは `public/share.js` と `public/card-preview.js` を参照。

- `openShare` と `offerShare` はマス番号ではなくミッションIDを受け取る。別端末でのシャッフルや2枚目への切り替えで、同じマス番号が別のミッションを指すため。
- 対象が未達成に戻っていた場合は、共有画面を開かずメッセージを表示する。
- 詳細画面の共有ボタンは独立した行に置く。スマートフォンの幅で3つ並べると文字が折り返すため。
- 達成率の行の末尾に季節の絵文字を付ける（仕様4.3）。

## Global Constraints

- グループURL：`https://www.facebook.com/groups/1316840703839594`（staging・本番共通）
- 新しい依存ライブラリは追加しない。
- DB・API・`worker/` は変更しない。共有画面の操作でAPIを呼ばない（revisionが変わらない）。
- 利用者入力（ミッション名・ニックネーム）は `textContent` / `value` で入れ、HTMLとして解釈させない。
- 見た目は既存のクラス（`.action`、`.dialog-actions`、`.dialog-field`、`.dialog-note`、`primary`）だけで作り、新しい色を足さない。
- テストは `npm test`（`node --test tests/*.test.mjs`、Node.js 22.18以上）。

## Review Focus

1. ミッション名に改行・かぎかっこ・`<script>` などが含まれる → 投稿文にそのまま（文字どおり）入り、画面が壊れない。→ Task 1 のテストで確認。
2. クリップボードへの書き込みが拒否される（権限拒否、非対応ブラウザ） → 文章が全選択され、手動コピーの案内が出る。［グループを開く］ならグループも開く。→ Task 2 の手動確認。
3. ［グループを開く］がポップアップとしてブロックされる → `window.open` をクリック処理の中で同期的に呼び、コピー完了を待たない。→ Task 2 の手動確認。
4. ビンゴが成立する達成 → ビンゴの演出メッセージの後に共有ボタンが出る（演出で上書きされて消えない）。→ Task 2 の手動確認。
5. 共有前に別端末で取り消された → 共有画面は開かない。詳細画面にもボタンは出ない。→ Task 2 の手動確認。

---

### Task 1: 投稿文の生成とグループURL

**Files:**
- Create: `public/share.js`
- Create: `tests/share.test.mjs`
- Modify: `public/card-preview.html:179-181`（`card-preview.js` より前に `<script src="/share.js"></script>` を追加）

**Interfaces:**
- Produces: `globalThis.WinterBingoShare = Object.freeze({ groupUrl, text })`
  - `groupUrl: string` … Global Constraints のグループURL
  - `text({group, achiever, title, percent, bingos, season, url}: {group: string, achiever: string, title: string, percent: number, bingos: number, season: 0|1|2, url: string}) => string`

- [ ] **Step 1: 失敗するテストを書く**（`tests/share.test.mjs`）

```js
import assert from 'node:assert/strict'
import test from 'node:test'
import '../public/share.js'
const {text,groupUrl}=globalThis.WinterBingoShare

test('テンプレートの文面', () => {
 assert.equal(text({group:'A班',achiever:'メンバーA',title:'早起きする',percent:48,bingos:2,season:0,url:'https://example.test/card-preview.html?group=A'}),
  'A班のメンバーAです！\n「早起きする」を達成しました！\nA班の達成率は48%、2ビンゴです🎁\n#冬休みビンゴ\nhttps://example.test/card-preview.html?group=A')
})
test('ミッション名は加工せずそのまま入る', () => {
 const title='本を\n「1冊」<script>読む</script>'
 assert.ok(text({group:'B班',achiever:'X',title,percent:0,bingos:0,season:0,url:'u'}).includes('「'+title+'」'))
})
test('グループURL', () => {
 assert.equal(groupUrl,'https://www.facebook.com/groups/1316840703839594')
})
```

- [ ] **Step 2: テストが失敗することを確認する**

Run: `node --test tests/share.test.mjs`
Expected: FAIL（`public/share.js` が見つからない）

- [ ] **Step 3: `public/share.js` を実装する**

`public/season.js` と同じ形で `(function (global) { 'use strict'; … global.WinterBingoShare = Object.freeze({groupUrl, text}); })(globalThis);` とする。`text` はテストの文面どおり（仕様4.3、2026-12-17改訂の一人称の文面）、5行を `\n` でつなぐ。ブラウザとNodeの両方で読み込めるよう、`window` ではなく `globalThis` を受け取る。

- [ ] **Step 4: テストが通ることを確認する**

Run: `npm test`
Expected: 既存テストを含めすべてPASS

- [ ] **Step 5: `public/card-preview.html` に読み込みを追加する**

`<script src="/live-data.js"></script>` と `<script src="/card-preview.js"></script>` の間に `<script src="/share.js"></script>` を入れる。

- [ ] **Step 6: コミットする**

```bash
git add public/share.js tests/share.test.mjs public/card-preview.html
git commit -m "Add share text template for the Facebook group"
```

---

### Task 2: カード画面の共有ボタンと共有画面

**Files:**
- Modify: `public/card-preview.js`（`toggle` 163〜178行目付近、`flash` 162行目、`openMission` 208行目付近、モーダル関数群の後ろに `openShare` を追加）
- Modify: `DESIGN.md:288`（「Facebook投稿文生成など保留中の機能を…追加しない」から、Facebook投稿文生成を外し、共有画面の説明を1行加える）
- Modify: `SYSTEM.md` の「運用・残項目」（「Facebook共有は未実施」を「達成の共有画面（コピー＋グループを開く）を実装。自動投稿はしない」に更新）

**Interfaces:**
- Consumes: `window.WinterBingoShare.text(...)`、`window.WinterBingoShare.groupUrl`（Task 1）
- Produces（`card-preview.js` 内部のみ）:
  - `openShare(i: number): void` … マス `i` の共有画面を開く。`completed.has(i)` でなければ何もしない。
  - `offerShare(i: number): void` … `msg` の末尾に `.action` クラスのボタン［Facebookに共有］（押すと `openShare(i)`）を追加する。

- [ ] **Step 1: `openShare(i)` を実装する**

- 投稿文：`WinterBingoShare.text({group: seed.name, achiever: achievers[i] || items[i].author, title: items[i].title, percent: completed.size*4, bingos: currentLines().length, season: season.resolve().mode, url: location.origin + '/card-preview.html?group=' + encodeURIComponent(groupId)})`
- 画面：`show('Facebookに共有', field('投稿する文章（自由に書き換えられるよ！）', textarea), node('p', 'コピーした文章をグループの入力欄に貼り付けてね！', 'dialog-note'), actionRow(copyButton, openButton))`。`textarea.value` に投稿文を入れる。`maxLength` は付けない。
- ボタン：左に `action('内容をコピー', …)`、右に `action('グループを開く ↗', …, 'primary')`。
- コピー：`navigator.clipboard.writeText(textarea.value)`。成功したら `dialogStatus.textContent = 'コピーしたよ！'`。失敗したとき、または `navigator.clipboard` がないときは `textarea.select()` を呼び、`dialogStatus.textContent = '文章を選択したよ。長押し（またはCtrl/⌘+C）でコピーしてね！'`。
- グループを開く：コピーを開始し（`await` しない）、同じハンドラの中で `window.open(WinterBingoShare.groupUrl, '_blank', 'noopener')` を呼ぶ。コピー結果の表示はコピー処理と同じにする。

- [ ] **Step 2: 詳細画面にボタンを置く**

`openMission` の `actionRow` で、`done` のときだけ先頭に `action('Facebookに共有', () => openShare(i))` を加える。

- [ ] **Step 3: 達成直後のボタンを出す**

`offerShare(i)` を実装する。完了フローの最後のメッセージが設定された後に呼ぶ。
- `toggle` でビンゴが成立しなかったとき：`lock(false)` の直前に呼ぶ。
- ビンゴが成立したとき：`flash(newLines)` を `flash(newLines, i)` に変える。`flash` の最後のコールバック（`lock(false)` の直前）で、`i` があれば `offerShare(i)` を呼ぶ。`flash` の呼び出し元はここ1か所のみ。
- 以降、ほかの処理が `msg.textContent = …` を設定すると、ボタンは自然に消える。これが仕様（次の操作で消える）どおりの挙動になる。

- [ ] **Step 4: 型検査・ビルド・テストを通す**

Run: `npm run build && npm test`
Expected: エラーなし、すべてPASS

- [ ] **Step 5: ブラウザで手動確認する**（`npm run dev` → `http://127.0.0.1:8787/card-preview.html?group=A`）

各項目は、仕様の受け入れ条件に対応する。
1. ビンゴが成立しない達成の後、メッセージ欄に［Facebookに共有］が出る（受け入れ条件1）。
2. ビンゴが成立する達成の後、「BINGO!…」のメッセージの後ろに［Facebookに共有］が出る（Review Focus 4）。
3. 達成済みマスの詳細画面にボタンがあり、未達成のマスにはない（受け入れ条件2）。
4. 共有画面の文面が、班名・達成者・ミッション名・達成率・ビンゴ数・URLの画面表示と一致する（受け入れ条件3）。
5. 文章を書き換えて［内容をコピー］を押すと、書き換え後の文章がコピーされる（受け入れ条件4）。
6. ［グループを開く］で、ブロックされずに新しいタブでグループURLが開き、文章もコピーされている（受け入れ条件5、Review Focus 3）。
7. DevToolsで `navigator.clipboard.writeText = () => Promise.reject(new Error('x'))` にしてから押すと、文章が全選択され、案内が出る（受け入れ条件6、Review Focus 2）。
8. 共有画面の操作中に、Networkタブで `/api/` へのPATCHが発生しない（受け入れ条件7）。
9. 別タブで同じマスを取り消してから元のタブで［Facebookに共有］を押すと、共有画面は開かない（Review Focus 5）。

- [ ] **Step 6: DESIGN.md と SYSTEM.md を更新する**（Files に書いた2か所）

- [ ] **Step 7: コミットする**

```bash
git add public/card-preview.js DESIGN.md SYSTEM.md
git commit -m "Add Facebook group share dialog to the bingo card"
```

注意：`SYSTEM.md` には、利用者がこの計画の前から編集中の未コミットの変更がある。コミット前に `git diff SYSTEM.md` で確認し、利用者の変更を混ぜてよいか確認する。

---

## 実装後に残る確認（実機）
- iPhone（Safari）／Android（Chrome）で、グループURLからFacebookアプリに移り、貼り付けて投稿できるか。
- Facebookアプリにログインしていない端末での見え方。
- 投稿したURLのリンク表示。
