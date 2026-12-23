# Antibody Insight — Development Guide for AI Agents

## What this product is

A desktop+web scientific workbench for antibody research. Researchers open local `.ais` files (SQLite) and navigate 4 linked panes — Antibodies, Plots, Sequences, Structures — to compare candidates by their own judgment. No cloud, no accounts, no auto-ranking.

**Core value:** Plot point → candidate → CDR3 on sequence → that residue on 3D structure — all linked, all honest about missing data and provenance.

## Architecture at a glance

```
Desktop (Python 3.12 + pywebview/WebView2)
├── antibody_insight/
│   ├── desktop.py        — pywebview bridge, all api() calls from JS land here
│   ├── project.py         — SQLite schema, candidates, measurements, bookmarks
│   ├── imports.py         — file parsers (FASTA, CSV, PDB, GenBank, Excel)
│   ├── alignment.py       — pairwise sequence alignment, IMGT/Kabat numbering
│   ├── structures.py      — PDB/mmCIF coordinate processing
│   ├── references.py      — reference distribution management (TAP-2 etc.)
│   ├── comparison.py      — candidate-vs-candidate value comparison
│   ├── feature_space.py   — PCA feature space
│   ├── sap.py             — static SAP calculation
│   └── ui/
│       ├── index.html     — single-page layout: 4 panes + Design + Library + Assistant
│       ├── workbench.js   — central state: view object, setProject(), select(), save()
│       ├── workspace.js   — pane layout, theme, candidate colors, matrix selection
│       ├── studio.js      — metric presets, column icons
│       ├── assistant.js   — Ollama MCP chat bridge
│       ├── workspace.css  — light/dark tokens, 4-layer color system
│       └── vendor/        — Plotly, 3Dmol
│
Web (TypeScript + Vite)
├── web/src/
│   ├── domain/
│   │   ├── webviewData.ts      — quantile, percentileRank, classifyTapValue
│   │   ├── comparisonRows.ts   — comparison row generation, TSV export
│   │   ├── localProjectStore.ts — IndexedDB persistence
│   │   └── workspaceSelection.ts — browser selection state
│   └── components/             — React UI components
```

## Key patterns

### View state pipeline
Any UI change → update `view` object → `save()` → queues `api().save_view(session, snapshot)` → SQLite.
Bookmarks are JSON snapshots of `view`. Snapshots (.aisnap) extend this same mechanism.

### Selection flow
`select(id, restore, position, feature, compareWith, referenceSource)` drives all 4 panes:
drawTree() → drawSequence() → clearModel()/drawModel() → drawPlot() → api().inspect()

### Reference comparison flow
UI selects reference key → `api().compare_reference()` → `references.compare()` → histogram bins + candidate pairs + quantiles.
`classify_reference_value(sorted_values, value)` returns `{percentile, zone}`.

### Desktop bridge
`desktop.py` class `Desktop` is the pywebview bridge. All `api().*` calls from JavaScript execute methods here. File dialogs via `_choose(save, types, name)`. Exports via `_write_export()`.

## Running and testing

```powershell
# Setup
python -m venv .venv
.venv\Scripts\pip install -r requirements-dev.txt

# Run from source
.\start.ps1

# Tests (Python regression tests)
.venv\Scripts\python.exe -B .\tests\run_suite.py

# Web dev
cd web && npm install && npm run dev

# Build exe
.\build.ps1
```

## Invariant rules — NEVER break these

1. **Never fill missing data.** If a value is absent, show it as absent. Never invent values.
2. **Never mix provenance.** Experimental, computed, and reference values stay visually distinct. Temporary comparison points get no candidate color.
3. **Preserve units and conditions.** An import that drops units is rejected.
4. **Never auto-rank.** The product shows differences; the researcher judges.
5. **Keep data local.** No cloud sync, no external sends. Snapshots share view state, not data.
6. **Don't modify confirmed requirements** without owner approval. Propose changes only.

## Future roadmap (2026-12-22 design consensus)

Eight features, ordered by priority. Features 1, 2, 4, 5 and 7 have implementations. Feature 3 works in the local Web build and desktop source. Feature 6 is available on Windows WebView2 and in the local Web workspace. Feature 8 remains a placeholder.

### ① Temporary Comparison Point (Priority 1 — IMPLEMENTED)
Input field on reference distribution view. Type a number → see percentile on distribution.
Temporary values are never saved. Desktop uses the cached reference comparison. Gray dashed marker, not candidate color.
- Files: `workbench.js` (Plotly overlay), `index.html` (input field), `workspace.css`
- Verify: `classifyTapValue` in `webviewData.ts`, `classify_reference_value` in `references.py`

### ② Smart Initial State (Priority 2 — IMPLEMENTED)
Non-empty 4 panes on project open. Summary bar: "5 candidates · 3 have Agg 40°C · 2 structures"
- Files: `workbench.js` (`setProject` extension), `index.html` (summary bar), `workspace.css`
- Rule: factual counts only, no interpretation. Any user action overrides.

### ③ Structure Example → Project Starter (Priority 3 — IMPLEMENTED)
The local Web gallery's "Open as new project" preserves the observed chain and position. Each copy has an independent IndexedDB key, selection and bookmarks. Reopen via Local projects. Keep public demos read-only.
- Local Web JSON opens and new projects receive independent storage slots. Preserve the imported dataset ID for shared views. Resolve optional .aiview files before saving a copy, then prefer the recipient's newer selection. Never import a mismatched pair as plain JSON. See `domain/openProject.ts`.
- Web: `StructureAtlas.tsx`, `domain/localProjectStore.ts`, `App.tsx`, `scripts/replay-workspace.mjs`
- Desktop: Menu → New from structure… creates a separate .ais. See `atlas.py`, `desktop.py`, `workbench.js` and `tests/test_atlas.py`. The visible sequence uses residues with observed Cα coordinates. Preserve the original bundled extract.

