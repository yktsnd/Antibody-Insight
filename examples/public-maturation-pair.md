# Published C098/C099 affinity-maturation pair

This example links naturally related Fab sequences, a published neutralization comparison, and separately deposited experimental structures. It demonstrates how to move from the measured C098/C099 difference to sequence changes, inspect a selected CDRH1 residue on both structures, and return to the same plot.

## Sources

- Muecksch F, Weisblum Y, Barnes CO, et al. “Affinity maturation of SARS-CoV-2 neutralizing antibodies confers potency, breadth, and resilience to viral escape mutations.” *Immunity* 54 (2021), 1853–1868. [DOI 10.1016/j.immuni.2021.07.008](https://doi.org/10.1016/j.immuni.2021.07.008).
- [Stanford Coronavirus Antiviral & Resistance Database](https://covdb.stanford.edu/search-drdb/?host=human&position=S%3A446), Muecksch et al. (2021), Figure 2A, Wild Type (B) comparison. The database lists C098 1,551 ng/mL and C099 27 ng/mL.
- [RCSB PDB 7N3G: C098 Fab](https://www.rcsb.org/structure/7N3G), experimental X-ray structure at 1.42 Å.
- [RCSB PDB 7N3H: C099 Fab](https://www.rcsb.org/structure/7N3H), experimental X-ray structure at 1.26 Å.
- [RCSB PDB usage policy](https://www.rcsb.org/pages/usage-policy): PDB archive data files are available under CC0 1.0. Attribute the original PDB authors where possible.

## What is in the sequence table

`public-maturation-pair.csv` contains the complete polymer sequences registered for the heavy and light chains of the 7N3G C098 Fab and 7N3H C099 Fab. These are Fab chains, not full IgG sequences. The deposited heavy-chain polymer sequence includes its expression purification tag; keeping the exact PDB sequence allows an exact chain-to-coordinate match. The structure itself has unobserved residues, which the viewer reports without assigning coordinates.

`public-maturation-neutralization.csv` adds the published WT(B) pseudovirus IC50 comparison. The values are the database-curated Figure 2A values, not raw dose-response curves or individual experiment records. The paper's Figure 2A caption states a mean of two independent experiments; `n=2` is recorded, while error values and individual replicate values remain blank because they are not supplied there. The article reports the assay as HIV-1-based SARS-CoV-2 variant pseudotypes in HT1080/ACE2cl.14 cells. The table keeps `Wild Type (B)` as the source's condition label.

The paper compares C098 collected 1.3 months after infection with the clonally related 6.2-month C099 antibody. It reports no somatic hypermutations in the C098 VH and VL gene segment sequences, and discusses somatic mutations in C099 CDRH1/CDRH2 and framework regions. One example is paper notation `F27I_HC` in C099 CDRH1. This is a natural clonal maturation pair, not a constructed single-mutant experiment. The IC50 difference is associated with the whole naturally matured pair; it does not isolate the causal effect of F27I.

## Load the structures locally

1. Import `public-maturation-pair.csv` and `public-maturation-neutralization.csv` into a new project. In Plots, select `SARS-CoV-2 pseudovirus neutralization IC50` and select C099.
2. Download [7N3G mmCIF](https://files.rcsb.org/download/7N3G.cif) and import it into both C098 chain components. Confirm Chain H for Heavy chain and Chain L for Light chain, with origin `Experimental`.
3. Download [7N3H mmCIF](https://files.rcsb.org/download/7N3H.cif) and import it into both C099 chain components using the same exact chain choices.
4. Select C099 Heavy chain. In `Compare`, choose C098 Heavy chain and align. Select the CDR1 sequence position that differs, then choose `Inspect aligned reference` to view the mapped residue on C098/7N3G. `Return to aligned candidate` restores C099/7N3H; select Plots again to see the same two values and C099 selection.

For this deposited pair, C099 sequence position 27 is Ile and maps uniquely to C098 sequence position 27, PDB author Chain H residue 27, Phe. Antibody Insight's current IMGT display calls this IMGT 28 / CDR1 / sequence 27. The paper's mutation notation, sequence position, IMGT position, and PDB author residue are distinct identifiers and should be read with their labels.

## Interpretation boundary

The sequence and structure pairing supports locating a reported sequence difference on experimental structures. It does not establish the isolated causal effect of F27I, predict a mutant structure, or show that the C099 structure is the C098 wild-type structure. IC50 summary values are not raw replicates or dose-response curves. Coordinate data remain local after the user imports the downloaded files.
