# ![Antibody Insight](docs/assets/logo.svg)

**A local-first scientific workbench for antibody candidate comparison**

![Python 3.12](https://img.shields.io/badge/Python-3.12-blue?style=flat-square)
![Platform Windows](https://img.shields.io/badge/Platform-Windows-lightgrey?style=flat-square)
![License MIT](https://img.shields.io/badge/License-MIT-green?style=flat-square)

Antibody Insight is a desktop application for antibody research. Open a local `.ais` project file and navigate four linked panes — Antibodies, Plots, Sequences, Structures — to compare candidates side-by-side. All data stays on your machine; there is no cloud sync, no account, and no automatic ranking. The researcher sees the differences and makes the call.

> 📸 Demo coming soon — see [animated walkthrough](#demo) below

---

## Key Features

- **Four linked panes** — select a plot point and the sequence and 3D structure update instantly
- **TAP-2 clinical reference** — compare any metric against 664 clinical antibodies; see percentile zones
- **Temporary comparison point** — type a value on the distribution to see its percentile without saving it
- **Smart initial state** — project opens with all panes populated and a factual summary bar
- **Snapshot sharing** — export a `.aisnap` file (view state only, no scientific data) and send it to a colleague
- **Drag-and-drop import** — drop CSV, FASTA, or PDB/mmCIF onto the matching pane to start an import
- **Command palette** — Ctrl+K to search candidates, metrics, and components by name
- **IMGT/Kabat numbering** — sequence alignment with standard antibody numbering schemes

---

## Quick Start

```powershell
# 1. Create virtual environment and install dependencies
python -m venv .venv
.venv\Scripts\pip install -r requirements-dev.txt

# 2. Run from source
.\start.ps1

# 3. Run regression tests (384 tests)
.venv\Scripts\python.exe -B .\tests\run_suite.py

# 4. Web development mode
cd web && npm install && npm run dev

# 5. Build distributable .exe
.\build.ps1
```

---

## Architecture

```
Desktop (Python 3.12 + pywebview/WebView2)
├── antibody_insight/
│   ├── desktop.py        — pywebview bridge; all api() calls from JS land here
│   ├── project.py        — SQLite schema, candidates, measurements, bookmarks
│   ├── imports.py        — file parsers: FASTA, CSV, PDB, GenBank, Excel
│   ├── alignment.py      — pairwise alignment, IMGT/Kabat numbering
│   ├── structures.py     — PDB/mmCIF coordinate processing
│   ├── references.py     — reference distribution management (TAP-2 etc.)
│   ├── comparison.py     — candidate-vs-candidate value comparison
│   ├── feature_space.py  — PCA feature space
│   ├── sap.py            — static SAP calculation
│   └── ui/
│       ├── index.html    — single-page layout: 4 panes + Design + Library + Assistant
│       ├── workbench.js  — central state: view, setProject(), select(), save()
│       ├── workspace.js  — pane layout, theme, drop zones, command palette
│       ├── studio.js     — metric presets, column icons
│       ├── assistant.js  — Ollama MCP chat bridge
│       └── workspace.css — light/dark tokens, 4-layer color system
│
Web (TypeScript + Vite + React)
└── web/src/
    ├── domain/           — quantile, percentileRank, classifyTapValue, IndexedDB store
    └── components/       — React UI components including PlotsPane with TAP overlay
```

---

## Scientific Honesty Guarantees

These rules are enforced at every layer and must never be broken:

1. **Never fill missing data.** If a value is absent, show it as absent. Never invent values.
2. **Never mix provenance.** Experimental, computed, and reference values stay visually distinct. Temporary comparison points get no candidate color.
3. **Preserve units and conditions.** An import that drops units is rejected.
4. **Never auto-rank.** The product shows differences; the researcher judges.
5. **Keep data local.** No cloud sync, no external sends. Snapshots share view state, not scientific data.

---

## Contributing / Roadmap

The full design consensus — including eight prioritized features, stop conditions, and dissenting opinions from the 4-Opus design session — is preserved in [`docs/future/design-consensus.md`](docs/future/design-consensus.md).

Developer guide for AI agents and human contributors: [`CLAUDE.md`](CLAUDE.md).

---

*Built with Python + pywebview + Plotly.js + 3Dmol.js*