### ④ Snapshot Sharing (Priority 4 — IMPLEMENTED)
Export/import `.aisnap` JSON files (view state only, no data).
- Files: `desktop.py` (`export_snapshot`, `import_snapshot`), `workbench.js`, `index.html`
- Ordinary views use `antibody-insight-snapshot/2`. Single-position PCA views require `antibody-insight-snapshot/3`. A range without an overlay uses `antibody-insight-snapshot/4` (including PCA). Visible overlays use `antibody-insight-snapshot/5` regardless of range or PCA. Verify model ownership, layout and sequence fit bounds, then recompute locally without sending coordinates. Validate both endpoints on the active component and keep the focused position inside the range. All versions verify the project fingerprint and allowlist view fields. Exclude notes, camera data, file names and summaries.
- Keep PCA feature and measurement selectors opaque. Resolve them locally and validate the calculation and optional Ward group count before restoring the view. See `tests/pca_selection_replay.py`.
- Share exact distribution and profile selectors as opaque digests. Resolve them against the recipient's installed catalogue before changing state. Never substitute another version. Legacy /2 files without reference selectors clear the local comparison.
- Editable Web workspaces exchange `.aiview` under Bookmarks & sharing. Use antibody-insight-web-view/2 for selected structures loaded from local asset paths. Pin their exact response bytes in display order for sharing, bookmarks and reload. Use /1 only when no displayed structure depends on a separate file (embedded coordinates already belong to the dataset). Verify and render from the same cached response via coordinateSource.ts. Never fetch arbitrary URLs from imported projects. Validate exact serialized project and applicable reference digests before applying any selection. Use component/measurement indexes only within that match. Rebuild structure bindings locally. Never load project data from a view. See `web/src/domain/sharedView.ts`.
- Web bookmarks use local digests of the active and comparison chains and of each axis context (metric, unit, kind, conditions, source). Row indexes are hints. Resolve both axes before changing the view. Missing contexts leave the workspace unchanged. Keep sequence-only bookmarks usable after the first import. See `web/src/domain/workspaceSelection.ts`.
- Web views and bookmarks pin the raw reference bytes with SHA-256, matching the desktop package key. If the reference is missing or differs, suppress its ranks across the table, plots and exports. An explicit replacement affects the current workspace only. See `web/scripts/replay-workspace.mjs`.
- Web overlay fit limits are fixed-chain author numbers. Desktop uses registered sequence positions. Do not carry a bounded fit to the opposite chain. Withhold untransformed comparison coordinates when the fit is unavailable. See `tests/pair_overlay_replay.py` and `web/scripts/replay-workspace.mjs`.
- Import verifies project identity. Reject mismatches and legacy /1 snapshots before applying state.

### ⑤ Drop Zones (Priority 5 — IMPLEMENTED)
Drag-and-drop files onto panes → triggers existing import flow.
- Files: `workspace.js` (event handlers), `workspace.css` (visual feedback)
- CSV → Antibodies/Plots, FASTA → Sequences, PDB/mmCIF → Structures
- Drop replaces file chooser only — preview/confirm step is NOT skipped.

### ⑥ Observation Card (Priority 6 — IMPLEMENTED)
On desktop, preview four docked panes with provenance before saving a local PNG. The local Web card combines a sequence window around the selection with the current plot and primary structure, identifying absent panels. Visible names, sequences and values are included. Use Share view for a data-free snapshot.
- Files: `desktop.py` (`capture_workspace`, `export_observation_card`), `workbench.js`, `tests/observation_replay.py`, `web/src/domain/observationCard.ts`, `web/scripts/replay-workspace.mjs`

### ⑦ Command Palette (Priority 7 — IMPLEMENTED)
Ctrl+K opens search dialog for candidates, metrics, components, commands.
- Files: `workspace.js` (keyboard listener), `index.html` (dialog), `workspace.css`

### ⑧ LLM Navigation (Priority 8 — STUB)
Natural language → workspace operations via MCP/Ollama.
- Files: `assistant.js` (documented integration plan, `mapLlmResponseToOperations` stub)
- Fallback: command palette (#7) when LLM is slow/unavailable.

## Stop conditions (when to reconsider a feature)

| Feature | Stop if... |
|---------|-----------|
| Temp comparison | Input field ignored after two UI placement attempts |
| Smart initial | 4-pane simultaneous display is cognitive overload for newcomers |
| Snapshots | Nobody shares them, or version mismatches break restoration |
| Drop zones | File type ambiguity causes more confusion than file chooser |
| LLM nav | Response > 5s, accuracy < 70%, or "buttons are faster" |

## For Codex / next developer

This branch (`worktree-antibody-insight-future`) contains the initial implementations and stubs described above. The design consensus document from the 4-Opus session is archived in `docs/future/`. All design decisions, including dissenting opinions and alternatives considered, are preserved there.

**Start here:**
1. Read this file and `GOAL.md`
2. Run the test suite to verify nothing is broken
3. Pick the next feature by priority
4. Each feature has a "stop condition" — check it before investing deeply

**The single most important fact:** First-use evaluation with researchers is still pending. Every feature above is a hypothesis. Build small, show early, reconsider if unused. The regression tests and scientific honesty guarantees are the real assets — protect them above all.
