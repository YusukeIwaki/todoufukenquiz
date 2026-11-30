# 県庁所在地クイズ

小学3〜5年生向けの、都道府県の県庁所在地を覚えるクイズです。iPad（横向き）＋ Apple Pencil を想定しています。

白地図で黄色くぬられた県について、次の3つに答えます。

1. 県庁所在地の場所に、地図上でしるしをつける（自動で採点）
2. 何県かを手書きする（正解を見て自分で ○× をつける）
3. 県庁所在地の名前を手書きする（同上）

## 動かし方

ビルド不要の静的サイトです。フォルダごと静的ホスティング（GitHub Pages など）に置いてください。
オフライン対応（Service Worker）は HTTPS または localhost で配信したときに有効になります。

```sh
python3 -m http.server 8000   # http://localhost:8000/
```

- Webクリップ（ホーム画面に追加）から開くと全画面のアプリとして動きます。
- 成績は端末内（localStorage）にだけ保存されます。Safari と Webクリップでは別々に保存されます。
- `main` に push すると GitHub Actions（`.github/workflows/pages.yml`）が GitHub Pages にデプロイします。
  リポジトリの Settings → Pages → Source を「GitHub Actions」にしておいてください。
- `sw.js` の `VERSION` はデプロイ時にコミットIDへ自動で書きかえられます。ほかの方法で配信する場合は、更新のたびに手で上げてください。

## Webクリップの配布

インストール用ページ <https://yusukeiwaki.github.io/todoufukenquiz/install.html> から構成プロファイル（`todoufukenquiz.mobileconfig`）をダウンロードできます。

- iPad の Safari で開く →「許可」→ 設定アプリの「ダウンロード済みのプロファイル」からインストールすると、ホーム画面に全画面表示のアイコンが追加されます。
- MDM で配る場合は、このファイルをそのまま取り込めます。
- 署名していないので、手動インストール時は「未署名」と表示されます。
- 公開URLやアイコンを変えたら `python3 tools/build-profile.py` で作りなおしてください。

## 構成

| ファイル | 内容 |
| --- | --- |
| `index.html` / `css/style.css` / `js/app.js` | アプリ本体 |
| `js/data.js` | 都道府県の形・県庁所在地のデータ（自動生成） |
| `tools/build-data.py` | `js/data.js` を作るスクリプト |
| `sw.js` / `manifest.webmanifest` / `icons/` | オフライン対応・アイコン |

## 地図データ

[Natural Earth](https://www.naturalearthdata.com/)（パブリックドメイン）の 1:10m Admin 1 を使用しています。
