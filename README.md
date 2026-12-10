# エイビーのサイト

[ebii.net](https://ebii.net/) のソースコード。HTML・CSS・JavaScriptで構成された静的サイトです。

## ローカルでの開発

Node.js 24 を推奨します（20 以上）。

```sh
npm install
npx playwright install chromium
npm run build
python3 -m http.server 8000 --directory dist
```

[localhost:8000](http://localhost:8000/) で確認できます。`npm test` で自動テストを実行します。

## 作品の追加・編集

`works.txt` を編集します。カテゴリーは `Music`、`Development`、`Travel`、`Other Works` の4種類です。

```ini
[Development]
title = 作品名
description = 作品の説明
url = https://example.com/
image = thumbnails/example.webp
```

- `title`、`description`、`url` は必須です。`subtitle` と `image` は任意です。
- 作品同士は空行で区切ります。掲載順は記載順です。
- 作品のサムネイルは `src/thumbnails/` に配置するか、外部URLを指定します。ビルド時に `dist/thumbnails/` へコピーされます。サイト共通の画像素材は `src/img/` に配置します。指定された画像がリポジトリ内にない場合は警告のみを出し、HTMLと構造化データの画像URLを維持します。公開先に配置済みの画像も参照できます。

作品カード・カテゴリーの件数・構造化データはビルド時に自動生成されます。

## ビルド・公開

GitHub Actions の `Build` は push・Pull Request・手動実行で起動し、ビルドとテストを実行します。

成功した実行の **Artifacts → ebii-site-dist** から公開用ファイルをダウンロードできます（保存期間30日）。自動デプロイは行いません。

`dist/` の中身を公開先に配置してください。公開先に配置済みの `thumbnails/` やファビコンなど、ビルド成果物に含まれない既存素材は削除しないでください。

通常のビルドではHTML・CSS・JavaScriptを最小化し、Brotli（`.br`）とgzip（`.gz`）の事前圧縮ファイルも生成します。圧縮ファイルを利用するにはサーバー側の設定が必要です。不要な場合は `npm run build:plain` を実行してください。

## OGP画像

`npm run build` は Playwright の Chromium で `ogp.html` を撮影し、1200×630px の `dist/ogp.png` を自動生成します。背景素材とnpmで管理するフォントの読み込み完了を待って撮影します。撮影に失敗するとビルドも失敗します。

GitHub Actions でも同じ処理を実行し、生成画像を公開用Artifactに含めます。`ogp.html` 自体は公開しません。`src/ogp.png` の手動配置は不要です。

撮影デザインを確認するには、`npm install` 後にリポジトリのルートで次を実行します。

```sh
python3 -m http.server 8000
```

[localhost:8000/ogp.html](http://localhost:8000/ogp.html) を開いて確認できます。

## ディレクトリ構成

```text
.github/workflows/  GitHub Actions
src/
  index.html        HTMLテンプレート
  css/              スタイル
  js/               スクリプト
  img/              サイト共通の画像素材
  thumbnails/       作品のサムネイル
  schema.json       構造化データ
ogp.html            OGP撮影用ページ
works.txt           作品一覧
build.cjs           ビルドスクリプト
render-ogp.cjs      OGP自動撮影
test.cjs            テスト
```

`dist/` は自動生成されるため、直接編集せずGit管理にも含めません。
