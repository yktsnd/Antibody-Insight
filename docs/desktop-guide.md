# Desktop guide

[See the public CD20 comparison](cd20-tap2-walkthrough.md). This guide is for the Windows desktop app and its local `.ais` projects.

## One start screen

The Windows package runs the editable [Web workspace](features.md) locally in WebView2. Choose **Desktop projects · .ais** for the native file picker, Excel and SnapGene imports, the library and existing SQLite projects. Opening an .ais path directly starts that project.

**Menu → Explore selected structure** opens an independent preview of the current model at the selected author chain, residue and insertion code. It needs a mapped position. The preview uses the original PDB where available or the displayed coordinates for mmCIF. It carries no measurements, project notes or edit history. Use **Edit copy** for a separate Web project. Closing the preview leaves the desktop project intact.

**Menu → Explore** opens the gallery. Web projects stay in this Windows user’s WebView2 profile, separate from browser storage. Export JSON for a backup. Public PDB ID requests need a network connection.

## Keep the same target in view

- **Antibodies**: expand a candidate to choose its DNA or protein component. **Columns** controls which values appear. Select a heading to plot its series, or use the adjacent arrow to sort. Select one or more cells and choose **Plot selection** to plot that range; **All candidates** clears the range. Use the candidate's **i** button for reported format and attached details. Reported sites are not automatically mapped to coordinates.
- **Sequences**: select a position or search for exact letters with **Find motif**. **Whole record** and **Zoom** change the span. On circular DNA, search can cross the origin. **Map** and **Annotations** retain recorded intervals. **Antibody domains** uses the selected IMGT or Kabat numbering; unsupported positions stay unassigned.
- **Structures**: inspect registered coordinates and the source chain, residue number and insertion code. A missing or unmapped residue has no linked coordinate. Displaying another model does not change the representative assigned to candidate values. Use **Structure values** and **Use for candidate metrics** to make that assignment explicit.
- **Plots**: click a mark to inspect its linked component or candidate. An explicit component ID takes precedence. When a candidate-level value has no unique component match, choose the component rather than inferring it from row order.

Choose a record under **Compare**, then **Align sequences** for a pairwise alignment. Use **Stack** to view multiple comparable records. The Stack aligns each record to the active sequence; it is not a global multiple alignment. Original coordinates, insertions and gaps remain distinct. Where an alignment has more than one optimal correspondence, the app does not infer a residue-to-residue link. **Compare regions** uses selected annotations or ranges; it retains source positions along with the alignment in its Excel export.

Drag pane dividers or focus them and use the arrow keys. Maximize a pane for detail. **Menu → Layout & panes** manages visibility. **Menu → Bookmarks…** saves observations including the selection, plots and camera. **Menu → Project note** stores a separate project note; restoring an observation does not overwrite it.

## Bring in files and keep the source

Choose **Import → Choose file…**, review the target and select **Save reviewed records**. A table import commits in one transaction. The desktop retains original source bytes, name, fingerprint and import time.

| Input | What to check |
| --- | --- |
| [Sequence table](../examples/sequences.csv) or FASTA | Use distinct component labels within a candidate. Review all candidate IDs and component assignments. For short A/C/G/T/N-only records without a type hint, choose DNA or protein explicitly. |
| SnapGene `.dna` or GenBank | Keep strand, feature intervals and source coordinates. A DNA-to-protein link requires an explicit choice, exact translation and the same candidate. Uncertain annotations are not used to invent boundaries. |
| [Observations table](../examples/observations.csv) | Match the exact candidate key. Record sample, unit, kind, conditions and source. Leave missing values, counts and uncertainty blank. Readings and reported summaries have separate roles. |
| PDB/mmCIF | Select the intended component, choose **PDB / mmCIF for selected component**, then confirm the source chain. An ambiguous mapping can be viewed without a sequence link; an unobserved residue stays unmapped. |
| [Structure values](../examples/structure-values.csv) | Confirm exact file and chain in preview. For a residue-level track, **Properties → Import structure track** verifies chain, author number, insertion code and residue against that coordinate file. |

Use **Menu → Export FASTA** for the selected record, **Menu → Results CSV** for audit-friendly values, and the pane's image export for the current view. **Export comparison** saves the plotted data and source context, including exclusions. For successful import and display of public records, see the [Fab example and source limitations](../examples/public-maturation-pair.md).

## Read measurements and references

Try the [measurement series](../examples/measurement-series.csv) with the built-in example. On **Demo signal**, Example A's individual readings are 0, 2 and 4 AU, alongside one blank; the mean is 2 AU (n=3). Example B's reported mean is 5 AU (SEM 0.5, n unknown). Open **Records…** for the source rows.

- **Bar**: shows readings or summaries according to the display choice. Reported summaries do not stand in for individual readings.
- **Box**: uses individual readings and keeps explicit replicate sets separate. The line is the median, the box covers the linearly interpolated quartiles, and whiskers reach the minimum and maximum.
- **Dist / Profile**: use one value per candidate and series when identifiable. A change in sample ID alone does not split a series; kind, unit, conditions and source can. Several conflicting values or missing records do not become zero. **Project range** is the range of plotted values, not a percentile.
- **Two-axis comparison**: select X and Y to compare the candidates that have a usable value on each axis. The displayed Pearson r is descriptive, not a causal inference. The desktop does not report r for fewer than three plotted pairs or constant axes.

For a cohort comparison, select a compatible metric and reference. The [clinical-stage TAP-2 package](../examples/references/README.md) contains published results for 664 Fv domains in a pooled cohort; it is not an approved-only or clinical-risk rating. Values with different conditions can be shown explicitly without a reference rank or category. **Profile → All** labels any non-reference scaling as **Project range**. If the saved reference version goes missing, re-import the exact file; the app does not silently switch to a different version.

Use **Source…** for citation, method and checksum. **Source → Save reference file…** saves the exact local package. Reference packages stay separate from the project.

### Local extensions

**Library** keeps reusable records and their original provenance in a separate `.ail` file. **Design** tracks reviewed edits and before/after records; it does not predict a changed structure. The optional **Assistant** uses a configured local model. For confidential work, review the model and its Ollama cloud settings before connecting.

## Back up a project

Close the desktop app before copying `.ais`. Keep any reference `.aipref.json` and local Library `.ail` you need alongside the backup. On another device, open the project and register the same reference file. To restore a Library, use **Library → Open library**. Opening a different reference version or coordinate file is not equivalent to restoring the original.

## Verify a Windows build

Run these from the repository root in the Python 3.12 environment created in the [README](../README.md#windows):

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -B .\tests\run_suite.py
.\build.ps1
```

The Windows build also requires Node.js 24. Run `npm ci` in `web` before the first build. For a free public preview, use `.\build.ps1 -PublicPreview`. This omits the human and mouse codon profiles pending redistribution review. The combined codon metrics calculation and CAI-based edit proposals and replay require those profiles. Keep projects that depend on these features in their original environment. The default build retains the local profiles.

The build produces `dist/AntibodyInsight/AntibodyInsight.exe` and `dist/AntibodyInsight-Windows-x64.zip`. To test the actual package rather than source, use a separate replay output directory and pass the built executable:

```powershell
.\.venv\Scripts\python.exe -B .\tests\selection_replay.py .\dist\selection-replay.json --executable .\dist\AntibodyInsight\AntibodyInsight.exe
```

Keep at least 1 GiB free in the build and temporary locations, and 256 MiB free at both the replay output and temporary locations. See the [development record](../DEVELOPMENT.md) for what ran and what remains unverified. The Linux source replay is not a Windows package result.
