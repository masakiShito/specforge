# 無料で公開する（Vercel と Neon）

試験公開のための手順です。月額はかからず、支払い方法の登録も要りません。

| 役割 | サービス | 無料の範囲 |
|---|---|---|
| 画面とAPI | [Vercel Hobby](https://vercel.com/docs/plans/hobby) | 1か月に処理時間4時間、通信100GBまで。超えると止まり、請求は来ない |
| データベース | [Neon Free](https://neon.com/docs/introduction/plans) | 1GB、1か月に100 CU時間まで。期限はなく、5分使わないと休み、次のアクセスで起きる |
| メール | 手持ちのSMTPサーバー | パスワードの再設定に使う。なくても公開はできる |

Vercel Hobbyは[個人の、または非商用の利用に限られます](https://vercel.com/legal/terms)。料金を取る、仕事で使うといった場合は有料プランに変えてください。

画面とAPIは同じアドレスで動きます。構成は [`vercel.json`](../vercel.json) にあり、複数のアプリを1つにまとめるVercel Services（ベータ版）を使っています。

## 手順

### 1. データベースを作る

1. [Neon](https://neon.com) に登録し、プロジェクトを作る。リージョンは **AWS Asia Pacific (Singapore)** を選ぶ（APIもシンガポールで動くため）
2. 「Connect」で接続文字列を表示し、**Connection pooling を有効にしたまま**コピーする（ホスト名に `-pooler` が入っているもの）

表は、APIが最初に動いたときに自動で作られます。

### 2. Vercelに取り込む

1. [Vercel](https://vercel.com/new) にGitHubで登録し、Hobbyプランを選んで、このリポジトリを取り込む
2. **Project Name** が公開アドレス（`<名前>.vercel.app`）になる
3. **Root Directory** は変えずにリポジトリの一番上のままにし、Framework Presetは **Services** にする
4. 下の環境変数を **Production** に入れる
5. デプロイする

| 環境変数 | 値 |
|---|---|
| `DATABASE_URL` | Neonの接続文字列 |
| `JWT_SECRET_KEY` | `openssl rand -hex 32` で作った値。ほかで使っているものは使わない |
| `INVITE_CODE` | 決めておくと、知っている人だけが登録できる。推測されにくい長めの値にする。なければ誰でも登録できる |
| `SMTP_HOST` `SMTP_PORT` `SMTP_USER` `SMTP_PASSWORD` | メールを送るとき。書き方は [README](../README.md#メールの設定パスワードの再設定) |

`NEXT_PUBLIC_API_URL`、`API_INTERNAL_URL`、`CORS_ORIGINS` は要りません。独自ドメインを使うときだけ、`WEB_URL` にそのアドレスを入れます。

### 3. 公開するブランチを変える

Vercelは `main` があればそれを公開します。**Settings → Environments → Production → Branch Tracking** を `develop` に変えて保存し、**Deployments → Create Deployment** で `develop` を選んでデプロイします。以後は `develop` にマージするたびに更新されます。

### 4. 確かめる

1. 公開アドレスを開き、新規登録してプロジェクトを作る
2. 再読み込みして、残っていることを見る
3. 「パスワードを忘れたとき」から申し込み、メールが届くことを見る

うまく動かないときは、Vercelの **Logs** を見ます（無料プランでは1時間分だけ残ります）。環境変数を変えたら、デプロイし直すまで反映されません。

## 知っておくこと

- **メールを設定しないあいだ**: 再設定のリンクはVercelのログにだけ出ます
- **バックアップ**: Neonの無料プランで戻せるのは6時間前までです。大事な設計書は、書き出しの機能で手元にも残してください
- **招待コード**: 変えても、登録済みの人はそのまま使えます
