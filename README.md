# Antibody Insight

Inspect candidate sequences, local coordinates and quantitative observations together in a Windows desktop workspace.

## Start

Extract `AntibodyInsight-Windows-x64.zip` to a folder and open `AntibodyInsight/AntibodyInsight.exe`. Local builds also place the executable in `dist/AntibodyInsight/`. The Windows build uses the installed Microsoft Edge WebView2 runtime. Keep all files in the folder together.

To run from source with Python 3.12 on Windows, open PowerShell in this directory.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\start.ps1
```

## Inspect a project

1. Choose **Open example** and choose an unused filename. The short sequences, coordinates and observations are synthetic. **New** creates an empty project. **Open** resumes a saved `.ais` file.
2. Expand a candidate in **Antibodies** and select a component. The sequence, structure and plot highlight follow that selection. Click a point in **Plots** to inspect its component or candidate. For a candidate-level point, the workspace keeps the matching component when possible. If the target is ambiguous, choose the component in **Antibodies**. Hover over a reading to see the sample.
3. Use a candidate's **i** button to record its reported molecule format and ADC payload, linker, conjugation sites, DAR distribution, source and conditions. These descriptions are stored with that candidate in the local project. Site text is not automatically mapped to sequence or coordinates; DAR stays a distribution, not a single structure.
4. Select a sequence position or click an atom in a mapped structure. The structure header gives the source chain, residue number and insertion code. Choose a component of the same alphabet under **Compare** to view the original record positions side by side. Choose **Align sequences** for a global pairwise alignment. Identity counts identical letters among columns that contain two letters. Gap columns are counted separately. The display reports its scoring parameters. At a uniquely aligned residue, **Inspect aligned reference** opens the reference at its own position. Gaps and tied optimal alignments have no cross-record navigation.
5. Choose **Export FASTA** to write the selected component. Its stable ID, candidate key, component label and alphabet accompany its registered sequence. **Project note** stores one free-text note in the project.

## Arrange the workspace

Drag the dividers between panes to make room for a comparison. The dividers also respond to arrow keys when focused. Use a pane’s maximize button to work in one pane, then use its restore button to return. **View** shows or hides panes and resets the layout. The theme button switches between light and dark. Project files remember the pane sizes, visibility, theme and metric columns.

In **Antibodies**, select a candidate name to inspect that candidate or use its disclosure arrow to expand its components. **Columns** chooses the measurement and calculated series to show. Click a column heading to open its series in **Plots**, or use the arrow alongside it to sort. The column tooltip shows the unit, source and conditions. A dash marks unavailable values. Zero remains a number. If several records or replicate sets produce multiple candidate values, inspect **Source records** in **Plots** for details. Choose **Bars** when the current plot has one value per included candidate.

In **Sequences**, **Find motif** searches the active record for exact letters. Press Enter to move between matches and use the up arrow to go back. On circular DNA, matches can cross the origin. Open **Map** to select a base or jump to an annotated interval. **Antibody domains** shows selectable CDR and framework bands derived from the current numbering scheme.

Choose **Whole record** for an overview of a long sequence. Each bar occupies its recorded interval. Choose a bar to inspect its position, or set **Position** directly. Drag **Zoom** to follow the selected coordinate from the full record down to a single letter. In a translated region, the coding track gives all three source bases, including bases in different exons. The project remembers the zoom for each component.

## Import local research data

Use **Import → Choose file**, review the assignments and choose **Save reviewed records**. Each table import commits as one transaction. Source bytes, filename, fingerprint and import time stay in the project.

- **Sequences**. Use [the sequence template](examples/sequences.csv) as CSV, TSV or a single-sheet Excel workbook. Candidate keys group components within one project. Assign distinct component labels within a candidate. For FASTA, check the candidate and component fields in preview. Auto cannot resolve short sequences containing only A/C/G/T/N without a type hint. Choose DNA or protein explicitly for that file, or import mixed types separately.
- **Annotated DNA or protein**. Open SnapGene `.dna` or DNA/protein GenBank records. Imported feature intervals remain on their source sequence coordinates; protein features can be selected directly against a mapped structure. Inspect **Annotations** for strand, intervals and available CDS translations. A deposited segment can have a verified translation without a terminal stop. An explicit `mat_peptide` with a unique parent CDS and codon-aligned boundaries enables mature-chain navigation. A known start with an open end is shown as a fragment. Complete mature FASTA export requires two exact boundaries. A signal peptide alone does not establish the mature sequence.
- **CDS coordinates**. In the example, select **Example A → Example plasmid** and choose DNA base 8. The coding strand reads GCT across source bases 9, 8 and 4. **Inspect Peptide** opens the matching registered protein at Ala 2 and highlights structure residue A 10A. **Go to source codon** returns to base 9. The terminal stop has no protein residue. A link requires an explicit choice, exact translation identity and the same candidate.
- **Mature chain**. Select **Example A → Annotated precursor**, then base 10. The display identifies precursor residue 4 and mature residue 2. **Inspect Peptide · mature 2** opens the registered mature chain. **Export mature FASTA** writes the annotated mature sequence with its source fingerprint and precursor interval.
- **Observations**. Use [the observations template](examples/observations.csv). Match the exact project candidate key and supply the actual sample key for individual measured records. Keep different units, sources and conditions explicit. Blank numeric cells remain missing. Accepted kinds are `Measured`, `Computed`, `Reference measured` and `Reference computed`. A supplied event time includes its UTC offset. Choose `Reported` when a source gives a value but does not specify its statistic; leave `n` and error blank unless the source provides them.
- **Repeated measurements**. Open the example and import [the measurement series](examples/measurement-series.csv). Choose **Demo signal** in **Plots**. Example A has three numeric readings and one blank. Its mean and sample SD are both 2 AU. Example B supplies only a mean and SEM. Switch between **Summary ± SD**, **Summary ± SEM** and **Individual readings**. **Records** shows source readings and reported summary values. Calculations require an explicit replicate set and matching candidate, metric, kind, unit, conditions and source. An empty count or error stays unknown. To enter a record directly or paste a table including its headings, choose **Import → Enter or paste measurements** and review it before saving.
- **Published signal peptide example**. Import [the SP sequences](examples/public-sp-variants.csv), then [the reported values](examples/public-sp-production.tsv), into the same empty project. The project separates the Pertuzumab and Trastuzumab normalization baselines. Select a point to open its SP sequence, or compare P18R/P18S with Vκ1 at residue 18. [Source, sequence reconstruction and limitations](examples/public-sp-variants.md).
- **Published CDR maturation example**. Import the deposited C098/C099 Fab sequences from [the paired-chain table](examples/public-maturation-pair.csv). Add the matching experimental PDB structures 7N3G and 7N3H as described in [the workflow and source notes](examples/public-maturation-pair.md). Compare C099 Heavy chain with C098 Heavy chain, select the CDR1 difference and inspect the C098 reference structure.
- **Coordinates**. Select the intended component, choose **PDB / mmCIF** and confirm the source chain. A matching deposited mmCIF polymer can include unobserved positions. The viewer maps each supported observed position to its author chain, number and insertion code. Selecting a missing position displays its status. Coordinates with a different sequence or ambiguous chain correspondence can be viewed without a sequence link. Support is limited to single models representable in the local PDB display format. The original file is retained.

Keep the project on a local drive. Close the application before copying its `.ais` file for backup. Install dependencies before working offline. Project data and the viewer assets are local.

## Use the local research assistant

Open **Assistant**, enter a loopback Ollama address, find a local model and connect. The assistant can read the open Project through its MCP tools, select an existing candidate or sequence position, align two same-type Project components in **Sequences**, select a structure registered to that component, select an exact IMGT numbered region such as heavy-chain CDR-H3 in the sequence and mapped structure, choose two recorded series for a descriptive scatter plot, show a registered amino-acid van der Waals surface colored by Kyte–Doolittle residue hydropathy, display an existing calculated feature series with a candidate missing a value selected, and overlay a compatible local reference distribution in **Plots**. Numbering is an annotation, not a mutation-effect prediction. A scatter plot is descriptive and does not establish causation; missing values do not rank candidates, and hydropathy is distinct from SAP and solvent-accessible area. The assistant cannot add, edit, delete or export research records. Chat history stays in memory and is cleared when the Project changes.

To map a nonstandard Excel workbook, choose **Import → AI map a nonstandard workbook…**. Select one worksheet and review the proposed import type, heading row and field mapping. Up to 12 non-empty rows from the worksheet's first 20 rows are sent to the connected local model; all rows are mapped and validated on this device. The mapper currently expects one sequence or measurement record per row; wide or transposed layouts are not supported. Inspect the complete record preview and choose **Save reviewed records** to write the original workbook and records to the Project. An absent molecule type or measurement kind must be supplied explicitly. Formula cells, invalid values and unsupported mappings stop the import. Repeat the process for each worksheet you want to import.

The application only accepts a plain HTTP loopback address and filters cloud-tagged models. Ollama can separately route requests to its cloud service; for strict offline use, disable Ollama Cloud before connecting. Review your local Ollama configuration and model before sending confidential project data or worksheet samples.

## Reuse components in a local Library

Choose **Library → New library** to create an independent `.ail` file, or open an existing one. Register sequence records from FASTA, GenBank, SnapGene `.dna`, CSV/TSV, or an Excel sequence table. Choose the alphabet for FASTA records and review each record before saving. You can also register the selected Project component; this carries its exact source file, sequence annotations, and topology into the Library. Add a category, origin or host, and notes as supplied. The Library keeps source bytes and a SHA-256 fingerprint on this device.

Search by name, category, source, notes, or sequence. Selecting an annotated DNA part shows its feature names, source coordinates, strand, and qualifiers alongside the original sequence and source fingerprint. **Compare in Sequences** opens a same-alphabet Library part in the existing sequence comparison without copying it into the Project. Ambiguous optimal alignments remain visible and do not enable residue transfer. To reuse a part, choose a Project candidate and component name, then select **Use in Project**. The Project retains Library provenance. **Export FASTA** writes the selected sequence with its Library identifier and source hash.

After closing the app, copy the `.ail` file along with your `.ais` backup if you want to keep comparing against the Library. Open the restored `.ail` from **Library → Open library**. Parts already added to a Project retain their source and annotations inside that Project.

## Inspect and edit a sequence in Design

Choose **Design → New design**, select a Project or Library sequence as the base, and open it. Select the target Project candidate, give the sequence a component name, and record why it is being changed. **Replace range**, **Insert before position**, and **Delete range** use one-based coordinates. The before/after view and change ledger show each edit; use **Undo last** or **Reset changes** to revise the draft. A same-alphabet Library part can replace a selected range or be inserted at a position; the ledger retains its Library identifier and source hash.

For annotated DNA, the workspace recomputes CDS translations and supported mature regions. It reports frame changes, incomplete codons, missing terminal stops, internal stops, annotation-boundary edits, and exact matches against proteins in the explicitly selected candidate. Matches are literal sequence identity checks; no DNA-to-protein pairing is inferred. Exact duplicate Project sequences are disclosed before saving. The structure view, when available, shows the selected base structure only; the app does not create a mutant structure.

Choose **Export FASTA** to write a reviewed design with its base source and edit count. **Export GenBank** writes annotated DNA with exact feature locations and operators, qualifiers, topology, and verified translations; the record includes the source SHA-256, edit count, and design intent. Export stops rather than inventing uncertain coordinates or topology. GenBank cannot encode SnapGene `both` or `unspecified` direction in its location syntax, so Antibody Insight preserves that state in a qualifier and explanatory note. **Add to Project** requires a target candidate and design intent, then saves the base source, ordered edits, validation results, and Library provenance with the new component. The Project opens the designed sequence alongside its base for comparison. Library and Project files remain local.

## Read repeated measurements in Plots

With **Demo signal**, **Individual readings** and **Box** show only Example A's 0, 2 and 4 AU. Box plots keep replicate sets separate. Each box spans the linearly interpolated first and third quartiles; the center line is the median, and the whiskers extend from the minimum to the maximum. A single reading or readings without a set appear as points. A reported mean is not a reading. In summary view, A is 2 AU (calculated, n=3) and B is 5 AU (reported, SEM 0.5, n unknown). A rank for a mean does not apply to the individual readings.

**Dist** without a reference and **Profile** use one value per candidate and series: a supplied result, a calculated replicate mean, or one ungrouped reading. Missing and ambiguous candidates do not contribute a zero. A different sample ID alone does not split a series. A different unit, kind, condition or source does. Separate replicate sets are never pooled into a single value. A project range runs from the plotted minimum to maximum, not from the 1st to 100th percentile. A series with no spread appears in the middle.

## Compare two metrics

In the example, import the measurement series above. In **Plots**, choose **Demo signal** for the vertical axis and **Example recovery** for the horizontal axis. Each point represents one candidate. Both axes use the displayed unit, origin, conditions and source. A candidate contributes when each axis has one numeric mean or one ungrouped numeric record. **Source records** shows which candidates have missing or ambiguous values. The displayed Pearson correlation uses the included pairs and is undefined for constant axes or fewer than two pairs.

Click a point to inspect its candidate. **Save plot PNG** writes a 1,920 × 1,200 image with axis context and the selection. **Export comparison** saves an Excel workbook with the correlation, candidate values, exclusions and imported source records, including sample IDs, event times, filenames and SHA-256 fingerprints.

## Compare a reference distribution

In **Plots**, select a compatible metric and choose a reference distribution. The built-in TAP 2 package contains five published values for 664 clinical-stage Fv domains that reached at least Phase II. It is a pooled clinical-stage cohort, not an approved-only set; the published PSH, PPC, PNC and SFvCSP values use the paper's ABodyBuilder2 workflow and are not recalculated by this app. Metric, unit, value type and region must match. Switching to an incompatible series pauses the reference and shows local values. Returning to the original series restores the reference. Candidates with different method conditions are excluded from the reference comparison until you explicitly enable **Include candidates with different conditions**. This shows their values without a percentile or category. In **Profile → All**, unmatched metrics use the project range, not the reference cohort.

The local Research Assistant can select the same distribution when its metric, unit, value type and region match the current plot series. It uses the existing Plots comparison and leaves candidates with different conditions excluded by default.

Use **Source** to inspect the population, conditions, citation, checksum and license. **Export** saves the full reference member table, every candidate value and each inclusion or exclusion reason to Excel. **Save plot PNG** includes the cohort, method, source citation, license and candidate labels when the plot remains legible; the workbook always contains the complete candidate mapping. Use **Import reference** for a local `.aipref.json` file. Reference versions stay in `%LOCALAPPDATA%\AntibodyInsight\References`, separate from `.ais` projects; projects remember the selected version by SHA-256. The app does not fetch or update references over the network. See [reference package and data notes](examples/references/README.md).

To back up the comparison, open **Source → Save reference file…** and keep the saved `.aipref.json` alongside your `.ais` backup. On another device, open the Project and use **Import reference** to register that exact file. The saved comparison becomes available again when its reference version is present.

## Compare variable domains

Open a registered protein and choose **Antibody domains**. The app numbers antibody variable domains locally using Immunum. Switch between **IMGT** and **Kabat** while tracking the same original residue. Choose a CDR or framework and use **Go to region**, or select its numbered band, to highlight the exact supported sequence span in the linked structure. Unavailable or discontinuous assignments are not approximated; residues without observed coordinates remain unmapped.

Add a domain to the comparison, then select another registered protein and add its domain. The matrix aligns domains of the same chain type within one numbering scheme. Select any residue to open its candidate at that position. Dashes indicate no residue at that label. The frequency row reports occupancy among the selected domains and shows observed residue counts when you hover. Domains lacking terminal numbering or key anchors can be inspected, and the comparison includes domains with supported coverage and anchors.

## Compare declared regions

Choose **Compare regions** in **Sequences**. For each candidate, select a registered component and add an exact source annotation or an inclusive range. The first region anchors the comparison. A joined reverse-strand annotation is shown in its recorded direction. Selecting a letter opens its original sequence position. For coding DNA, use the coding track to follow the corresponding translated residue.

The identity matrix reports matching known letters over paired known letters at reference positions. Unanchored insertions have their own columns and are excluded from cross-region identity. Tied alignments show their provisional letters with an ambiguous status and no cross-region identity. **Export comparison** saves the alignment letters, gaps, source positions and hashes, plus the identity counts, to an Excel workbook.

## Compare structures

Select a coordinate file and pick a second mapped chain under **Overlay structure**. **Side by side** keeps both cameras synchronized. Enter two positions in **Fit range** to fit a region of the displayed sequence, or leave both blank to fit all paired positions. The fit uses shared observed Cα atoms with positive occupancy and a single location. The display reports the RMSD in ångströms, the number of contributing pairs, and the selected author residue on each chain. **Focus residue** centers the selected residue. **Save structure PNG** writes the current view with the file, selection and fit context.

To attach externally calculated values, select their coordinate file, import a sheet matching the [structure values template](examples/structure-values.csv), and confirm the coordinate file and chain in preview. **Structure values** shows the selected model’s values. Choose **Use for candidate metrics** to make those values available in **Antibodies** and **Plots**. Choosing or comparing other display models leaves that assignment in place.

To import an external residue-level result, select the target structure and choose **Import structure track** in **Properties**. The CSV or TSV headings are `chain`, `residue_number`, `insertion_code`, `symbol`, `metric`, `value`, `unit`, `conditions`, and `source`. Use `.` for a blank chain ID or insertion code; leave `value` blank when the source has no value. Preview shows the exact coordinate file hash and the mapped sequence position. A chain, author residue, insertion code, or residue mismatch is rejected. The saved track is available only while its registered structure is selected; another structure with the same sequence does not inherit it.

Use **Bookmarks** to name and restore an observation, including the selected residue, comparison, plots and camera. Restoring a bookmark keeps the current project note and representative structure.

## Inspect sequence properties

Open **Properties** in **Sequences**. Choose **Whole record** or **Visible range** and use the sequence zoom to set that range. The panel shows nucleotide composition, GC and average single-strand mass, or protein composition, average mass, pI, charge at pH 7, reduced ε₂₈₀ and mean hydropathy. **Composition and method** gives the model and handling of unknown letters.

For registered annotated DNA, choose an available complete CDS and a **Human** or **Mouse** reference, then select **Calculate codon metrics**. The app verifies the recorded strand, joined coordinates, frame, source bases and translation before calculating whole-CDS codon usage, CAI, tAI and GC. Results retain the sequence and source hashes, CDS location, host, reference checksums, methods and software version; exact repeated requests reuse the saved result. CAI uses genome-wide RefSeq synonymous codon counts from [FDA HIVE CoCoPUTs](https://dnahive.fda.gov/dna.cgi?cmd=cuts_main). tAI uses genomic tRNA gene-copy counts from [GtRNAdb](https://gtrnadb.ucsc.edu/) with the optimized eukaryotic wobble weights of [dos Reis et al.](https://doi.org/10.1093/nar/gkh834). These are reference-relative sequence indices; they do not measure expression, cellular tRNA abundance or a CHO-specific translation rate. Values can be plotted by candidate and linked back to their exact CDS. See [reference provenance and distribution notes](THIRD_PARTY.md).

Click a base or residue in the property track to move to its registered position. The 21-base GC window wraps on circular records. For a mapped protein, choose **Surface** and **Hydropathy** in **Structures** to view the van der Waals surface colored by the Kyte–Doolittle value of each mapped residue. Gray marks unassigned atoms. The selected residue stays highlighted. Hydropathy, solvent accessibility, and spatial aggregation propensity are distinct quantities.

## Build and verify

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m pytest -q
.\build.ps1
```

The implementation covers the workflows described above. See [development and acceptance records](DEVELOPMENT.md) for the verification scope.
