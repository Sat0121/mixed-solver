# MIXED Solver

自作したポーカー系ソルバーをまとめたサイトです。トップページから各ソルバーを開けます。

サイト: https://sat0121.github.io/mixed-solver/

## 入っているもの

| フォルダ | 内容 |
| --- | --- |
| `/`（index.html, shared.js, shared.css, cards/） | トップページ「MIXED Solver」 |
| `nlh/` | NLH レンジ表（9max トーナメントのプリフロップ＋代表的なフロップ） |
| `draw/` | 2-7 トリプルドロー / バドゥーギ ソルバー |
| `ofc/` | チャイポ（プログレッシブ・パイナップル OFC）ソルバー |
| `super-holdem/` | Super Hold'em レンジ表（ハンド3枚のホールデム） |

すべて静的なHTML/JavaScriptで、ブラウザだけで動きます。オマハとスタッドはトップページのデザインのみで、ソルバーはまだありません。

## 手元で開くとき

ES modules と fetch を使うので、ファイルを直接開かずにローカルサーバーで開いてください。

```
python3 -m http.server 8000
```
