<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/antibody-insight-lockup-dark.png">
    <img width="390" src="docs/assets/antibody-insight-lockup-light.png" alt="Antibody Insight">
  </picture>
</h1>
<p align="center"><b>English</b> · <a href="docs/ja/README.md">日本語</a> · <a href="docs/zh-CN/README.md">简体中文</a> · <a href="docs/zh-TW/README.md">繁體中文</a> · <a href="docs/pt-BR/README.md">Português (BR)</a> · <a href="docs/es/README.md">Español</a></p>

<p align="center"><strong>Explore antibodies. From sequence to structure.</strong></p>
<p align="center"><a href="https://yktsnd.github.io/Antibody-Insight/"><strong>▶ Try the Web demo</strong></a> · <a href="https://yktsnd.github.io/Antibody-Insight/?example=compare&amp;plot=tap2">TAP-2 comparison</a> · <a href="https://github.com/yktsnd/Antibody-Insight/releases/download/v2026.12.29.5/AntibodyInsight-Windows-x64.zip"><strong>Windows x64 ↓</strong></a></p>
<p align="center"><a href="docs/tap2-local.md">Calculate TAP-2 on this device</a></p>
<p align="center">
  <a href="https://github.com/yktsnd/Antibody-Insight/actions/workflows/web.yml"><img alt="Web UI CI" src="https://github.com/yktsnd/Antibody-Insight/actions/workflows/web.yml/badge.svg?branch=main"></a>
  <a href="#web"><img alt="Web • Node 24" src="https://img.shields.io/badge/Web-Node_24-007968"></a>
  <a href="#windows"><img alt="Windows • Python 3.12" src="https://img.shields.io/badge/Windows-Python_3.12-3261A8"></a>
  <a href="web/public/structures/atlas/SOURCES.md"><img alt="10 PDB examples" src="https://img.shields.io/badge/PDB-10_examples-7552AE"></a>
  <a href="examples/references/README.md"><img alt="TAP-2 • 664 Fvs" src="https://img.shields.io/badge/TAP--2-664_Fvs-AB492F"></a>
  <a href="LICENSE"><img alt="Apache 2.0" src="https://img.shields.io/badge/Code-Apache_2.0-253550"></a>
</p>

