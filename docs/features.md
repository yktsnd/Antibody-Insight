# Feature guide

[Home](../README.md) · [日本語](ja/features.md) · [Web examples](structure-examples.md) · [Windows guide](desktop-guide.md) · [Roadmap](roadmap.md)

**Web** and **Local Web** controls are also built into Windows. Examples open as read-only originals. Use Edit copy to work in this browser. For **Windows** rows, choose **Desktop projects · .ais**. To bring a mapped site back, use **Menu → Explore selected structure**. Each row shows one route. On a phone, switch panes with the bottom tabs. Controls depend on the selected data.

## Trace a comparison

- **Import…** in an example makes a private copy. In the workspace, **Import → CSV / XLSX** or **FASTA → Review rows** shows the supplied records. Check the candidate, specify the source and version, and leave uncertain rows on hold. **Download review CSV** exports the review. **Save receipt** retains it without creating measurements. **Import accepted records** adds the confirmed records. A ledger can contain a candidate column and administrative columns without any measurement.
- **Plots → Measurements** keeps different contexts separate. To plot existing observations along a numeric axis, include **axis_name**, **axis_value**, and **axis_unit** on the same row as **candidate**, **metric**, **value**, **unit**, and **kind**. Keep the fixed conditions in **conditions**. Choose **Measurement X axis** explicitly. Open the source rows to see inclusion and exclusion reasons. Summary values do not become individual points. The plot does not fit a curve.
- In **Sequences**, check the full supplied strings separately from numbered regions. In **Structures**, open **Fit rows** to inspect paired and excluded positions. A gap alone does not explain why a position lacks coordinates.
- **Menu → Review decisions** records the selected comparison, position, status and reason. **Save project + view** downloads a single JSON. Open it with **Open project…**. To compare earlier decisions with a revised project, open the revised copy and choose **Check decisions from an earlier project**. Review change flags before reusing a decision. Keep the original snapshot for the old data. A source change can flag a decision even if the displayed value is unchanged.

Project files can include source records, held rows, sequences and decisions. Review them before sharing.

## Explore an example

Open **Antibodies** to filter candidates, choose **Columns**, inspect **Values** or export the table. Expand a candidate to select a chain. For multiple structures, use **Show**, **Hide** or **Solo** to control visibility. In **Structures**, **All chains** controls what you see. The selected chain pair determines the fit.

**Plots → Chain properties** compares the selected protein sequences. Coordinate files can omit unresolved residues. The calculated values describe the observed chains in those files and stay separate from imported measurements. DNA, measured values and format filters appear when the example supplies the relevant data.

