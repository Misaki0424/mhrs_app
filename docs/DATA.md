# ゲームデータの作り方

アプリが使うゲームのデータ（モンスター・防具・スキル・装飾品・アイテム）は、
**MHRice**（https://github.com/wwylele/mhrice、MIT / Apache-2.0）が公開している `mhrice.json` から作っています。

- MHRice の作者は「コードも出力も使ってよい。できればクレジットを」としています。アプリの中（マイページ）と README にクレジットを出しています
- 元データは Ver16.0.1（最終版）。Switch 版も同じ内容です
- 攻略サイト（game8・altema など）や wiki-db の表は取り込みません（利用規約・著作権のため）。人が見て確かめるのに使うだけ

## 作り直すとき

```bash
npm run data:download   # .cache/mhrice.json を取る（約120MB・初回だけ）
npm run data:build      # src/data/generated/*.json を作る（1秒くらい）
npm test                # 値がずれていないか確かめる（tests/game-data.test.ts）
```

`.cache/` は GitHub に上げません。できあがった `src/data/generated/` は上げます。

## できるもの

| ファイル | 中身 |
| --- | --- |
| `meta.json` | 出どころ・ゲームのバージョン・作った日時 |
| `items.json` | アイテム（名前・レア度・素材の種類とポイント） |
| `skills.json` | スキル（名前・最大Lv・Lvごとの説明・そのスキルの珠） |
| `decorations.json` | 装飾品（スロットLv・スキル・作るのに要る素材） |
| `armor.json` | 防具シリーズと各部位（防御・耐性・スロット・スキル・素材） |
| `monsters.json` | モンスター（肉質・状態異常・下位/上位/マスターの報酬・傀異討究のLv帯ごとの報酬） |

形は `src/data/types.ts` にまとめています。

## 変換の決まり（MHRice に合わせたところ）

- 文言は日本語（並びの0番目）。`#Rejected#` と空の文言は使われていないものとして捨てる
- スキル：`Skill n` → `PlayerSkill_{n:03}`、`MrSkill n` → `PlayerSkill_{n+200:03}`
- 装飾品：`Deco n` → `Decorations_{n:03}`、`MrDeco n` → `Decorations_{n+200:04}`
- 防具の名前：番号が300未満は無印の表、300以上はサンブレイクの表（番号−300）
- 状態異常：`preset_type` が共通の表の範囲内なら、共通の表の値を使う
- 肉質の部位名：ハンターノートの部位名。ないときは内部の名前（「A：頭部」→「頭部」）
- 報酬：剥ぎ取り・部位破壊・落とし物は10個ずつの組

## まだ入れていないもの（あとで足す）

- 武器（14種）・百竜装飾品・百竜スキル
- クエスト一覧・採取場所（マップ）
- 護石の錬金・傀異錬成の表
