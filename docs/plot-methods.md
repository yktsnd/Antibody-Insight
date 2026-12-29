# Plots

Choose **DNA** or **Protein** and **Summary** to compare candidates. Use **Preset** to change the four visible metrics. Open **Chart** and select an assay as the other axis to compare it with a property. Pairing is by candidate, not proof of a common lot or experimental condition. Inspect the underlying rows before drawing conclusions. Derived rows are transient. Original observations remain unchanged.

**Structure → Summary** opens the TAP-2 preset. Change the preset for US properties or choose **Profile** for mapped structure metrics. **Assay** has summary charts and a multi-metric profile when the horizontal axis is Candidate.

**Profile** displays one-based positions. Click the trace to move the selection. Overlay traces use the individual sequence indices without alignment. The active sequence defines the horizontal extent. Use Sequences to check alignment and gaps. The download button exports profile values, including empty cells where a value is unavailable.

| View | Scope |
|---|---|
| DNA | Full sequence, verified CDS, local GC, %MinMax, ambiguous positions, identical-base runs |
| Protein | Chain properties, window-mean Kyte–Doolittle hydropathy or charge at pH 7.4 |
| Structure | Mapped positions on the selected chain. No value for missing coordinates |
| Assay | Recorded values, conditions, replicates and supplied series |
| [TAP-2](tap2-local.md) | Fv properties and reference distributions. DNA requires a verified link to the protein |

Select DNA for a GC profile. Explicit Assay or compatible TAP-2 selections take precedence. DNA and Protein remember separate settings. The CDS track shows annotated intervals in original DNA coordinates. Dashed edges indicate unverified translation. For imported DNA, an annotated, translation-verified standard-code CDS is required for coding statistics. A plain FASTA does not establish the coding region.

## DNA

- Full, selected and CDS GC use A/C/G/T only and show the denominator on demand. Local GC uses [fractional IUPAC contributions](https://support.snapgene.com/hc/en-us/articles/10383813095700-Show-a-Plot-of-GC-Content), initially in a 25 nt centered window. Linear ends are clipped. Circular inputs wrap once at most. GC1–3 use sense codons.
- **DNA details** shows observed sense-codon counts and frequencies per thousand. Average dsDNA molecular mass uses paired deoxynucleotide masses, subtracting 18.0153 Da per phosphodiester bond. Assumes 5′ phosphate for linear DNA or closed circular strands. No mass is inferred for ambiguous bases. Enter ng and optionally µL for copies and nM.
- CAI here is a species-wide relative codon adaptiveness index. It does not use a high-expression subset or a CHO cell line. It is not a prediction of expression. The browser calculation is distinct from historical Python CoCoPUTs results. Do not pool different references.
- Within each synonymous family, use the ratio of the observed codon count in the species table to its maximum. CAI is the geometric mean of these weights excluding Met, Trp and terminal stop. A missing CDS, ambiguous codon, incomplete triplet, internal stop or no informative codons gives no CAI.
- [%MinMax](https://pmc.ncbi.nlm.nih.gov/articles/PMC5734269/) uses [18 sense codons](https://doi.org/10.1371/journal.pone.0003412) by default, advancing one codon at a time. For even widths the [right center](https://pmc.ncbi.nlm.nih.gov/articles/PMC8740841/) anchors the score (codon 10 for positions 1–18, as in the original 397–414 → 406 example). The later paper uses 17, also selectable. Sum the differences between codon frequencies and the respective synonymous family means. Divide by the summed distances to family maxima for a positive result or minima for a negative result. Multiply by 100. Frequencies are proportional to species counts. No padding, no terminal stop, no scores for zero denominators. Each score maps to the three original bases of its center codon, respecting strand, joined intervals and frame.

### References

Nakamura, Y., Gojobori, T. and Ikemura, T. (2000). [Codon usage tabulated from the international DNA sequence databases: status for the year 2000](https://doi.org/10.1093/nar/28.1.292). *Nucleic Acids Research* 28, 292.

| Kazusa species | CDS | Codons |
|---|---:|---:|
| [Human](https://www.kazusa.or.jp/codon/cgi-bin/showcodon.cgi?species=9606) | 93,487 | 40,662,582 |
| [Mouse](https://www.kazusa.or.jp/codon/cgi-bin/showcodon.cgi?species=10090) | 53,036 | 24,533,776 |
| [Chinese hamster](https://www.kazusa.or.jp/codon/cgi-bin/showcodon.cgi?species=10029) | 331 | 153,527 |

The release includes derived coefficients. Original databases and source HTML are excluded. See [notices](../web/THIRD_PARTY.md) and [coefficient derivation](../tools/derive_plot_coefficients.py).

## Coordinates

Static SAP reuses the single-chain calculation on mapped heavy atoms and omits positions missing required side-chain atoms. It is not a dynamics average. SASA is absolute solvent-accessible area in Å² for the loaded first model, with a 1.4 Å probe and 20 Lee–Richards slices. Its environment includes other chains and non-water heteroatoms. The B-factor plot reads the deposited Cα B column, which may instead hold confidence on predicted models. Neither confidence nor units are inferred from the numbers.

## Translation and regions

Sequences places each verified amino acid below its original DNA bases. Position numbers appear at the selection and every tenth residue. Numbers are one-based protein sequence positions (or translation positions for a CDS without a linked protein). Arrows show strand direction. Select a base to highlight the complete codon. The feature and cut-site shortcuts are under **Features**. In a comparison, a dashed underline marks a synonymous change and a solid underline a missense change. Both require three corresponding bases in coding order and an unambiguous alignment. Unclassified differences keep their base markers.

In **Plots → Protein → Profile → Hydropathy**, pink bands mark CDRs, blue bands mark frameworks, and unassigned positions remain unshaded. Select a region to move the cursor to its midpoint. The active sequence defines the bands. Each trace and CSV row uses its own assignment and the numbering scheme chosen in Sequences. A sliding average is assigned by its center and may include flanking regions. The traces share an index axis, without realignment. DNA positions inherit regions through verified codons only.