| Task | Edition | Route |
|---|---|---|
| Whole antibody, Fab or complex | Web | [Examples](https://yktsnd.github.io/Antibody-Insight/) → 1IGT / 1HIL / 1N8Z |
| Public structure or local preview | Web | PDB ID / drag .pdb or .cif |
| Product, target or molecular format | Web | [US / EU / JP](https://yktsnd.github.io/Antibody-Insight/?market=1) → Format → ADC / BsAb / VHH → Apply |
| Add structures or chains | Web | + Compare → PDB ID / name → Add all chains |
| Select the reference or hide an overlay | Web | Antibodies → Solo / 👁 |

## Follow a residue

| Task | Edition | Route |
|---|---|---|
| Align two chains | Web | Sequences → Align → chain |
| Compare numbered regions | Web | Sequences → % ID |
| Numbering and regions | Web | Sequences → IMGT / Kabat → FR / CDR |
| Find a motif, position or difference | Web | Sequences → Find / #pos · Differences |
| Sequence properties and motif flags | Web | Sequences → Props / Risk |
| Locate a residue in 3D | Web | Sequences → residue → Structures → Focus |
| Return to the sequence | Web | Structures → atom → Sequences |
| Superpose chains and check fit | Web | [Overlay](https://yktsnd.github.io/Antibody-Insight/?pdb=1N8Z&chain=B&residue=30&vs=9YZZ&other=H) → RMSD / pairs |
| Side chains and elements | Web | Structures → Atoms |
| Surface and coloring | Web | Structures → Surface · Default → B field / SAP |
| Antigen contacts | Web | [1N8Z](https://yktsnd.github.io/Antibody-Insight/?pdb=1N8Z&chain=B) → Antigen · HER2 |
| Disulfides, glycans and ligands | Web | Sequences / Structures → Modification |
| Linker and payload | Web | [9YZZ](https://yktsnd.github.io/Antibody-Insight/?pdb=9YZZ&chain=H&feature=A1CZS) → Modification → Linker–payload |

## Compare measurements

| Task | Edition | Route |
|---|---|---|
| Link a plot to a candidate | Web | [TAP-2](https://yktsnd.github.io/Antibody-Insight/?example=compare&plot=tap2) → Plots → ◆ → Sequences |
| Check units, conditions and sources | Web | C098 / C099 → Antibodies → Values → metric |
| Five reference distributions | Web | 1N8Z → Plots → Reference distributions → TAP-2 → CDR aa / PSH / PPC / PNC / SFvCSP |
| 15 US reference properties | Web | Plots → Reference distributions → US properties · [catalog](https://yktsnd.github.io/Antibody-Insight/?market=properties) |
| Readings, replicates and summaries | Windows | Import → [CSV](../examples/measurement-series.csv) → Plots → Records |
| Distribution or two axes | Windows | Plots → Bar / Box / Dist / Profile · X / Y |
| Multivariate view | Windows | Plots → PCA feature space |

## Bring your own data

| Task | Edition | Route |
|---|---|---|
| Edit a copy of an example | Web | Edit copy → Import |
| Recover an exported project | Web | Open project → JSON |
| Sequences and measurements | Web | My workspace → Import → FASTA / GenBank / .dna / CSV / XLSX |
| SnapGene, Excel, FASTA or GenBank | Windows | Import → Choose file → Save reviewed records |
| PDB and mmCIF files | Web | Import → File… → .pdb / .cif |
| Components and recorded ADC details | Windows | Antibodies → candidate → ⓘ |
| Choose metrics and sort | Windows | Antibodies → Columns → column heading |

## Inspect annotated DNA

| Task | Edition | Route |
|---|---|---|
| Circular map and annotated intervals | Windows | Sequences → Map / Annotations → CDS |
| Translation and original codons | Windows | Annotated translations → verified CDS → protein |
| Composition, GC and molecular weight | Windows | Sequences → Properties → DNA |
| RNA folding by range | Windows | RNA range → Calculate RNA structure |
| Align or stack records | Windows | Sequences → Compare → Align sequences / Stack |
| Compare selected intervals | Windows | Sequences → Compare regions |
| Reusable parts and history | Windows | Library · Design |

## Save and resume

| Task | Edition | Route |
|---|---|---|
| Image with sources | Web | Save → Observation card |
| Sequences, results or full data | Web | Save → FASTA / CSV / Export project JSON |
| Restore a Web view | Web | Menu → Bookmarks & sharing → Save Web view / Open Web view |
| Bookmark or annotate a project | Windows | Menu → Bookmarks / Project note |
| Share a desktop view | Windows | Share view → .aisnap → Restore view |
| Export data or an image | Windows | Menu → Export FASTA / Results CSV / Observation card |

## What the data supports

- **Mapping** · Up to six structures can be visible. Check the reference chain, fit count and any ambiguity warning. Missing coordinates stay missing. A contact indicates proximity. A motif flag alone cannot confirm a modification.
- **References** · Web calculates total CDR length for compatible VH/VL pairs. All three workspaces [calculate all five](tap2-local.md) for an existing compatible ABodyBuilder2 model. SAP is separate from PSH. US properties describe sequence-derived values for compatible variable domains.
- **DNA** · Check annotations and translation before tracing a codon. The app cannot establish the original design software, signal peptide origin or marketed identity from an arbitrary sequence. Profile-dependent CAI and tAI require local reference data omitted from the Windows ZIP.
- **Sharing** · Pair Web JSON with .aiview or desktop .ais with .aisnap. The matching project is required. Review notes and sequences before sharing. A dropped PDB preview disappears on reload.

[File limits and sources](structure-examples.md) · [Sharing and recovery](workbench.md) · [Reference data](../examples/references/README.md)

## Comparing your own files

Open a local PDB from Examples. The sequence pane counts observed residues. PDB labels use author coordinates. A complete matching SEQRES record with explicitly documented missing residues can supply numbering and reference calculations. Check the observed chain details in Plots. For multiple possible partners, choose a chain and verify the partner in Structures with All chains and Default colors.

Use Save → Export project JSON for an editable copy in local Web. The URL does not include local coordinates. In local Web, start a separate project with Menu → New project or append to the named project. Library parts are shared in this browser. Compare previews an alignment without adding the part. Only Add inserts it into the target candidate.

CSV uses candidate, metric, value, unit and kind. Include conditions and source when known. Keep only one column per field. Review skipped records and possible duplicate readings before adding them. When reopening an older project, check for unintended components prefixed “Library:” and previously misassigned CSV rows against the original records. This update does not rewrite historical projects.

## Reviewing a comparison

Choose **Plots → Reference distributions** to compare a registered pair or a coordinate selection with the same reference cohort. The second selector highlights a reference antibody. Under **Measurements**, the second selector controls the horizontal axis. Measurements require project records and support temporary comparisons. The reference charts show P5, the median and P95. A rank is a percentile within that cohort.

When several partner chains are available, the selector shows the minimum observed Cα distance between chains when available. It does not establish a biological pairing. Changing the active chain clears the manual choice. In Structures, use **All chains** and **Fit all** to inspect the supplied coordinates. In a registered comparison, the default cartoon colors include the specified partner chains. The fit and residue selection still refer to the selected chains.

### Reviewing an older local project

Back up the original JSON. For earlier imports, choose **Menu → Check against original CSV** and paste the original file contents. To omit temporary Library comparisons, choose **Menu → Exclude temporary sequences**. Each action appears only for projects with relevant data. Select the changes and choose **Save changes as a copy**. The tool matches the old import against the original rows and offers corrections only where the match is unique. Check the source independently, including any duplicate readings. Missing originals, ambiguous rows and linked parts require manual review. An old import ID alone does not establish a problem. The new copy has its own local storage slot. Export its JSON separately.

**Measured** imports as EXP. Include event_time and either sd/sem or error_type and error for the same uncertainty. Check any warnings before appending records. PNG and SVG measurement exports include measurement context. Check captions for sensitive information before sharing.

## Interpreting records and plots

Use `sample` for a sample or lot identifier and `source` for the document or URL. The importer does not infer their meaning from an extra column called `lot`. Check excluded record numbers and duplicate warnings before appending. Quoted fields must end at a delimiter or the end of the record. Unreadable quoting stops the import.

**Other contexts** means a record exists for that candidate and metric under different metadata. Open the axis context selector to inspect it. **Missing** means there is no record for that candidate and metric. Check each axis separately for a paired plot.

A percentile rank counts ties at or below the value. Several reference records can equal the P95 cutoff, so a value at the cutoff can rank above P95. **Reference only** describes a distribution without a calculated value for the selected target.

## Reading values and files

- Select a number or source badge in **Antibodies** for the original value, conditions and source. CSV uses the filtered candidates and visible columns.
- In **Sequences**, Full covers the whole DNA record, CDS covers the verified coding sequence and Local includes up to ten bases on each side. The window wraps for circular records. Select a GC value for the ACGT denominator and exclusion count.
- **Import** accepts single-sheet Excel sequence and measurement templates with explicit values. SnapGene import reads the DNA, topology and supported features. Keep original files for history.
- Local **mmCIF** preview uses the first model in one data block and fields representable in the PDB viewer, including single alphanumeric author chain identifiers. Local origin stays unknown.