[![Explore antibodies. From sequence to structure.](docs/assets/tour.gif)](https://github.com/yktsnd/Antibody-Insight/releases/download/v2026.12.26/Antibody-Insight-Explore.mp4)

<p align="center"><a href="https://github.com/yktsnd/Antibody-Insight/releases/download/v2026.12.26/Antibody-Insight-Explore.mp4"><strong>▶ Watch the film · 30 s</strong></a> · <a href="docs/features.md">Feature guide</a> · <a href="docs/roadmap.md">Roadmap</a></p>

Pick a point on a plot. Find the corresponding residue in 3D. Select an atom to jump back to the sequence.

## Start here

| What do you want to do? | Where to go |
| --- | --- |
| [Compare sequences](https://yktsnd.github.io/Antibody-Insight/?example=compare&plot=tap2) | C098 / C099 → Sequences → Align → IMGT / Kabat |
| [Inspect contacts](https://yktsnd.github.io/Antibody-Insight/?pdb=1N8Z&chain=B) | 1N8Z → Structures → Antigen · HER2 |
| [Locate a modification](https://yktsnd.github.io/Antibody-Insight/?pdb=9YZZ&chain=H&feature=A1CZS) | 9YZZ → Modification → Linker–payload |
| [Find a medicine](https://yktsnd.github.io/Antibody-Insight/?market=1) | Format → ADC / BsAb / VHH |
| [Save a snapshot](https://yktsnd.github.io/Antibody-Insight/?pdb=1IGT&chain=B) | 1IGT → Save → Observation card |

**Your files**　[Windows](#windows) · SnapGene / Excel / mmCIF　 ·　[Web](#web) · FASTA / GenBank / CSV (local)

**[Feature guide](docs/features.md)** · [Surface / SAP / Overlay](docs/structure-examples.md) · [Windows](docs/desktop-guide.md)

<details>
<summary>Same CDR length. What changes?</summary>

C098 and C099 land on **46 amino acids** in the TAP-2 distribution. Click either diamond and follow the heavy chain to position **27**. C098 has **F** there. C099 has **I**. Turn on **Overlay** to inspect the two structures at that position.

![Web workspace with C099 I27 aligned to C098 F27, a TAP-2 distribution and a 3D overlay](docs/assets/comparison.png)

**Sequences** · Verified codons show their amino acid and residue number directly below the DNA. Choose a region in **Protein → Profile** to locate it on the hydropathy trace.

**Plots** · Select DNA to see local GC. Switch to %MinMax or Summary for CAI. [Methods, references and limits](docs/plot-methods.md).

TAP-2 compares 664 clinical-stage Fvs. All three workspaces calculate CDR length, PSH, PPC, PNC and SFvCSP locally for compatible VH/VL coordinates. Select partner A for 1IGT B. Input structures receive raw structural scores without model-based ranks. A percentile cannot establish efficacy.

</details>

## Web

[Privacy and usage counts](https://yktsnd.github.io/Antibody-Insight/privacy.html) · Optional, off by default. If you allow counting, Cloudflare receives fixed event and campaign codes. File names and research data stay out of these requests. Change your choice in **Usage counts**.

[US, EU & Japan products](https://yktsnd.github.io/Antibody-Insight/?market=1) · [15 US reference distributions](https://yktsnd.github.io/Antibody-Insight/?market=properties) · [PDB 1MLC](https://yktsnd.github.io/Antibody-Insight/?pdb=1MLC)

Open a public PDB ID or drop a single .pdb for a temporary preview. Choose **Edit copy** to keep a project in this browser. Back it up as JSON. For entries outside the ten examples, the browser requests the public ID from RCSB or PDBe.

<details>
<summary>Run locally · Node.js 24</summary>

From the repository root with Node.js 24 installed, run

```sh
cd web
npm ci
npm run dev -- --host 127.0.0.1 --strictPort
```

Open the [TAP-2 example](http://127.0.0.1:3000/?example=compare&plot=tap2) or [My workspace](http://127.0.0.1:3000/?workspace=1) for editing. Export JSON for a backup. Browser storage can be cleared.

</details>

## Windows

Windows now opens the same four panes as local Web. Use **Import** for single-sheet Excel templates and SnapGene DNA records. Choose **Desktop projects · .ais** for native projects. In a desktop project, use **Menu → Explore selected structure** to inspect a mapped residue in the new workspace.

[Windows x64 (ZIP)](https://github.com/yktsnd/Antibody-Insight/releases/download/v2026.12.29.5/AntibodyInsight-Windows-x64.zip) · [Releases / SHA-256](https://github.com/yktsnd/Antibody-Insight/releases/tag/v2026.12.29.5)

Extract the entire ZIP and run `AntibodyInsight.exe` inside the folder. This unsigned preview needs Microsoft Edge WebView2. No Python installation is required for the ZIP.

The shared Plots workspace includes species-level CAI and %MinMax. The separate legacy Python codon reference files for historical edits are excluded.

<details>
<summary>Run locally · Python 3.12</summary>

With Python 3.12 and Microsoft Edge WebView2 installed, run from the repository root in PowerShell.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\start.ps1
```

</details>

Use `.ais` for a desktop project and `.aisnap` for a view. Web uses JSON and `.aiview`. Each view needs matching data from the same edition.

## Next up

Which measurements went into this bar? We’ll start by making the assay conditions, replicate counts and reasons for missing bars easier to see. Next we’ll focus on keeping your place across windows and when reopening a project. [→ Roadmap](docs/roadmap.md)

**[Free · In development](https://github.com/yktsnd/Antibody-Insight/releases/tag/v2026.12.29.5)**

What would make your work easier? [Open an issue](https://github.com/yktsnd/Antibody-Insight/issues/new) or [email me](mailto:yukiti.snd@gmail.com) with ideas, bugs or anything that slowed you down. [Pull requests](https://github.com/yktsnd/Antibody-Insight/pulls) are very welcome, including small fixes and translations. Please leave out confidential research data.

## Evidence and guides

Film sources · [1IGT](https://www.rcsb.org/structure/1IGT) · [7N3G](https://www.rcsb.org/structure/7N3G) · [7N3H](https://www.rcsb.org/structure/7N3H) · [1N8Z](https://www.rcsb.org/structure/1N8Z) · [9YZZ](https://www.rcsb.org/structure/9YZZ)

[Workbench guide](docs/workbench.md) · [Desktop guide](docs/desktop-guide.md) · [Reference data](examples/references/README.md) · [Contributing](.github/CONTRIBUTING.md) · [Third-party notices](THIRD_PARTY.md) · [License](LICENSE)
