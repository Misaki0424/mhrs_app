# 設定手順書

上から順に進めてください。わからないところは、そのまま Claude に聞いてください。
⚠️ のついた値は秘密です。GitHub・画面側のコード・チャットには貼らないでください。

---

## 0. パソコンの準備

ターミナルでこのフォルダを開き、次を実行します。

```bash
npm install
npm test        # 44件すべて合格することを確認
```

---

## 1. Supabase のプロジェクトを作る

1. https://supabase.com にログインして「New project」
2. **Region は「Northeast Asia (Tokyo)」** を選ぶ
3. データベースのパスワード ⚠️ はパスワード管理アプリに控える
   - 作成画面の「Security」は次のとおりにする
     - Enable Data API：**オン**
     - Automatically expose new tables：**オフ**（必要な権限はSQLで明示的に渡します）
     - Enable automatic RLS：**オン**（見える範囲のルールのかけ忘れを防ぐ保険）
4. できたら次の2つを控える
   - **Project URL**（公開してよい）：画面上の緑の「Connect」ボタンを押すと表示される `https://〇〇〇.supabase.co`
   - **Publishable key**（公開してよい）：Project Settings > API Keys の「Publishable key」にある `sb_publishable_…`
   - **Secret keys**（`sb_secret_…`）⚠️ は**どこにも貼らない**（この手順では使いません。サーバー処理には Supabase が自動で渡します）

### 1-1. ログインの設定

「Authentication > Sign In / Providers」で：

- **Allow new users to sign up：オフ**（このアプリ独自のログイン処理以外から登録できないようにする）
- Email：**オンのまま**（裏側で使うため。メールは送りません）
- それ以外のログイン方法（Google など）：**すべてオフ**

---

## 2. Google Cloud でログイン用の設定を作る

1. https://console.cloud.google.com でプロジェクトを新規作成
2. 「Google Auth Platform」（または「APIとサービス > OAuth同意画面」）で
   - ユーザーの種類：**外部**
   - アプリ名：アプリの名前
   - サポートのメールアドレス：ログイン画面の詳細に表示されることがあるので、**アプリ用に作ったGmail**を使うのがおすすめ
   - 範囲（スコープ）：追加しなくてよい（openid だけで足ります）
3. 「クライアント」→「クライアントを作成」→ 種類は **ウェブアプリケーション**
   - 承認済みの JavaScript 生成元：
     - `http://localhost:5173`
     - `http://localhost`
     - 公開したあとのアプリのURL（決まったら追加）
   - 承認済みのリダイレクト URI：空でよい
4. 表示された **クライアントID** を控える（公開してよい値）
5. 公開前に「公開ステータス」を **本番環境** にする（テストのままだと、登録したテストユーザーしかログインできません）

> 💡 料金：この手順は無料です。「無料トライアル」の表示が出ても **「アップグレード」は押さない**。
> 念のため「お支払い > アカウント管理」で、このプロジェクトのお支払いを無効にしておく（ログインはそのまま動きます）。
>
> ⚠️ クライアントは **6か月まったく使われないと自動で削除** されます（事前に通知あり・削除後30日以内なら復元可）。
> 開発が長く止まるときは、ときどき一度ログインしておく。消えた場合は作り直して `VITE_GOOGLE_CLIENT_ID` と
> `GOOGLE_CLIENT_ID` を差し替えれば、利用者のアカウントはそのまま使えます。

---

## 3. 秘密の値を作る

ターミナルで次を実行して、出てきた文字列を **LOGIN_SECRET ⚠️** としてパスワード管理アプリに控えます。

```bash
openssl rand -base64 48
```

> この値は**絶対に変えない・なくさない**でください。変わると全員が別人として扱われ、
> 今のアカウントに入れなくなります。

---

## 4. データベースとサーバー処理を Supabase に送る

