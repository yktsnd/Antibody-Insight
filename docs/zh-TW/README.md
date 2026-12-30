<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../assets/antibody-insight-lockup-dark.png">
    <img width="390" src="../assets/antibody-insight-lockup-light.png" alt="Antibody Insight">
  </picture>
</h1>
<p align="center"><a href="../../README.md">English</a> · <a href="../ja/README.md">日本語</a> · <a href="../zh-CN/README.md">简体中文</a> · <b>繁體中文</b> · <a href="../pt-BR/README.md">Português (BR)</a> · <a href="../es/README.md">Español</a></p>

<p align="center"><strong>探索抗體，從序列到結構。</strong></p>
<p align="center"><a href="https://yktsnd.github.io/Antibody-Insight/"><strong>▶ 線上試用</strong></a> · <a href="https://yktsnd.github.io/Antibody-Insight/?example=compare&amp;plot=tap2">TAP-2 比較</a> · <a href="https://github.com/yktsnd/Antibody-Insight/releases/download/v2026.12.27.4/AntibodyInsight-Windows-x64.zip"><strong>下載 Windows 版 ↓</strong></a></p>
<p align="center"><a href="../tap2-local.md">TAP-2 本機計算</a> · <a href="https://github.com/yktsnd/Antibody-Insight/releases/download/v2026.12.27.4/AntibodyInsight-TAP2-Local-Web.zip">TAP-2 Local Web ZIP ↓</a></p>
<p align="center">
  <a href="https://github.com/yktsnd/Antibody-Insight/actions/workflows/web.yml"><img alt="Web UI CI" src="https://github.com/yktsnd/Antibody-Insight/actions/workflows/web.yml/badge.svg?branch=main"></a>
  <a href="#web"><img alt="Web • Node 24" src="https://img.shields.io/badge/Web-Node_24-007968"></a>
  <a href="#windows"><img alt="Windows • Python 3.12" src="https://img.shields.io/badge/Windows-Python_3.12-3261A8"></a>
  <a href="../../web/public/structures/atlas/SOURCES.md"><img alt="10 PDB examples" src="https://img.shields.io/badge/PDB-10_examples-7552AE"></a>
  <a href="../../examples/references/README.md"><img alt="TAP-2 • 664 Fvs" src="https://img.shields.io/badge/TAP--2-664_Fvs-AB492F"></a>
  <a href="../../LICENSE"><img alt="Apache 2.0" src="https://img.shields.io/badge/Code-Apache_2.0-253550"></a>
</p>

