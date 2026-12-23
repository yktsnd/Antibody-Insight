<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/antibody-insight-lockup-dark.png">
    <img width="450" src="docs/assets/antibody-insight-lockup-light.png" alt="Antibody Insight">
  </picture>
</h1>
<p align="center"><strong>Where does this residue sit in the antibody?</strong></p>
<p align="center">Explore a whole IgG, a Fab or a complex, then share the exact chain and residue with a colleague.</p>

<p align="center">
  <a href="#web-preview">Run the Web preview locally</a> ·
  <a href="docs/structure-examples.md">Browse 10 structures</a> ·
  <a href="#windows-desktop">Windows source preview</a> ·
  <a href="#real-example">CD20 comparison</a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/structures-dark.png">
  <img width="1280" src="docs/assets/structures.png" alt="Choose whole antibody, Fab fragment or antibody and target. Each preview opens the labeled PDB entry.">
</picture>

**Where do two candidates sit among 664 clinical-stage Fvs?** Choose **TAP-2** on the Web home screen. C098 and C099 both have a total CDR length of 46 aa. The markers share one x-coordinate. Select **Sequences** to see where the chains differ. This example has one comparable TAP-2 metric. The ten structure examples open independently.

**Check the evidence.** In the TAP-2 example, open **Antibodies** on a phone or look at the upper-left pane on desktop. Select a metric name for conditions and sources. Its chart button opens that exact measurement context in Plots. **Candidates** returns to the list, and **Values** returns to the comparison. The pane download saves the displayed pair as a TSV with units, sample labels, sources and missing values. Percentiles apply only to compatible metrics. They describe position within the cohort.

**Try it with a colleague.** Open **Antibody & target → 1N8Z**. Select **C** for HER2 or **B** for the heavy chain, move the slider and choose **Copy ID**. The copied text identifies the PDB entry, author chain and residue, including insertion codes. **Local link** reopens the selection on the same running server. On another computer, start the same preview and append the query beginning with `?` to its address.

[View the residue screen](docs/assets/structure-view.png) · [Therapeutic examples (CSV)](web/public/atlas/therapeutic-examples.csv) · [Coordinate sources](web/public/structures/atlas/SOURCES.md)

The examples contain protein coordinates only. Missing positions stay missing. A single crystal structure cannot establish motion, affinity or a clinical effect.

## Real example

**How does a plotted value connect to the structure?** In the Windows CD20 example, follow the selected candidate through three views.

```text
TAP-2 plot          →  Heavy-chain sequence  →  Experimental Fab
Rituximab · P44       CDR-H3 · IMGT 111       2OSL · H103
```

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/desktop-compare-dark.png">
  <img width="1380" src="docs/assets/desktop-compare.png" alt="Real Antibody Insight source UI: the TAP-2 reference distribution, Rituximab at P44, the sequence CDR3 band, and the selected residue H103 in X-ray Fab 2OSL">
</picture>

**Rituximab** sits at the 44th percentile for total CDR length. The teal band marks CDR-H3 (positions 97–110). The orange residue is IMGT 111, chain H residue 103 in PDB 2OSL. [View full size](docs/assets/desktop-compare.png).

The recording below moves one residue further on Rituximab, from H103 in the still to H104 in the GIF.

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

**Menu → Observation card…** previews the four docked panes and a caption with the selection, source and time. Review visible sequences, file names and values before saving a PNG. **Share view…** saves a separate `.aisnap` for a colleague with the same project data. **Restore view…** returns to the selection while keeping newer notes. Install the same reference version to restore a distribution. Older snapshots without a reference selection clear the local comparison. Temporary values stay local.

**Share a PCA view.** Hover over a point to see which component it opens. Choose **Share view…** after the plot appears. A colleague with a matching project and a desktop build that supports v3 snapshots can restore the selected features, measurement indicator and Ward group count. The app recomputes the plot locally. The snapshot omits feature values and scores. Single-position views without PCA or a structure overlay still use v2.

**Check the reference version.** Open **Values** and expand a matched metric to see its TAP-2 source. The comparison TSV includes the reference version, DOI and file SHA-256 for matched rows. Web bookmarks and the last local view remember the reference file. If it changes or disappears, the workspace keeps the measurements visible and pauses reference percentiles. Choose **Use installed version** to switch the current view. Older bookmarks keep their original selection if they recorded one. The first 12 characters of the file hash on the observation card let colleagues compare versions across the desktop and Web apps.

**Received a Web project?** In the editable Web home screen, choose **Open project…** and select the project JSON and its `.aiview` together. On a phone, the shared selection opens in Sequences. Choose **Structures** to see the same location. Reopen your copy under **Local projects**. Opening the JSON alone starts from its defaults. A mismatched pair leaves your projects untouched.

**Share a Web selection.** In the editable Web workspace, choose **Menu → Bookmarks & sharing… → Save Web view**. A colleague opens the identical Web project, then chooses **Open Web view…** in the same menu. The `.aiview` file records the selection, plot controls, fit limits and fingerprints. It omits sequences, coordinates, readings and notes. Even a changed note can prevent a match. Use the same TAP-2 file when applicable. If a bundled structure differs or is missing, the view will not open. To compare copies, check the first 12 characters of each PDB fingerprint on the observation cards. For older Web views or bookmarks without a required structure fingerprint, reopen the original project, check the coordinates and save a new view. Desktop `.aisnap` files open in the desktop app only.

**Return to the same measurements.** In the editable Web workspace, choose the measurement type when adding a reading. Enter the source and conditions when known. If two series have the same name, check the differing fields in the axis menu. **Bookmarks & sharing…** saves both axes and restores the series using the current readings. If a series disappears, the bookmark leaves your view unchanged. Older bookmarks without axis details restore only the sequence selection.

