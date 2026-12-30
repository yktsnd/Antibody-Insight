<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../assets/antibody-insight-lockup-dark.png">
    <img width="390" src="../assets/antibody-insight-lockup-light.png" alt="Antibody Insight">
  </picture>
</h1>
<p align="center"><a href="../../README.md">English</a> · <b>日本語</b> · <a href="../zh-CN/README.md">简体中文</a> · <a href="../zh-TW/README.md">繁體中文</a> · <a href="../pt-BR/README.md">Português (BR)</a> · <a href="../es/README.md">Español</a></p>

<p align="center"><strong>抗体を、配列から立体構造まで。</strong></p>
<p align="center"><a href="https://yktsnd.github.io/Antibody-Insight/"><strong>▶ Web版を試す</strong></a> · <a href="https://yktsnd.github.io/Antibody-Insight/?example=compare&amp;plot=tap2">TAP-2比較</a> · <a href="https://github.com/yktsnd/Antibody-Insight/releases/download/v2026.12.29.5/AntibodyInsight-Windows-x64.zip"><strong>Windows版 ↓</strong></a></p>
<p align="center"><a href="../tap2-local.md">端末内でTAP-2を計算</a></p>
<p align="center">
  <a href="https://github.com/yktsnd/Antibody-Insight/actions/workflows/web.yml"><img alt="Web UI CI" src="https://github.com/yktsnd/Antibody-Insight/actions/workflows/web.yml/badge.svg?branch=main"></a>
  <a href="#web"><img alt="Web • Node 24" src="https://img.shields.io/badge/Web-Node_24-007968"></a>
  <a href="#windows"><img alt="Windows • Python 3.12" src="https://img.shields.io/badge/Windows-Python_3.12-3261A8"></a>
  <a href="../../web/public/structures/atlas/SOURCES.md"><img alt="10 PDB examples" src="https://img.shields.io/badge/PDB-10_examples-7552AE"></a>
  <a href="../../examples/references/README.md"><img alt="TAP-2 • 664 Fvs" src="https://img.shields.io/badge/TAP--2-664_Fvs-AB492F"></a>
  <a href="../../LICENSE"><img alt="Apache 2.0" src="https://img.shields.io/badge/Code-Apache_2.0-253550"></a>
</p>

