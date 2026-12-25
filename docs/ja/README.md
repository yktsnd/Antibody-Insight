<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../../docs/assets/antibody-insight-lockup-dark.png">
    <img width="390" src="../../docs/assets/antibody-insight-lockup-light.png" alt="Antibody Insight">
  </picture>
</h1>
<p align="center"><a href="../../README.md">English</a> · <b>日本語</b> · <a href="../../docs/zh-CN/README.md">简体中文</a> · <a href="../../docs/zh-TW/README.md">繁體中文</a> · <a href="../../docs/pt-BR/README.md">Português (BR)</a> · <a href="../../docs/es/README.md">Español</a></p>

<p align="center"><strong>グラフから、立体構造の一残基へ。</strong></p>
<p align="center"><a href="https://yktsnd.github.io/Antibody-Insight/"><strong>▶ Web版を試す</strong></a> · <a href="https://yktsnd.github.io/Antibody-Insight/?example=compare&amp;plot=tap2">TAP-2比較</a> · <a href="https://github.com/yktsnd/Antibody-Insight/releases/download/v2026.12.24/AntibodyInsight-Windows-x64.zip"><strong>Windows版 ↓</strong></a></p>
<p align="center">
  <a href="https://github.com/yktsnd/Antibody-Insight/actions/workflows/web.yml"><img alt="Web UI CI" src="https://github.com/yktsnd/Antibody-Insight/actions/workflows/web.yml/badge.svg?branch=main"></a>
  <a href="#web"><img alt="Web • Node 24" src="https://img.shields.io/badge/Web-Node_24-007968"></a>
  <a href="#windows"><img alt="Windows • Python 3.12" src="https://img.shields.io/badge/Windows-Python_3.12-3261A8"></a>
  <a href="../../web/public/structures/atlas/SOURCES.md"><img alt="10 PDB examples" src="https://img.shields.io/badge/PDB-10_examples-7552AE"></a>
  <a href="../../examples/references/README.md"><img alt="TAP-2 • 664 Fvs" src="https://img.shields.io/badge/TAP--2-664_Fvs-AB492F"></a>
  <a href="../../LICENSE"><img alt="Apache 2.0" src="https://img.shields.io/badge/Code-Apache_2.0-253550"></a>
</p>

