# デザインの決まりごと（テーマ「霧の朝」・idv-app から引き継ぎ）

青い霧の地に、生成り（少し色のついた白）のカードを置く。メインカラーはオレンジ。
やさしく、まとまりのある見た目にする。
色・余白などの値は `src/style.css` の変数を使い、画面に色を直接書かない。
画面を作ったら `docs/crap-checklist.md`（デザインの4原則）で1か所ずつ確かめる。

## 4つの原則をどう当てるか

| 原則 | このアプリでの決まり |
| --- | --- |
| 近接 | 余白は4段だけ：`--sp-line` 4px（項目の中の行）／`--sp-item` 12px（同じ種類のカードどうし・見出しと中身）／`--sp-pad` 20px（カードの内側）／`--sp-group` 40px（違うまとまりどうし）。見出しは下の中身に近く、上のまとまりとは大きく離す |
| 整列 | 画面の左右の余白は `--gutter`（PC 32px／スマホ 16px）で全画面共通。ヘッダーの文字と中身の左端をそろえる。中身は左そろえ。PC でも画面の幅いっぱいを使う |
| 反復 | 同じ役割は同じ見た目（下の「部品」）。カードは全部同じ形、見出しは全部オレンジの小さな太字 |
| コントラスト | オレンジは「押すもの・今いる場所・見出し」だけ。差は中途半端にしない（となり合う文字は 1.25 倍以上） |

## 色

| 役割 | 変数 | 使う場所 |
| --- | --- | --- |
| 地 | `--bg` | 画面の地（青い霧の色） |
| カード | `--card` + `--card-text` / `--card-sub` | アプリの中の「物」。純白にしない |
| 入力のまわり | `--surface` / `--surface-2` | 入力欄・選択肢 |
| オレンジ（塗り） | `--accent` + `--on-accent`（濃い茶の文字） | 主なボタン（1画面に1つ）・今いるメニュー |
| オレンジ（文字・線） | `--accent-ink` / `--title` | 見出し・タブの下線・おすすめラベル・選んでいるカードの枠 |
| 2番目のボタン | `--btn2-*` | 白地＋枠。暗い塗りにしない |
| 選んでいる切り替え | `--sel-*` | 新着／人気など。白く浮かせる |
| ラベルの色 | `--info-*` / `--warm-*` | 種類の見分け。中身が決まったら意味のある名前に付け替える |
| 赤 | `--danger` | 削除・警告だけ（オレンジと見分ける） |

くすみパステル `--pastel-*`（同じ明るさでそろえ、色の違いで見分ける。オレンジは使わない。文字は濃い茶）：青／桃／藤／若草

## 文字

- 字体は Noto Sans JP の1種類だけ（アプリに同梱）。明朝は使わない
- 画面名（h1）：20px（スマホ 18px）、太字
- 区切りの見出し：`.section-title`（13px・太字・オレンジ）。記号や飾りは付けない
- 本文：13〜15px、行間 1.6〜1.8。補足は 12px の `--text-sub`（地に対して 4.5:1 以上）

## ロゴ・ゲームの素材

- ロゴはオリジナルの「地平線から昇る太陽」`AppMark`（`public/favicon.svg` も同じ絵）
- **ゲーム公式の画像・ロゴ・キャラクター・アイコンは使わない。** モンスターや武器はアイコン札と文字で表す

## 使い方の説明（？ボタン）

- `PageHeader` の `help` で右上に `?` を出せる（説明の吹き出しは、必要になったら idv-app の `HomeTour` を参考に足す）

## AIっぽく見えないための決まり

- 飾り記号・字間を広げた見出し・グラデーションは使わない
- 箱の中に箱を入れない
- ラベルは角丸 4px の小さな四角。丸いピルは数字の通知だけ
- アイコンは線の太さをそろえた絵（記号の文字を枠で囲まない）
- 絵文字を UI に使わない

## 部品（`src/components/ui/` ほか）

新しい画面は、まずこの部品で組む。見本は開発中に `/ui` で見られる（`npm run dev` → http://localhost:5173/ui）。
部品を足したら `src/views/UiCatalogView.vue` にも並べる。

```ts
import { HelpButton, IconTile, PageHeader, SectionTitle, UiButton, UiCard, UiBadge, UiSegmented, UiTabs } from '@/components/ui'
```

| 部品 | 使うところ | 主な指定 |
|---|---|---|
| `PageHeader` | すべての画面のいちばん上（高さ56／スマホ52） | `title`、`back`（戻る）、`help`（右端に ?）、`#after-title`、右側は default スロット |
| `SectionTitle` | 画面の中の区切り（オレンジの小さな太字） | `#title`、右に「すべて見る」などは default スロット |
| `UiButton` | ボタン | `variant`: primary（1画面に1つ）／secondary／ghost／danger、`size`: sm／md／lg |
| `UiCard` | カード | `variant`: paper（カード）／surface、`to` でリンクになる |
| `IconTile` | 種類を示すアイコン札 | `tone`: a（オレンジ系）／b（青系）、`size`: sm／md |
| `UiBadge` | 小さなラベル | `variant`: accent／info／warm／danger／neutral |
| `UiSegmented` | 2〜3個の切り替え | `v-model`、`options`、`label` |
| `UiTabs` | 下線のタブ | `v-model`、`options`（`count` で数）、`label` |
| `HelpButton` | ？ボタン | `@click` |
| `AppMark`（`src/components/`） | ロゴ | `size`（px） |
| `ConfirmDialog`（`src/components/`） | 確認（削除・ログアウトなど） | `title`、`text`、`confirmLabel`、`danger` |
