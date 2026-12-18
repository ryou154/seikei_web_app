# Firebase Authentication setup

Implemented: Google sign-in, email/password registration, email verification,
password reset, sign-out, server-side token/revocation verification and an admin email allowlist.
Firestore stores each verified user's latest settings and up to 10 history entries.
Only input text and selection settings are stored; face photos and generated images are not stored.
Old browser-local anonymous history is left untouched and is not automatically migrated.
Cloud Storage is not configured by this change.
This is logical separation, not encryption: people with access to the browser profile
can inspect local data. Use separate OS/browser profiles on shared computers.

## Configure before deployment

1. In Firebase Console, add Firebase to the existing Cloud Run Google Cloud project.
2. Register a Web app under Project settings. Copy its public config values into
   `FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN`, `FIREBASE_PROJECT_ID`, `FIREBASE_APP_ID`.
   These are Firebase Web config values, NOT the Gemini API key or a service account key.
3. Authentication > Sign-in method: enable Google and Email/Password. Set the Google
   support email. Under settings, enable email enumeration protection and set a password
   policy (minimum 8 characters; enforce any additional policy you choose).
4. Add the actual Cloud Run hostname under Authentication > Settings > Authorized domains.
   Add `localhost` for local testing. Configure Japanese verification/reset email templates.
5. `CLINIC_ADMIN_EMAILS` is for administrators only. General users can register
   and verify their own email addresses.
6. The Cloud Run runtime service account needs permission to look up Firebase Auth users
   for revoked/disabled-token checks (`firebaseauth.users.get`; Firebase Authentication
   Viewer is a suitable predefined role). Do not grant Owner or ship private JSON keys.
7. The same runtime service account needs Firestore read/write permission. Grant the
   narrow `Cloud Datastore User` role. Firestore client rules stay deny-all because all
   database access is made by the authenticated Cloud Run server and authorized there.
8. For local server verification, configure Application Default Credentials for the
   Firebase project, for example with `gcloud auth application-default login`. Run
   `pnpm install --frozen-lockfile` and `pnpm start`; Node reads the gitignored `.env` file. `start-server.ps1`
   instead uses the shell environment. Cloud Run uses its configured environment.

A missing token returns 401. An unverified email returns 403 on protected app APIs.

## 一般ユーザーの確認メール

### Firebase 標準送信を使う場合

1. まずアプリをデプロイし、公開先の `/verify-email.html` と `/verify-email.js` が
   HTTP 200 で取得できることを確認する。新しい画面の公開前は変更しない。
2. Firebase Console の Authentication → Templates → メールアドレスの確認 → アクション URL のカスタマイズで
   `https://seikei-web-app-688786456161.asia-northeast1.run.app/verify-email.html` を指定する。
   この変更はプロジェクト全体に適用される。送信者名は MEYLON、件名は「【MEYLON】メールアドレスの確認」など、登録画面と同じ名称にする。
3. 変更後に新しく発行したメールでテストする。登録時のブラウザにログイン情報が残っていれば、
   確認コードの適用、アカウントの再取得、ID トークンの更新、サーバー確認の後、約 2.5 秒でホームへ進む。
   以前のメールや設定変更前のメールは Firebase 標準画面での続行、または元のタブに戻る操作が必要。
4. パスワード再設定とクリニック申請のメールも確認する。これらは既存の Firebase 標準画面に引き継ぐ。
   切り戻す場合はアプリを戻す前にアクション URL を
   `https://project-9e754eaa-8fe7-4918-87c.firebaseapp.com/__/auth/action` に戻す。

Firebase の確認リンクにはワンタイムコードが含まれる。実際の URL を共有したり、
クエリ付きアクセスログを外部に転送したりしない。ログの閲覧権限と保持期間を制限する。

### ボタン付き HTML とテキストの両方を送る場合

Firebase 標準サービスの確認メール本文は変更できない。独自の送信元が用意できた場合は、
以下の SMTP 設定で一般ユーザーの確認メールだけを切り替えられる。この場合、上記の Firebase アクション URL 変更は不要。

- 送信事業者で送信ドメインを認証し、Cloud Run に `.env.example` の `VERIFICATION_*` をまとめて設定する。
  `VERIFICATION_FROM` は送信元メールアドレスのみ、`VERIFICATION_SITE_ORIGIN` は登録画面と同じ HTTPS オリジンを指定する。
  認証情報は Secret Manager 等で管理する。ポートは 465 (TLS) または 587 (STARTTLS)。
- Cloud Run 実行サービスアカウントに Firebase ユーザーの参照、メール確認リンクの発行、
  Firestore の読み書き権限が必要。メール本文や認証コードを Firestore に保存しない。
  `verificationMailLimits` の宛先ハッシュごとに 60 秒に 1 回、24 時間に 5 回まで送信を試行する。
  `expiresAt` に Firestore TTL を設定すれば古い制限レコードを自動削除できる。
- SMTP 設定時は送信エラーでも二重送信を避ける。標準送信へ戻すには `VERIFICATION_SMTP_HOST` を外す。
- どちらも送信元ドメインで SPF・DKIM を設定し、From と整合する DMARC を確認する。
  Firebase 標準送信の場合は Authentication のテンプレートで独自ドメインを指定し、
  表示される DNS レコードを追加して検証・適用する。既存の SPF レコードを二重に作らない。
  受信側によっては迷惑メールでリンクが無効になる。受信トレイでの表示、ヘッダーの認証結果、
  ボタンと URL 貼り付けの両方を実機で確認する。

[Firebase の確認メール設定](https://firebase.google.com/docs/auth/customize-auth-emails) ·
[アクション URL](https://firebase.google.com/docs/auth/custom-email-handler) ·
[独自ドメインの設定](https://firebase.google.com/docs/auth/email-custom-domain) ·
[Gmail 送信者ガイドライン](https://support.google.com/mail/answer/81126?hl=ja)

### スマホ幅での登録テスト

実際のメールを送らずに確認するには、以下をプロジェクト直下で実行する。

```powershell
node node_modules/playwright-core/cli.js install webkit
node tests/manual/verification-browser.cjs
node tests/manual/verification-browser.cjs --chrome
```

Chrome のテストにはインストール済みの Chrome を使用する。テストは Firebase SDK を公式配信元から
読み込み、認証サーバーと送信先をテスト用に置き換える。幅 375px で別タブ、URL 貼り付け、
HTML メール内のボタンの 3 経路を確認する。リンクのテストは Firebase のアクション URL を変更した状態を想定している。
実際の受信と迷惑メール判定は、設定反映後にテスト用の受信箱で別途確認する。

## Verification checklist

- Run `npm test` (mocked token verification + real local HTTP server; no Gemini calls).
- Test Google sign-in on PC and a real phone, including popup cancellation/blocking.
- Test email signup, verification, refresh, password reset and sign-out.
- Confirm a verified general user can sign in and an unverified email cannot generate images.
- Confirm account switching clears current images/results and shows only that UID's history.
- Confirm settings/history save, load, individual delete, clear-all and the 10-entry limit.
- Keep the production revision unchanged until Firebase is configured and these checks pass.