```bash
npx supabase login
npx supabase link --project-ref <ProjectURLの https:// と .supabase.co の間の文字列>

# 表・見える範囲のルール・関数を作る
# （migrations に新しいファイルが増えたら、そのたびにもう一度これを流す）
npx supabase db push

# 秘密の値を登録する（⚠️ 値はターミナルでだけ入力する）
npx supabase secrets set GOOGLE_CLIENT_ID=<クライアントID>
npx supabase secrets set LOGIN_SECRET=<手順3の値>
npx supabase secrets set ALLOWED_ORIGINS=http://localhost:5173

# ログイン処理を送る
npx supabase functions deploy google-login --no-verify-jwt --use-api
```

---

## 5. 画面側の設定

`.env.example` をコピーして `.env` を作り、値を入れます（`.env` は GitHub に上がらない設定にしてあります）。

```
VITE_SUPABASE_URL=<Project URL>
VITE_SUPABASE_PUBLISHABLE_KEY=<sb_publishable_ で始まるキー>
VITE_GOOGLE_CLIENT_ID=<クライアントID>
```

```bash
npm run dev
```

ブラウザで http://localhost:5173 を開きます。

---

## 6. 動作確認（すべて通るまで公開しない）

- [ ] 「Googleでログイン」→ 初回設定（名前）→ ホームに進める
- [ ] Supabase の「Authentication > Users」に、`g_…@users.invalid` のユーザーができていて、**本物のメールアドレスがどこにもない**
- [ ] 「Table Editor > profiles」に、入力した名前だけが入っている
- [ ] ログアウト → もう一度ログイン → **同じアカウント**（名前の入力を求められない）
- [ ] 別の Google アカウントでログイン → **別のアカウント**になる
- [ ] 「Edge Functions > google-login > Logs」に、メールアドレスや証明の中身が出ていない
- [ ] ログイン画面の URL を `?next=https://example.com` にしてログインしても、外のサイトへ飛ばない

もし最初のログインで失敗し、ログに `create_user_failed` と出たら、ダミーのメールアドレスのドメインが受け付けられていない可能性があります。
その場合は**ほかのユーザーを作る前に** Claude に相談してください（`PSEUDO_EMAIL_DOMAIN` を設定します）。

---

## 7. GitHub に上げる

このリポジトリはすでに GitHub にあります。⚠️ コミットに入るメールアドレスは GitHub 上で公開されるので、
GitHub の「Settings > Emails」で「Keep my email addresses private」をオンにし、`…@users.noreply.github.com` を使います。

```bash
git config user.name "<GitHubのユーザー名>"
git config user.email "<…@users.noreply.github.com>"
```

---

## 8. 管理用アカウントの守り（公開前に必ず）

- Supabase・Google Cloud・GitHub・公開先（Vercel / Cloudflare Pages）のすべてで **二段階認証をオン**
- Secret keys（sb_secret_…）と LOGIN_SECRET は、パスワード管理アプリ以外に置かない

---

## 9. 公開するとき（あとで）

- Vercel か Cloudflare Pages に GitHub のリポジトリをつなぐ
- 公開先の環境変数に、手順5の3つを入れる
- `index.html` の `<title>` とログイン画面の `[アプリ名]` を本当の名前にする
- 公開URLを Google Cloud の「承認済みの JavaScript 生成元」と、`ALLOWED_ORIGINS` に追加する
  ```bash
  npx supabase secrets set ALLOWED_ORIGINS=http://localhost:5173,https://<公開URL>
  ```
- セキュリティの設定（`vercel.json` または `public/_headers`）はリポジトリに入っています
- 公開して数週間たったら、Google Cloud の「Google Auth Platform > クライアント」を開き、
  **「最終使用日（Last used）」が最近の日付に更新されているか確認する**（ログインが「使用」として数えられているかの確認。
  更新されていなければ、6か月で自動削除される対象になりうる）
- Google Cloud に登録している Gmail に「未使用のクライアント」の警告メールが来たら、30日以内に対応する
