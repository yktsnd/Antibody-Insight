<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../../docs/assets/antibody-insight-lockup-dark.png">
    <img width="390" src="../../docs/assets/antibody-insight-lockup-light.png" alt="Antibody Insight">
  </picture>
</h1>
<p align="center"><a href="../../README.md">English</a> · <a href="../../docs/ja/README.md">日本語</a> · <a href="../../docs/zh-CN/README.md">简体中文</a> · <b>繁體中文</b> · <a href="../../docs/pt-BR/README.md">Português (BR)</a> · <a href="../../docs/es/README.md">Español</a></p>

<p align="center"><strong>從圖表一路追蹤到立體結構中的單一殘基。</strong></p>
<p align="center"><a href="https://yktsnd.github.io/Antibody-Insight/"><strong>▶ 線上試用</strong></a> · <a href="https://yktsnd.github.io/Antibody-Insight/?example=compare&amp;plot=tap2">TAP-2 比較</a> · <a href="https://github.com/yktsnd/Antibody-Insight/releases/download/v2026.12.24/AntibodyInsight-Windows-x64.zip"><strong>下載 Windows 版 ↓</strong></a></p>
<p align="center">
  <a href="https://github.com/yktsnd/Antibody-Insight/actions/workflows/web.yml"><img alt="Web UI CI" src="https://github.com/yktsnd/Antibody-Insight/actions/workflows/web.yml/badge.svg?branch=main"></a>
  <a href="#web"><img alt="Web • Node 24" src="https://img.shields.io/badge/Web-Node_24-007968"></a>
  <a href="#windows"><img alt="Windows • Python 3.12" src="https://img.shields.io/badge/Windows-Python_3.12-3261A8"></a>
  <a href="../../web/public/structures/atlas/SOURCES.md"><img alt="10 PDB examples" src="https://img.shields.io/badge/PDB-10_examples-7552AE"></a>
  <a href="../../examples/references/README.md"><img alt="TAP-2 • 664 Fvs" src="https://img.shields.io/badge/TAP--2-664_Fvs-AB492F"></a>
  <a href="../../LICENSE"><img alt="Apache 2.0" src="https://img.shields.io/badge/Code-Apache_2.0-253550"></a>
</p>