[![探索抗體，從序列到結構。](../assets/tour.gif)](https://github.com/yktsnd/Antibody-Insight/releases/download/v2026.12.26/Antibody-Insight-Explore.mp4)

<p align="center"><a href="https://github.com/yktsnd/Antibody-Insight/releases/download/v2026.12.26/Antibody-Insight-Explore.mp4"><strong>▶ 觀看影片 · 30 秒</strong></a> · <a href="../features.md">功能與操作</a> · <a href="../roadmap.md">開發計畫</a></p>

從圖中的一個點找到立體結構中的殘基。選取原子即可回到對應的序列位置。

## 快速上手

| 目標 | 操作路徑 |
| --- | --- |
| [比較序列](https://yktsnd.github.io/Antibody-Insight/?example=compare&plot=tap2) | C098 / C099 → Sequences → Align → IMGT / Kabat |
| [查看抗原接觸](https://yktsnd.github.io/Antibody-Insight/?pdb=1N8Z&chain=B) | 1N8Z → Structures → Antigen · HER2 |
| [定位修飾](https://yktsnd.github.io/Antibody-Insight/?pdb=9YZZ&chain=H&feature=A1CZS) | 9YZZ → Modification → Linker–payload |
| [尋找藥物](https://yktsnd.github.io/Antibody-Insight/?market=1) | Format → ADC / BsAb / VHH |
| [儲存觀察圖](https://yktsnd.github.io/Antibody-Insight/?pdb=1IGT&chain=B) | 1IGT → Save → Observation card |

**本機檔案**　[Windows](#windows) · SnapGene / Excel / mmCIF　 ·　[Web](#web) · FASTA / GenBank / CSV (local)

**[功能與操作](../features.md)** · [Surface / SAP / Overlay](../structure-examples.md) · [Windows](../desktop-guide.md)

<details>
<summary>CDR 總長度相同，序列差在哪裡？</summary>

在 TAP-2 分布圖上，C098 和 C099 的 CDR 總長度都是 **46 個胺基酸**。點選任一菱形標記，查看重鏈序列的**第 27 位**。C098 在這裡是 **F**，C099 是 **I**。開啟 **Overlay**，在疊合的立體結構中比對這個位置。

![TAP-2 分布、重鏈第 27 位的 F 與 I，以及兩個結構的疊合結果](../assets/comparison.png)

TAP-2 參考集包括 664 個臨床開發階段的 Fv。網頁版可為符合條件的 VH/VL 配對計算 CDR 總長度。PSH、PPC、PNC 和 SFvCSP 僅提供已發表的參考值。百分位數不能證明療效。

</details>

## Web

[隱私權與使用統計](https://yktsnd.github.io/Antibody-Insight/privacy.html) · 預設關閉。僅在您同意後才向 Cloudflare 傳送預設的操作和來源代碼，不包含檔名或研究資料。可在 **Usage counts** 中變更設定。

[美國、歐盟和日本抗體藥物](https://yktsnd.github.io/Antibody-Insight/?market=1) · [美國參考分布（15 項）](https://yktsnd.github.io/Antibody-Insight/?market=properties) · [PDB 1MLC](https://yktsnd.github.io/Antibody-Insight/?pdb=1MLC)

輸入公開的 PDB ID，或拖入一個 .pdb 檔案暫時檢視。私人專案請使用本機網頁版或 Windows 版。 檢視內建的十個範例以外的結構時，瀏覽器會將公開的 PDB 編號傳送至 RCSB 或 PDBe。

<details>
<summary>在本機執行 · Node.js 24</summary>

安裝 Node.js 24 後，在儲存庫根目錄執行以下指令。

```sh
cd web
npm ci
npm run dev -- --host 127.0.0.1 --strictPort
```

啟動後開啟 [TAP-2 比較範例](http://127.0.0.1:3000/?example=compare&plot=tap2)，或進入 [My workspace](http://127.0.0.1:3000/?workspace=1) 編輯。清除瀏覽器資料前，請先匯出 JSON 備份。

</details>

## Windows

Windows 版使用與本機網頁版相同的介面。透過 **Desktop projects · .ais** 開啟 Excel、SnapGene 或現有專案。選取 **Menu → Explore selected structure** 檢視對應殘基。

[下載 Windows 版 (x64 ZIP)](https://github.com/yktsnd/Antibody-Insight/releases/download/v2026.12.27.4/AntibodyInsight-Windows-x64.zip) · [Releases / SHA-256](https://github.com/yktsnd/Antibody-Insight/releases/tag/v2026.12.27.4)

完整解壓縮 ZIP 後，執行資料夾中的 `AntibodyInsight.exe`。此預覽版未經數位簽署，需要 Microsoft Edge WebView2。使用 ZIP 版無須安裝 Python。

公開版 ZIP 未包含人類及小鼠的密碼子參考資料。計算密碼子指標或重現以 CAI 為基礎的編輯時，請使用原本的本機環境。

<details>
<summary>在本機執行 · Python 3.12</summary>

安裝 Python 3.12 和 Microsoft Edge WebView2 後，在儲存庫根目錄使用 PowerShell 執行以下指令。

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\start.ps1
```

</details>

Windows 版使用 `.ais` 儲存專案、`.aisnap` 儲存檢視畫面。網頁版使用 JSON 和 `.aiview`。還原時需要同一版本中相符的專案資料。

## 開發計畫

這個平均值是由哪些測量結果算出的？我們會先讓實驗條件、重複測量次數，以及部分長條未顯示的原因更容易辨識。接著，會讓使用者在切換視窗或重新開啟專案時，更容易回到原本查看的位置。 [→ 開發計畫](../roadmap.md)

**[免費 · 開發中](https://github.com/yktsnd/Antibody-Insight/releases/tag/v2026.12.27.4)**

哪裡用起來不順手？還希望加入哪些功能？歡迎[提出 Issue](https://github.com/yktsnd/Antibody-Insight/issues/new) 或[寫信](mailto:yukiti.snd@gmail.com)告訴我。也非常歡迎[提交 PR](https://github.com/yktsnd/Antibody-Insight/pulls)，無論是小幅修正或改善翻譯。請勿附上機密研究資料。

## 資料來源與指南

影片來源 · [1IGT](https://www.rcsb.org/structure/1IGT) · [7N3G](https://www.rcsb.org/structure/7N3G) · [7N3H](https://www.rcsb.org/structure/7N3H) · [1N8Z](https://www.rcsb.org/structure/1N8Z) · [9YZZ](https://www.rcsb.org/structure/9YZZ)

[操作指南（英文）](../workbench.md) · [Windows 指南](../desktop-guide.md) · [參考資料](../../examples/references/README.md) · [貢獻指南](../../.github/CONTRIBUTING.md) · [第三方聲明](../../THIRD_PARTY.md) · [授權條款](../../LICENSE)
