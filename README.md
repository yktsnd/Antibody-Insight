<div align="center">

![Antibody Insight](docs/assets/logo.svg)

**A local-first scientific workbench for antibody research.**  
Plot point → candidate → CDR3 on sequence → that residue on 3D structure — all linked, all honest about missing data.

![Demo](docs/assets/demo.svg)

![Python 3.12](https://img.shields.io/badge/Python-3.12-4f46e5?style=flat-square)
![Windows](https://img.shields.io/badge/Platform-Windows-0d9488?style=flat-square)
![Local only](https://img.shields.io/badge/Data-Local%20only-0d9488?style=flat-square)
![MIT](https://img.shields.io/badge/License-MIT-6b7280?style=flat-square)

</div>

---

## What it does

- **Four linked panes** — Antibodies, Plots, Sequences, Structures — navigate once, everything follows
- **Compare against clinical benchmarks** — reference distributions (TAP-2 664-Fv cohort) overlaid on any metric
- **Open local files** — `.ais` projects (SQLite), FASTA, PDB/mmCIF, CSV, GenBank, Excel; nothing leaves the machine
- **You rank, not the software** — differences are shown; conclusions are yours

## Getting started

```powershell
# 1. Create virtual environment and install
python -m venv .venv
.venv\Scripts\pip install -r requirements-dev.txt

# 2. Run from source
.\start.ps1

# 3. Run tests (384 regression tests)
.venv\Scripts\python.exe -B .\tests\run_suite.py
```

## Key features

| Feature | Description |
|---------|-------------|
| **Temporary comparison point** | Type any value on a reference distribution — see its percentile instantly. Gray dashed marker, never saved. |
| **Smart initial state** | Opens with all 4 panes populated and a factual summary bar ("5 candidates · 3 have Agg 40°C · 2 structures"). |
| **Snapshot sharing** | Export/import `.aisnap` files — view state only, never data. Recipients need the same project to restore. |
| **Drop zones** | Drag CSV, FASTA, or PDB files directly onto the matching pane. Preview/confirm step is preserved. |
| **Command palette** | `Ctrl+K` — search over candidates, metrics, and components without touching the mouse. |

## Scientific guarantees

These are enforced invariants, not guidelines:

1. **Never fill missing data.** Absent values are shown as absent — never interpolated or estimated.
2. **Never mix provenance.** Experimental, computed, and reference values stay visually distinct.
3. **Preserve units and conditions.** An import that drops units is rejected.
4. **Never auto-rank.** The product shows differences; the researcher judges.
5. **Keep data local.** No cloud sync, no external sends. Snapshots share view state, not data.

## Architecture

The desktop app is a Python 3.12 pywebview shell wrapping a single-page HTML/JS/CSS UI. All `api().*` calls from JavaScript execute synchronously in the `Desktop` Python class and persist to a SQLite `.ais` file. The four panes — Antibodies, Plots, Sequences, Structures — share a central `view` state object in `workbench.js`; any selection triggers a cascade: tree → sequence → model → plot. A parallel TypeScript + Vite web build targets browser-only deployment with the same domain logic in `web/src/domain/`.

## Development

See [CLAUDE.md](CLAUDE.md) for the full AI-agent development guide: architecture, key patterns, the 8-feature roadmap with file references and stop conditions, and the invariant rules that must never be broken.

Design rationale and alternatives considered are archived in [docs/future/](docs/future/).
