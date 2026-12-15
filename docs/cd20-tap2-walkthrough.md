# CD20 antibody comparison

[Rituximab](https://www.rcsb.org/structure/2OSL) and [Obinutuzumab](https://www.rcsb.org/structure/3PP3) are two therapeutic antibodies against human CD20. This desktop walkthrough shows how to move from a published cohort comparison to a numbered CDR and an observed residue. It does not predict what changing that residue would do.

## Provenance

| Candidate | Reported TAP-2 total CDR length | App percentile, same 664-member cohort | Experimental Fab | Example correspondence |
| --- | ---: | ---: | --- | --- |
| Rituximab | 47 aa | P44 | [2OSL](https://doi.org/10.2210/pdb2OSL/pdb), X-ray 2.60 Å | CDR-H3 · IMGT 112.1 · auth H104 (Gly) |
| Obinutuzumab | 51 aa | P78 | [3PP3](https://doi.org/10.2210/pdb3PP3/pdb), X-ray 2.51 Å | CDR-H3 · IMGT 112 · auth H103 (Gly) |

**Values:** [Raybould et al., *Communications Biology* 7, 62 (2024)](https://doi.org/10.1038/s42003-023-05744-8), Supplementary Data 1, worksheet `Fig1+Fig3+Fig4+Table1_CSTs_ABB2`, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See the [bundled reference and method](../examples/references/README.md). Each value is a computation across **all six CDRs of the complete Fv**, not a single heavy-chain loop, nor an experiment. Both values were copied from named members of the same cohort. The app counts cohort members at or below each value and rounds the percentage for display; both rows appear in its **Normal** reference band.

**Coordinates:** use the deposited author chains **H** and **L** in both entries. [Thera-SAbDab: Rituximab](https://opig.stats.ox.ac.uk/webapps/sabdab-sabpred/therasabdab/therasummary/?INN=Rituximab) and [Thera-SAbDab: Obinutuzumab](https://opig.stats.ox.ac.uk/webapps/sabdab-sabpred/therasabdab/therasummary/?INN=obinutuzumab) report 100% Fv sequence identity to the corresponding therapeutic records. Residue labels in the numbered sequence use **IMGT**; the structure header uses **PDB author numbering**. The X-ray Fabs are not the coordinate inputs for the authors’ model-based TAP-2 surface scores. Those scores are not plotted in this example.

## Reproduce in the desktop app

1. Use **Menu → New project**. Make candidate rows named **Rituximab** and **Obinutuzumab** by importing their deposited H/L polymer sequences with the [sequence template](../examples/sequences.csv). The [2OSL](https://www.rcsb.org/structure/2OSL) and [3PP3](https://www.rcsb.org/structure/3PP3) entries provide the FASTA downloads. Use **Heavy chain** and **Light chain** as the component labels, with `AA` as the type. Use the Fab polymer records, not the CD20 peptide in 2OSL.
2. Select the intended component and import the original [2OSL mmCIF](https://files.rcsb.org/download/2OSL.cif) or [3PP3 mmCIF](https://files.rcsb.org/download/3PP3.cif). In the coordinate preview select author chain **H** for the heavy chain or **L** for the light chain, and mark the structure **Experimental**.
3. Import [the two published Total CDR Length values](../examples/cd20-tap2-values.csv). In **Plots**, select **Total CDR Length**, **Dist**, and the matching **Clinical-stage Fvs · Total CDR Length** reference. Both values are `Computed` (aa), under `TAP 2; IMGT-defined CDRs; complete Fv sequence`. Leave the different-conditions override off.
4. Select a heavy chain before clicking the other candidate's plotted point. The matching chain remains selected. Open **Antibody domains → IMGT → CDR3**, then click the mapped Gly in the sequence (Rituximab position 104 or Obinutuzumab position 103). Inspect the experimental coordinate header and use **Focus residue** to find it in 3D.

The histogram counts reference members. Candidate markers show a value on the **x-axis**; their vertical offsets only keep the marks separate. The plot does not assign the difference in total CDR length, developability, or effect to the highlighted residue.
