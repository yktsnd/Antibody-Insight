<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/antibody-insight-lockup-dark.png">
    <img width="390" src="docs/assets/antibody-insight-lockup-light.png" alt="Antibody Insight">
  </picture>
</h1>
<p align="center"><b>English</b> · <a href="docs/ja/README.md">日本語</a> · <a href="docs/zh-CN/README.md">简体中文</a> · <a href="docs/zh-TW/README.md">繁體中文</a> · <a href="docs/pt-BR/README.md">Português (BR)</a> · <a href="docs/es/README.md">Español</a></p>

<p align="center"><strong>Follow a difference from a plot to a single residue.</strong></p>
<p align="center"><a href="https://yktsnd.github.io/Antibody-Insight/"><strong>▶ Try the Web demo</strong></a> · <a href="https://yktsnd.github.io/Antibody-Insight/?example=compare&amp;plot=tap2">TAP-2 comparison</a> · <a href="https://github.com/yktsnd/Antibody-Insight/releases/download/v2026.12.24/AntibodyInsight-Windows-x64.zip"><strong>Windows x64 ↓</strong></a></p>
<p align="center">
  <a href="https://github.com/yktsnd/Antibody-Insight/actions/workflows/web.yml"><img alt="Web UI CI" src="https://github.com/yktsnd/Antibody-Insight/actions/workflows/web.yml/badge.svg?branch=main"></a>
  <a href="#web"><img alt="Web • Node 24" src="https://img.shields.io/badge/Web-Node_24-007968"></a>
  <a href="#windows"><img alt="Windows • Python 3.12" src="https://img.shields.io/badge/Windows-Python_3.12-3261A8"></a>
  <a href="web/public/structures/atlas/SOURCES.md"><img alt="10 PDB examples" src="https://img.shields.io/badge/PDB-10_examples-7552AE"></a>
  <a href="examples/references/README.md"><img alt="TAP-2 • 664 Fvs" src="https://img.shields.io/badge/TAP--2-664_Fvs-AB492F"></a>
  <a href="LICENSE"><img alt="Apache 2.0" src="https://img.shields.io/badge/Code-Apache_2.0-253550"></a>
</p>

[![Explore the 9YZZ linker–payload, IMGT and Kabat numbering, and TAP-2 distributions](docs/assets/tour.gif)](https://raw.githubusercontent.com/yktsnd/Antibody-Insight/main/docs/assets/antibody-insight.mp4)

<p align="center"><a href="https://raw.githubusercontent.com/yktsnd/Antibody-Insight/main/docs/assets/antibody-insight.mp4"><strong>▶ Watch the film · 20 s</strong></a>　·　<a href="https://yktsnd.github.io/Antibody-Insight/?pdb=9YZZ&amp;chain=H&amp;feature=A1CZS">Open 9YZZ at the attachment site</a>　·　<a href="docs/assets/cover.png">Still image</a>　·　<a href="#web">Web</a>　·　<a href="#windows">Windows</a></p>

**[First release](https://github.com/yktsnd/Antibody-Insight/releases/tag/v2026.12.24) · Under active development**

What would make your work easier? [Open an issue](https://github.com/yktsnd/Antibody-Insight/issues/new) or [email me](mailto:yukiti.snd@gmail.com) with ideas, bugs or anything that slowed you down. [Pull requests](https://github.com/yktsnd/Antibody-Insight/pulls) are very welcome, including small fixes and translations. Please leave out confidential research data.

## Same CDR length. What changes?

C098 and C099 land on **46 amino acids** in the TAP-2 distribution. Click either diamond and follow the heavy chain to position **27**. C098 has **F** there. C099 has **I**. Turn on **Overlay** to inspect the two structures at that position.

![Web workspace with C099 I27 aligned to C098 F27, a TAP-2 distribution and a 3D overlay](docs/assets/comparison.png)

**Send a colleague the view.** In an editable workspace, export the project JSON and save a Web view. Your colleague can open both files together, change the comparison and return to their own work. The project includes notes and data. Review it before sharing.

**Start with a different question.** [Explore a whole IgG, a Fab or a complex](docs/structure-examples.md). Try 1N8Z to see trastuzumab alongside HER2. Or [compare two CD20 antibodies](docs/cd20-tap2-walkthrough.md) in the Windows app.

Both editions are free to run locally. No account required. The app keeps missing values visible and leaves candidate selection to you.

## Web

**Keep working from a structure.** [Compare two Fabs](https://yktsnd.github.io/Antibody-Insight/?pdb=1HIL&chain=B&residue=93&vs=1DBJ&other=H). Choose **Sequences → % ID** for shared numbered positions or **Structures → Atoms** to inspect a side chain. **Save → Observation card** creates a PNG. To continue editing, export the project JSON and open it in local Web with **Open project**. In local Web, **Edit copy** opens an independent project directly. Switch between **Measurements** and **Reference distributions** in Plots. JSON may include private sequences and coordinates.

[Try the Web demo](https://yktsnd.github.io/Antibody-Insight/) · [TAP-2 comparison](https://yktsnd.github.io/Antibody-Insight/?example=compare&plot=tap2)

[US, EU & Japan products](https://yktsnd.github.io/Antibody-Insight/?market=1) · [15 US reference distributions](https://yktsnd.github.io/Antibody-Insight/?market=properties) · [PDB 1MLC](https://yktsnd.github.io/Antibody-Insight/?pdb=1MLC)

For entries outside the ten examples, the browser requests the public ID from RCSB or PDBe. Use the local app for private files and editing.

**Run from source**

From the repository root with Node.js 24 installed, run

```sh
cd web
npm ci
npm run dev -- --host 127.0.0.1 --strictPort
```

Open the [TAP-2 example](http://127.0.0.1:3000/?example=compare&plot=tap2) or [My workspace](http://127.0.0.1:3000/?workspace=1) for editing. Export JSON for a backup. Browser storage can be cleared.

## Windows

[Windows x64 (ZIP)](https://github.com/yktsnd/Antibody-Insight/releases/download/v2026.12.24/AntibodyInsight-Windows-x64.zip) · [Releases / SHA-256](https://github.com/yktsnd/Antibody-Insight/releases/tag/v2026.12.24)

The public ZIP omits human and mouse codon profiles. Use the original local environment for codon metrics and CAI-based edits.

Extract the entire ZIP and run `AntibodyInsight.exe` inside the folder. This unsigned preview needs Microsoft Edge WebView2. No Python installation is required for the ZIP.

**Run from source**

With Python 3.12 and Microsoft Edge WebView2 installed, run from the repository root in PowerShell.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\start.ps1
```

Use `.ais` for a desktop project and `.aisnap` for a view. Web uses JSON and `.aiview`. Each view needs matching data from the same edition.

## Evidence and guides

The film opens on the linker–payload in [9YZZ](https://www.rcsb.org/structure/9YZZ). The separate C098/C099 walkthrough uses [7N3G](https://www.rcsb.org/structure/7N3G) and [7N3H](https://www.rcsb.org/structure/7N3H). A TAP-2 percentile describes position among 664 clinical-stage Fvs. It cannot establish efficacy or explain the effect of a substitution.

[Workbench guide](docs/workbench.md) · [Desktop guide](docs/desktop-guide.md) · [Reference data](examples/references/README.md) · [Verification](DEVELOPMENT.md) · [Third-party notices](THIRD_PARTY.md) · [License](LICENSE)