[![查看 9YZZ 的連接子與藥物、IMGT 與 Kabat 編號及 TAP-2 分布](../../docs/assets/tour.gif)](https://raw.githubusercontent.com/yktsnd/Antibody-Insight/main/docs/assets/antibody-insight.mp4)

<p align="center"><a href="https://raw.githubusercontent.com/yktsnd/Antibody-Insight/main/docs/assets/antibody-insight.mp4"><strong>▶ 觀看影片 · 20 秒</strong></a>　·　<a href="https://yktsnd.github.io/Antibody-Insight/?pdb=9YZZ&amp;chain=H&amp;feature=A1CZS">開啟 9YZZ 的偶聯位點</a>　·　<a href="../../docs/assets/cover.png">靜態圖</a>　·　<a href="#web">Web</a>　·　<a href="#windows">Windows</a></p>

**[首版](https://github.com/yktsnd/Antibody-Insight/releases/tag/v2026.12.24) · 持續開發中**

哪裡用起來不順手？還希望加入哪些功能？歡迎[提出 Issue](https://github.com/yktsnd/Antibody-Insight/issues/new) 或[寫信](mailto:yukiti.snd@gmail.com)告訴我。也非常歡迎[提交 PR](https://github.com/yktsnd/Antibody-Insight/pulls)，無論是小幅修正或改善翻譯。請勿附上機密研究資料。

## CDR 總長度相同，序列差在哪裡？

在 TAP-2 分布圖上，C098 和 C099 的 CDR 總長度都是 **46 個胺基酸**。點選任一菱形標記，查看重鏈序列的**第 27 位**。C098 在這裡是 **F**，C099 是 **I**。開啟 **Overlay**，在疊合的立體結構中比對這個位置。

![TAP-2 分布、重鏈第 27 位的 F 與 I，以及兩個結構的疊合結果](../../docs/assets/comparison.png)

**讓同事接著探索。** 在可編輯的工作區選擇 **Menu → Export JSON** 匯出專案，再用 **Bookmarks & sharing… → Save Web view** 儲存檢視畫面。同事可透過 **Open project…** 同時開啟兩個檔案，在獨立的副本中繼續操作。專案 JSON 包含資料和筆記，分享前請先確認授權範圍。

**換個問題試試。** 從 [10 個結構範例](../../docs/structure-examples.md)中選擇完整抗體、Fab 片段或抗體與抗原的複合體。開啟 1N8Z 觀察 trastuzumab 與 HER2 的相對位置。Windows 版也有[兩種抗 CD20 抗體的比較範例](../../docs/cd20-tap2-walkthrough.md)。

兩個版本皆可在本機免費執行，無須註冊。操作介面為英文。缺失值與零分開顯示，由研究人員自行選擇候選抗體。

## Web

**繼續分析結構。** 在 Sequences → % ID 查看共有編號位置的一致率，在 Structures → Atoms 查看側鏈元素。使用 Save → Observation card 儲存 PNG。匯出專案 JSON 後，在本機 Web 版選取 Open project，或直接用 Edit copy 建立獨立副本。在 Plots 中切換 Measurements 和 Reference distributions。分享前請檢查 JSON 中的序列與座標。

[線上試用](https://yktsnd.github.io/Antibody-Insight/) · [TAP-2 比較](https://yktsnd.github.io/Antibody-Insight/?example=compare&plot=tap2)

[美國、歐盟和日本抗體藥物](https://yktsnd.github.io/Antibody-Insight/?market=1) · [美國參考分布（15 項）](https://yktsnd.github.io/Antibody-Insight/?market=properties) · [PDB 1MLC](https://yktsnd.github.io/Antibody-Insight/?pdb=1MLC)

檢視內建的十個範例以外的結構時，瀏覽器會將公開的 PDB 編號傳送至 RCSB 或 PDBe。請使用本機版匯入私人資料或編輯專案。

**從原始碼執行**

安裝 Node.js 24 後，在儲存庫根目錄執行以下指令。

```sh
cd web
npm ci
npm run dev -- --host 127.0.0.1 --strictPort
```

啟動後開啟 [TAP-2 比較範例](http://127.0.0.1:3000/?example=compare&plot=tap2)，或進入 [My workspace](http://127.0.0.1:3000/?workspace=1) 編輯。清除瀏覽器資料前，請先匯出 JSON 備份。

## Windows

[下載 Windows 版 (x64 ZIP)](https://github.com/yktsnd/Antibody-Insight/releases/download/v2026.12.24/AntibodyInsight-Windows-x64.zip) · [Releases / SHA-256](https://github.com/yktsnd/Antibody-Insight/releases/tag/v2026.12.24)

公開版 ZIP 未包含人類及小鼠的密碼子參考資料。計算密碼子指標或重現以 CAI 為基礎的編輯時，請使用原本的本機環境。

完整解壓縮 ZIP 後，執行資料夾中的 `AntibodyInsight.exe`。此預覽版未經數位簽署，需要 Microsoft Edge WebView2。使用 ZIP 版無須安裝 Python。

**從原始碼執行**

安裝 Python 3.12 和 Microsoft Edge WebView2 後，在儲存庫根目錄使用 PowerShell 執行以下指令。

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\start.ps1
```

Windows 版使用 `.ais` 儲存專案、`.aisnap` 儲存檢視畫面。網頁版使用 JSON 和 `.aiview`。還原時需要同一版本中相符的專案資料。

## 資料來源與指南

影片開頭呈現 [9YZZ](https://www.rcsb.org/structure/9YZZ) 的連接子與藥物。另一個 C098/C099 比較範例使用 [7N3G](https://www.rcsb.org/structure/7N3G) 和 [7N3H](https://www.rcsb.org/structure/7N3H)。TAP-2 百分位數顯示該指標在 664 個處於臨床開發階段的 Fv 中的相對位置，無法據此判斷療效或推論胺基酸替換的影響。

[操作指南（英文）](../../docs/workbench.md) · [Windows 指南](../../docs/desktop-guide.md) · [參考資料](../../examples/references/README.md) · [驗證紀錄](../../DEVELOPMENT.md) · [第三方聲明](../../THIRD_PARTY.md) · [授權條款](../../LICENSE)
