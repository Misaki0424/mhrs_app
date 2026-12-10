# [アプリ名]（モンハンライズ：サンブレイク サポートアプリ・仮）

モンスターハンターライズ：サンブレイクを遊ぶ人のための非公式ファンツール。
株式会社カプコンとは関係ありません。ゲーム公式の画像・ロゴ・文章は使いません。

土台（画面の作り・デザインの決まり・ログイン方式）は idv-app から引き継いでいます。中身はこれから作ります。

- 画面：Vue 3 + TypeScript + Vite、Vue Router、Pinia
- データ：Supabase（PostgreSQL、東京）
- ログイン：Google で本人確認だけ行い、メールアドレスは保存しない（`supabase/functions/google-login`）

## はじめに

- 設定のしかた：[docs/SETUP.md](docs/SETUP.md)
- ゲームデータの作り方：[docs/DATA.md](docs/DATA.md)
- ログイン方式の安全性の確認：[docs/SECURITY.md](docs/SECURITY.md)
- デザインの決まりごと：[docs/design-rules.md](docs/design-rules.md)（見本は `npm run dev` → http://localhost:5173/ui）

## データの出どころ

ゲームのデータは [MHRice](https://github.com/wwylele/mhrice)（MIT / Apache-2.0）の公開データから作っています。

画面の文字の読み取りには [tesseract.js](https://github.com/naptha/tesseract.js)（Apache-2.0）と、その日本語データ（tessdata、Apache-2.0）を使っています。くわしくは docs/SCAN.md。

## よく使うコマンド

```bash
npm run dev      # 手元で動かす
npm test         # テスト
npm run build    # 型チェック＋公開用ファイルの作成
```

## フォルダ

```
src/
  components/ui/  見た目の部品（ボタン・カード・見出しなど）
  components/     画面の枠（AppShell）・ロゴ・確認ダイアログ
  lib/            Supabase・Googleログイン・画面移動ルール
  stores/         Pinia（ログイン状態など）
  router/         画面とURLの対応
  views/          画面（ログイン・初回設定・ホーム・マイページ・利用規約・部品の見本帳）
  data/           ゲームデータの形（types.ts）と、作ったデータ（generated/）
supabase/
  migrations/     表・見える範囲のルール・関数
  functions/      サーバー処理（google-login）
scripts/data/     ゲームデータを作る道具（MHRice のデータから変換）
tests/            テスト
docs/             手順書・安全性の確認・デザインの決まり
```

## 画面を足すとき

1. `src/views/〇〇View.vue` を作る（まず `src/components/ui/` の部品で組む）
2. `src/router/index.ts` に1行足す（ログインが必要なら `meta: { requiresAuth: true }`）
3. メニューに出すなら `src/components/AppShell.vue` の `items` に1行足す
4. 表が要るなら `supabase/migrations/日時_名前.sql` を足す（権限と見える範囲のルールも必ず書く）
