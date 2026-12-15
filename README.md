<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/antibody-insight-lockup-dark.png">
    <img width="450" src="docs/assets/antibody-insight-lockup-light.png" alt="Antibody Insight">
  </picture>
</h1>
<p align="center"><strong>Compare against TAP-2. Find the CDR. Inspect the residue.</strong></p>
<p align="center">See where an antibody sits in a reference cohort, then follow the same candidate and chain into sequence and structure.</p>

<p align="center">
  <a href="#verification"><img src="docs/assets/source-preview.svg" alt="Status: source preview"></a>
  <a href="https://github.com/yktsnd/Antibody-Insight/actions/workflows/web.yml"><img src="https://github.com/yktsnd/Antibody-Insight/actions/workflows/web.yml/badge.svg?branch=main" alt="Web UI checks on main"></a>
</p>
<p align="center">
  <a href="#real-example"><strong>See the CD20 comparison</strong></a>
  · <a href="#windows-desktop">Run on Windows</a>
  · <a href="#web-preview">Try the Web preview</a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/desktop-compare-dark.png">
  <img width="1380" src="docs/assets/desktop-compare.png" alt="Real Antibody Insight source UI: the TAP-2 reference distribution, Rituximab at P44, the sequence CDR3 band, and the selected residue H103 in X-ray Fab 2OSL">
</picture>

*Rituximab at P44 for total CDR length. Its selected CDR-H3 spans sequence positions 97–110 (teal). The orange residue is IMGT 111, author chain H residue 103, in PDB 2OSL.* [View full size](docs/assets/desktop-compare.png).

## Real example

| Candidate | Total CDR length · TAP-2 position | CDR-H3 residue inspected in the GIF |
| --- | --- | --- |
| Rituximab | 47 aa · P44 | [2OSL](https://www.rcsb.org/structure/2OSL) H104 · IMGT 112.1 |
| Obinutuzumab | 51 aa · P78 | [3PP3](https://www.rcsb.org/structure/3PP3) H103 · IMGT 112 |

<details>
<summary><strong>Watch: plot → heavy chain → CDR3 → residue</strong></summary>

<img loading="lazy" width="1380" src="docs/assets/desktop-compare.gif" alt="Recording of both real candidate markers, plotted at 47 and 51 amino acids, then CDR3 inspection on the selected heavy chain and the orange mapped residue in the experimental structure">

[Replay GIF](docs/assets/desktop-compare.gif) · [CDR and residue close-up](docs/assets/cdr-coordinate-detail.png)

</details>

The plot uses [**published TAP-2 computations**](https://doi.org/10.1038/s42003-023-05744-8) under the same IMGT CDR definition. The 3D pane uses **separately deposited X-ray Fab coordinates**. Both antibodies already belong to the plotted cohort. The percentiles describe cohort position; they do not establish clinical risk or a residue’s effect. [Data sources and reproduction steps](docs/cd20-tap2-walkthrough.md).

## Run locally

Clone the repository or choose **Code → Download ZIP** on GitHub. Extract the ZIP before running the commands.

### Windows desktop

Use the desktop for local `.ais` projects, recorded sources, notes and bookmarks. The CD20 walkthrough above was captured in the desktop source UI. With Python 3.12 and Microsoft Edge WebView2 installed, run these from the repository root in PowerShell:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\start.ps1
```

See the [desktop guide](docs/desktop-guide.md) for imports, references, exports and package builds. No binary release is published here.

### Web preview

Try a bundled example in your browser. From the repository root with Node.js 24:

```sh
cd web
npm ci
npm run dev -- --host 127.0.0.1 --strictPort
```

Open [127.0.0.1:3000](http://127.0.0.1:3000/). **Menu → Export JSON** saves a Web data copy. Opening JSON uses the dataset’s defaults. Reloading the same dataset can restore the last selection and plots in the same browser when storage and Web Crypto are available. The Web app does not open desktop `.ais` files.

## Verification

This is a source preview. [Local checks](docs/evidence/linux/selection-and-reference-source-20261215.json) passed 384 Python tests and 33 Web tests. The CD20 figures were captured with the desktop source on Linux, using public records. The current Windows package and native dialogs were not verified.

[Reference data and licenses](examples/references/README.md) · [Development record](DEVELOPMENT.md) · [Design rules](docs/design/DESIGN_SPEC.ja.md) · [Apache 2.0](LICENSE)
