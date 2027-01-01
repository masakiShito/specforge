# Haltrail

**設計書を試運転するツール**です。

画面・API・データの設計書をつなぎ、「ボタンを押したら成功した」「在庫がなかった」「通信が切れた」
といった結末をひとつずつ走らせます。設計書に答えがないところで止まり、その場で問いを出します。
答えると設計書に書き込まれ、続きが走ります。

## 試す

`/demo` を開くと、登録せずにサンプル（オンライン書店の注文）を試運転できます。変更はそのブラウザにだけ残ります。

サンプルの記入スコアは100点ですが、15本の経路のうち最後まで通るのは5本だけです。
必須項目が埋まっていることと、設計が決まっていることは別だと分かります。
ユースケースは3件あり、最初はどれもゴールに着きません。

## できること

- **ホーム**: 次に答える問いを1つ出し、どこまで進んだかを示します
- **試運転**: 設計書から画面を組み立て、操作に沿って画面、検査、API、データ、表示の順に追います
- **路線図**: 全経路を線で描き、どこで途切れるかを一覧します
- **ユースケース**: 誰が何をしたくて、どうなれば成功かを書き、いまの設計書でそこへ着くかを確かめます
- **問いへの回答**: 止まった場所で、設計書にある候補から選ぶか自由に書いて答えます。理由を残して「扱わない」と決めることもできます
- **テスト項目表**: 全経路を結合テストの項目としてCSVに書き出します
- **設計書の編集**: 画面仕様書、API仕様書、ER設計書、業務ルールを表とフォームで書きます
- **点検**: 必須項目、命名、参照切れを検査します
- **AIツールとの接続**: Claude Codeなどから、設計書の読み書きと試運転ができます（MCP）
- **入出力**: JSONの取り込みと、JSON・CSV・Markdownへの書き出し

試運転はAIを使いません。同じ設計書からは必ず同じ結果が出ます。
文言から推測した対応づけには、画面に「推測」と表示します。

## AIツールとつなぐ（MCP）

HaltrailはMCPサーバーとして動きます。右上のメニューの「AIツールとつなぐ」で接続キーを発行すると、
Claude CodeとClaude Desktop向けの設定がそのまま表示されます。アドレスは `http://localhost:3000/mcp` です。

- できること: 設計書を読む・作る・書き換える、試運転、問いへの回答、点検、テスト項目表の取得
- できないこと: 削除、接続キーの管理、アカウントの変更
- 接続キーは「読み書き」か「読むだけ」を選べ、いつでも取り消せます
- AIには、問いの答えを推測で書かず利用者に確かめるよう伝えています。守るかどうかはAI次第なので、書かれた答えは確認してください

claude.aiのWeb版からは、インターネットに公開していないHaltrailにはつながりません。

## コンセプト

- 自由度より一貫性を優先する
- Markdown は出力形式の一つであり、内部表現の前提にしない
- 埋まっていることではなく、決まっていることを確かめる

## Repository 構成

```text
haltrail/
├── apps/
│   ├── web/                # 設計書編集 UI
│   └── api/                # 保存・検証・将来のAI連携API
├── packages/
│   ├── document-schema/    # 設計書の構造定義とテンプレート
│   ├── spec-runtime/       # 設計書を試運転するエンジン
│   ├── lint-rules/         # 設計書品質ルール
│   ├── editor-engine/      # 未実装
│   └── ui/                 # 未実装
├── docs/
│   ├── product/            # ビジョン・思想
│   └── architecture/       # 構成方針・設計原則
└── infra/
    └── docker/             # インフラ定義の置き場
```

## 開発環境（Docker Compose）

ローカル開発用に、以下 3 サービスを `docker-compose.yml` で起動できます。

- `web`: Next.js + TypeScript (port `3000`)
- `api`: FastAPI + Uvicorn (port `8000`)
- `db`: PostgreSQL 16 (port `5432`)

### 起動方法

```bash
cp .env.example .env
docker compose up --build
```

または npm script を使う場合:

```bash
pnpm docker:up
```

### アクセス先

- Web: http://localhost:3000
- 登録不要のお試し: http://localhost:3000/demo
- API root: http://localhost:8000/
- API health: http://localhost:8000/health
- PostgreSQL: `localhost:5432`

### メールの設定（パスワードの再設定）

ログイン画面の「パスワードを忘れたとき」から、再設定のリンクをメールで送ります。
何も設定しなければメールは送らず、`docker compose logs api` に内容を出します。

実際に送るには `.env` に書いて起動し直します。SMTPで送れるサービスならどれでも使えます。ロリポップの場合:

```bash
SMTP_HOST=smtp.lolipop.jp
SMTP_PORT=465
SMTP_USER=noreply@example.com          # 作成したメールアドレス
SMTP_PASSWORD='メールアドレスのパスワード'
WEB_URL=http://localhost:3000          # 利用者が開くHaltrailのアドレス
```

`.env` はGitに入れないでください。

### SpecForgeだったころのデータを引き継ぐ

製品名とリポジトリ名が変わり、データベースの保存先も変わりました。以前のデータを使い続けるには、
更新を取り込む前に元のフォルダで `docker compose down` を実行し、取り込んだあと、起動する前に一度だけ次を実行します。

```bash
docker volume ls | grep specforge      # 元の保存先の名前を確かめる
docker run --rm -v specforge_specforge-db-data:/from:ro -v haltrail_haltrail-db-data:/to \
  postgres:16 cp -a /from/. /to/
```

写したデータベースの名前、利用者、パスワードは元のままなので、`.env` の `POSTGRES_*` と `DATABASE_URL` は書き換えません。
`.env` がなければ、これらを元の値（すべて `specforge`）で書いておきます。元の保存先は消えずに残ります。

### 停止

```bash
docker compose down
```

## 開発方針
1. apps と packages の責務を混ぜない
2. document-schema / spec-runtime / lint-rules を中核として育てる
3. Markdown は出力形式の一つであり、内部表現の前提にしない
4. 汎用的すぎる `utils` / `common` の乱立を避ける
5. 仕様と思想を docs に明文化し、実装より先に整合性を取る

## テスト

```bash
pnpm test                               # 各パッケージの単体テスト
cd apps/web && pnpm exec playwright test  # 画面の通しテスト（APIは不要）
cd apps/api && python -m pytest         # API
```

## コード品質ツール

ESLint と Prettier を導入しています。

```bash
# Lint 実行
pnpm lint

# Lint 自動修正
pnpm lint:fix

# フォーマット
pnpm format

# フォーマットチェック
pnpm format:check
```

## ドキュメント
- Docs Index: `docs/README.md`
- Product Vision: `docs/product/vision.md`
- Product Quality Principles: `docs/product/quality-principles.md`
- User Guide: `docs/product/user-guide.md`
- Architecture Structure: `docs/architecture/repository-structure.md`
- Architecture Principles: `docs/architecture/architecture-principles.md`