**Compare the same residue.** In the Web C098/C099 example, select either diamond at 46 aa. The two heavy chains differ at position 27. Turn on **Overlay** to inspect both structures. Local Web bookmarks and reopening keep the model pair, layout and fit limits. Web fit limits use author residue numbers. Clear them before reversing the pair to keep the overlay. A split-view card shows only the primary structure.

**Share an overlay.** Desktop **Share view…** uses v5 for a visible structure overlay, including side-by-side layouts. Open the snapshot in a matching project with a v5-capable build. It repeats the fit locally using the active chain’s sequence positions. The desktop excludes disordered Cα atoms. The Web viewer selects alternate conformers by occupancy. Compare the residue ranges and pair counts before comparing RMSD values.

**Follow a range.** On desktop, drag across the sequence and choose **Share view…**. Without a visible overlay, both computers need a matching project and v4 support for ranges, including ranges on PCA views. The last residue you touched stays in focus. Click one residue to clear the range before sharing a reply.

In the editable Web workspace, click the first residue and Shift-click the last, or extend the selection with Shift and the arrow keys. Check the mapped count in Structures. Save a bookmark to revisit the range in this browser or export an observation card for a colleague. Desktop view files and Web bookmarks are separate.

**Menu → New from structure…** starts a separate `.ais` from one of the ten [structure examples](docs/structure-examples.md). Choose a new filename, then use **Import** to add your own records. Sequence positions count residues with observed Cα coordinates. Check the author chain and residue number in Structures.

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

Open [127.0.0.1:3000](http://127.0.0.1:3000/). Open a structure or choose **Compare** for C098 / C099. Both paths use bundled data and leave the saved project alone. **Reset example** discards temporary changes. In the local build, choose [My workspace](http://127.0.0.1:3000/?workspace=1) to open your own data. **Menu → Export JSON** saves the full Web dataset, including notes, sequences and embedded structures. Only share that file with authorized recipients. **New project** and **Open JSON…** create separate local copies. Choose **My workspace** to return to the original workspace. Reloading the same dataset can restore the last selection and plots in the same browser when storage and Web Crypto are available. The Web app does not open desktop `.ais` files.

**Save an observation in the local Web workspace.** Choose **Menu → Observation card…** to preview a PNG. Review the visible names, sequence, values and sources before sharing.

**Start with a structure in the local Web build.** Choose a chain and residue, then **Open as new project**. Each click creates a separate browser copy with the observed coordinates. Add your files with **Import**. Reopen the copy under **Local projects** on the examples page in the same browser and site. Export JSON before clearing browser storage. The public demo stays read-only.

In **My workspace**, dropping a PDB file opens the same review as the import dialog. Check the chain and choose **Experimental** or **Predicted** only when the source is known. Both are user declarations. Older local PDB imports that were automatically tagged Experimental open as **Unknown** until their source is verified. Keep the original project when moving between app versions.

#### Follow a selection across panes

In the bundled C098 / C099 example, select **C099 → Heavy chain → I27**. The status bar brings together IMGT 28, the linked DNA triplet at 145–147 (ATC), and experimental structure 7N3H, chain H, residue 27. A dot marks each sequence difference. Select **Surface** and **Water-repelling (KD)** to see the numeric color scale.

To keep the current chain and position, **Shift+click** another candidate name or tap **vs**. If several chains match, choose one. The active candidate stays in place. On a phone, use the four buttons at the bottom to switch panes. Choose a metric in the table and tap a value marked **≈** to see its full stored precision.

Press **?** for help and shortcuts. **Ctrl+Alt+1–4** focuses a pane even when the browser reserves Ctrl+1–4. Use **Shift+←/→** to extend a sequence selection. Drag a candidate name or the plot’s candidate handle to Sequences or Structures. The three icons in each pane open a separate window, toggle full size, and export the pane.

Column presets use the metrics available in the current project. Hatched slots indicate missing bar values. In a scatter plot, check the labels outside the axes for missing measurements. A measured zero remains a value.

When a positive bar is at most 5% of the largest, **Log Y** may be suggested. You choose whether to switch. The logarithmic summary view uses points to show values without implying a zero baseline. Nonpositive values or lower error bounds disable the switch.

## Exploring the new controls

In **Plots**, choose a compatible reference distribution and enter a temporary value in the same units to see where it falls. Clear the field to remove the marker. This input does not add a measurement to your project.

On Windows, press **Ctrl+K** to find a candidate, component, metric or command. Combine a metric name with conditions or a source to narrow the results. If several components could match, choose one to continue.

**Share view** saves a local `.aisnap` file. Open the matching project before using **Restore view**. Keep the project separately. The snapshot carries selected view fields, not notes or project records. Changed datasets and legacy v1 snapshots are rejected.

[Design proposals](docs/future/README.md) · [Illustrated concept demo](docs/assets/demo.html) · [Desktop guide](docs/desktop-guide.md)

## Verification

The [Web UI workflow](https://github.com/yktsnd/Antibody-Insight/actions/workflows/web.yml?query=branch%3Amain) checks TypeScript, builds the Web preview, and runs the Web domain tests on Ubuntu with Node.js 24.

The [December 15, 2026 Linux run](docs/evidence/linux/selection-and-reference-source-20261215.json) passed 384 Python tests and 33 Web tests. The CD20 images show the desktop source running on Linux with public records. This source preview still needs verification of the Windows package and native dialogs.

[Reference data and licenses](examples/references/README.md) · [Development record](DEVELOPMENT.md) · [Design rules](docs/design/DESIGN_SPEC.ja.md) · [Apache 2.0](LICENSE)