[![抗体を、配列から立体構造まで。](../assets/tour.gif)](https://github.com/yktsnd/Antibody-Insight/releases/download/v2026.12.26/Antibody-Insight-Explore.mp4)

<p align="center"><a href="https://github.com/yktsnd/Antibody-Insight/releases/download/v2026.12.26/Antibody-Insight-Explore.mp4"><strong>▶ 動画を見る · 30秒</strong></a> · <a href="features.md">機能と操作</a> · <a href="../roadmap.md">開発予定</a></p>

グラフの一点から、気になる残基へ。立体構造の原子を選べば、配列の同じ位置に戻れます。

## まず試す

| やりたいこと | 操作 |
| --- | --- |
| [配列を比べる](https://yktsnd.github.io/Antibody-Insight/?example=compare&plot=tap2) | C098 / C099 → Sequences → Align → IMGT / Kabat |
| [抗原との接触を見る](https://yktsnd.github.io/Antibody-Insight/?pdb=1N8Z&chain=B) | 1N8Z → Structures → Antigen · HER2 |
| [修飾位置を探す](https://yktsnd.github.io/Antibody-Insight/?pdb=9YZZ&chain=H&feature=A1CZS) | 9YZZ → Modification → Linker–payload |
| [医薬品を探す](https://yktsnd.github.io/Antibody-Insight/?market=1) | Format → ADC / BsAb / VHH |
| [観察を画像に残す](https://yktsnd.github.io/Antibody-Insight/?pdb=1IGT&chain=B) | 1IGT → Save → Observation card |

**手元の資料**　[Windows](#windows) · SnapGene / Excel / mmCIF　 ·　[Web](#web) · FASTA / GenBank / CSV (local)

**[機能と操作](features.md)** · [Surface / SAP / Overlay](../structure-examples.md) · [Windows](../desktop-guide.md)

<details>
<summary>CDRの合計は同じ。配列はどこが違う？</summary>

TAP-2の分布で、C098とC099はどちらも**総CDR長46残基**に重なります。ひし形の点を選び、重鎖の配列を**27番**までたどると、C098は**F**、C099は**I**です。**Overlay** で2つの構造を重ねて、同じ位置を見比べてください。

![同じ画面でTAP-2の分布、重鎖27番のFとI、構造の重ね合わせを確認](../assets/comparison.png)

**Sequences** で確認済みコドンの真下にアミノ酸と残基番号を表示します。**Protein → Profile** では疎水性グラフのFR・CDRを選択できます。

**Plots** でDNAを選択すると局所GCを表示します。%MinMaxとSummaryのCAIは確認済みCDSが対象です。[計算方法・参照表](../plot-methods.md)

TAP-2の参照集団は臨床開発段階の664件のFvです。3版とも対応するVH/VL座標から総CDR長・PSH・PPC・PNC・SFvCSPを端末内で計算します。1IGTのB鎖では相手にA鎖を選択します。入力座標から直接計算した構造4指標にはモデル由来の順位を付けません。順位から薬効は判断できません。

</details>

## Web

[プライバシーと利用状況の集計](https://yktsnd.github.io/Antibody-Insight/privacy.html) · 初期設定はオフです。同意した場合だけ、決められた操作と流入元のコードをCloudflareへ送信します。ファイル名や研究データは集計に送りません。設定は **Usage counts** で変更できます。

[米国・EU・日本の抗体医薬品](https://yktsnd.github.io/Antibody-Insight/?market=1) · [米国の参照分布15指標](https://yktsnd.github.io/Antibody-Insight/?market=properties) · [PDB 1MLC](https://yktsnd.github.io/Antibody-Insight/?pdb=1MLC)

公開PDB IDを入力するか、手元の .pdb を1件ドロップして一時表示できます。**Edit copy** でこのブラウザーに保存できます。バックアップにはJSONを使います。 同梱10例以外の構造を開くと、ブラウザーが公開PDB IDをRCSBまたはPDBeに送ります。

<details>
<summary>ローカルで起動 · Node.js 24</summary>

Node.js 24を用意し、リポジトリのルートで実行します。

```sh
cd web
npm ci
npm run dev -- --host 127.0.0.1 --strictPort
```

起動後に[TAP-2の比較例](http://127.0.0.1:3000/?example=compare&plot=tap2)または編集用の[My workspace](http://127.0.0.1:3000/?workspace=1)を開きます。ブラウザーの保存領域を消去する前にJSONを書き出してください。

</details>

## Windows

Windows版もローカルWeb版と同じ4ペインで起動します。単一シートのExcelテンプレートとSnapGeneのDNAファイルは **Import** から、既存の .ais 案件は **Desktop projects · .ais** から開きます。案件の **Menu → Explore selected structure** で、選択中の構造と対応する残基を新画面で確認できます。

[Windows版 (x64 ZIP)](https://github.com/yktsnd/Antibody-Insight/releases/download/v2026.12.29.5/AntibodyInsight-Windows-x64.zip) · [Releases / SHA-256](https://github.com/yktsnd/Antibody-Insight/releases/tag/v2026.12.29.5)

ZIP全体を展開し、フォルダー内の `AntibodyInsight.exe` を起動します。未署名のプレビュー版です。Microsoft Edge WebView2が必要です。ZIP版にPythonは不要です。

共通画面のPlotsで種別のCAI・%MinMaxを表示できます。旧Python版の編集に使う参照ファイルは公開ZIPに含みません。

<details>
<summary>ローカルで起動 · Python 3.12</summary>

Python 3.12とMicrosoft Edge WebView2を用意し、リポジトリのルートからPowerShellで実行します。

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\start.ps1
```

</details>

Windows版の案件は `.ais`、表示は `.aisnap` です。Web版はJSONと `.aiview` を使います。復元には同じ版の一致する案件が必要です。

## 今後の予定

この棒が示す平均値は、どの条件で何回測定したものか。まず、測定条件と反復数、棒が表示されない理由を読み取りやすくします。続いて、別ウィンドウでの操作やプロジェクトの再開時に、見ていた位置に戻りやすくします。 [→ 開発予定](../roadmap.md)

**[無料・開発中](https://github.com/yktsnd/Antibody-Insight/releases/tag/v2026.12.29.5)**

「ここが使いにくい」「こんな機能がほしい」など、改善のご提案を大募集中です。[Issue](https://github.com/yktsnd/Antibody-Insight/issues/new) または [メール](mailto:yukiti.snd@gmail.com) でお気軽にお知らせください。小さな修正や翻訳も含め、[プルリクエスト（PR）](https://github.com/yktsnd/Antibody-Insight/pulls) も大歓迎です！ 機密の研究データは含めないでください。

## 出典とガイド

動画の出典 · [1IGT](https://www.rcsb.org/structure/1IGT) · [7N3G](https://www.rcsb.org/structure/7N3G) · [7N3H](https://www.rcsb.org/structure/7N3H) · [1N8Z](https://www.rcsb.org/structure/1N8Z) · [9YZZ](https://www.rcsb.org/structure/9YZZ)

[操作ガイド（英語）](../workbench.md) · [Windows版（英語）](../desktop-guide.md) · [参照データ](../../examples/references/README.md) · [貢献ガイド（英語）](../../.github/CONTRIBUTING.md) · [第三者の権利表記](../../THIRD_PARTY.md) · [ライセンス](../../LICENSE)