[![9YZZのリンカーと薬物の結合部位、IMGT・Kabat番号、TAP-2分布をたどる](../../docs/assets/tour.gif)](https://raw.githubusercontent.com/yktsnd/Antibody-Insight/main/docs/assets/antibody-insight.mp4)

<p align="center"><a href="https://raw.githubusercontent.com/yktsnd/Antibody-Insight/main/docs/assets/antibody-insight.mp4"><strong>▶ 動画 · 20秒</strong></a>　·　<a href="https://yktsnd.github.io/Antibody-Insight/?pdb=9YZZ&amp;chain=H&amp;feature=A1CZS">9YZZの結合部位を開く</a>　·　<a href="../../docs/assets/cover.png">静止画</a>　·　<a href="#web">Web</a>　·　<a href="#windows">Windows</a></p>

**[初版](https://github.com/yktsnd/Antibody-Insight/releases/tag/v2026.12.24) · 現在も開発中です**

「ここが使いにくい」「こんな機能がほしい」など、改善のご提案を大募集中です。[Issue](https://github.com/yktsnd/Antibody-Insight/issues/new) または [メール](mailto:yukiti.snd@gmail.com) でお気軽にお知らせください。小さな修正や翻訳も含め、[プルリクエスト（PR）](https://github.com/yktsnd/Antibody-Insight/pulls) も大歓迎です！ 機密の研究データは含めないでください。

## CDRの合計は同じ。配列はどこが違う？

TAP-2の分布で、C098とC099はどちらも**総CDR長46残基**に重なります。ひし形の点を選び、重鎖の配列を**27番**までたどると、C098は**F**、C099は**I**です。**Overlay** で2つの構造を重ねて、同じ位置を見比べてください。

![同じ画面でTAP-2の分布、重鎖27番のFとI、構造の重ね合わせを確認](../../docs/assets/comparison.png)

**同僚に続きを見てもらう。** 編集画面で **Menu → Export JSON** を選び、**Bookmarks & sharing… → Save Web view** で表示を保存します。受け取った人は **Open project…** で2ファイルを一緒に開けます。別案件として保存するため、元の作業に戻れます。JSONにはデータやメモも含まれます。共有範囲を確認してください。

**別の問いから始める。** [全長抗体・Fab・抗原との複合体の10例](../../docs/structure-examples.md)から選べます。1N8ZではトラスツズマブとHER2の位置関係を観察できます。Windows版には[抗CD20抗体の比較例](../../docs/cd20-tap2-walkthrough.md)もあります。

両方とも無料で手元のPCで動き、アカウントは不要です。画面は英語です。欠測とゼロを区別し、候補の選択は研究者に委ねます。

## Web

**[Fabの比較](https://yktsnd.github.io/Antibody-Insight/?pdb=1HIL&chain=B&residue=93&vs=1DBJ&other=H)から続ける。** Sequences → % ID で共通の番号が付いた位置の一致率、Structures → Atoms で側鎖の元素を確認できます。Save → Observation card でPNGを保存。編集するには、Save から書き出したJSONをローカルWebの Open project で開きます。ローカルWebでは Edit copy で直接複製できます。Plots で Measurements と Reference distributions を切り替えられます。JSONには配列や座標が含まれるので、共有前に確認してください。

[Web版を試す](https://yktsnd.github.io/Antibody-Insight/) · [TAP-2比較](https://yktsnd.github.io/Antibody-Insight/?example=compare&plot=tap2)

[米国・EU・日本の抗体医薬品](https://yktsnd.github.io/Antibody-Insight/?market=1) · [米国の参照分布15指標](https://yktsnd.github.io/Antibody-Insight/?market=properties) · [PDB 1MLC](https://yktsnd.github.io/Antibody-Insight/?pdb=1MLC)

同梱10例以外の構造を開くと、ブラウザーが公開PDB IDをRCSBまたはPDBeに送ります。手元の資料の取り込みと編集にはローカル版をご利用ください。

**ソースから起動する**

Node.js 24を用意し、リポジトリのルートで実行します。

```sh
cd web
npm ci
npm run dev -- --host 127.0.0.1 --strictPort
```

起動後に[TAP-2の比較例](http://127.0.0.1:3000/?example=compare&plot=tap2)または編集用の[My workspace](http://127.0.0.1:3000/?workspace=1)を開きます。ブラウザーの保存領域を消去する前にJSONを書き出してください。

## Windows

[Windows版 (x64 ZIP)](https://github.com/yktsnd/Antibody-Insight/releases/download/v2026.12.24/AntibodyInsight-Windows-x64.zip) · [Releases / SHA-256](https://github.com/yktsnd/Antibody-Insight/releases/tag/v2026.12.24)

公開ZIPにはヒト・マウスのコドン参照データを含めていません。コドン指標の計算やCAIに基づく編集・再現には、元のローカル環境をお使いください。

ZIP全体を展開し、フォルダー内の `AntibodyInsight.exe` を起動します。未署名のプレビュー版です。Microsoft Edge WebView2が必要です。ZIP版にPythonは不要です。

**ソースから起動する**

Python 3.12とMicrosoft Edge WebView2を用意し、リポジトリのルートからPowerShellで実行します。

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\start.ps1
```

Windows版の案件は `.ais`、表示は `.aisnap` です。Web版はJSONと `.aiview` を使います。復元には同じ版の一致する案件が必要です。

## 出典とガイド

動画の冒頭は[9YZZ](https://www.rcsb.org/structure/9YZZ)のリンカー・薬物部分です。別のC098/C099比較例は[7N3G](https://www.rcsb.org/structure/7N3G)と[7N3H](https://www.rcsb.org/structure/7N3H)です。TAP-2のパーセンタイルは臨床開発段階の664件のFvの中での位置を表します。薬効や置換の影響は判断できません。

[操作ガイド（英語）](../../docs/workbench.md) · [Windows版（英語）](../../docs/desktop-guide.md) · [参照データ](../../examples/references/README.md) · [開発記録](../../docs/ja/DEVELOPMENT.md) · [第三者の権利表記](../../THIRD_PARTY.md) · [ライセンス](../../LICENSE)
