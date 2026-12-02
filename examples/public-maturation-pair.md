# Published C098/C099 affinity-maturation pair

This example links naturally related Fab sequences to their separately deposited experimental structures. It demonstrates how to inspect the location of a C099 sequence change on the C098 germline-reference structure.

## Sources

- Muecksch F, Weisblum Y, Barnes CO, et al. “Affinity maturation of SARS-CoV-2 neutralizing antibodies confers potency, breadth, and resilience to viral escape mutations.” *Immunity* 54 (2021), 1853–1868. [DOI 10.1016/j.immuni.2021.07.008](https://doi.org/10.1016/j.immuni.2021.07.008).
- [RCSB PDB 7N3G: C098 Fab](https://www.rcsb.org/structure/7N3G), experimental X-ray structure at 1.42 Å.
- [RCSB PDB 7N3H: C099 Fab](https://www.rcsb.org/structure/7N3H), experimental X-ray structure at 1.26 Å.
- [RCSB PDB usage policy](https://www.rcsb.org/pages/usage-policy): PDB archive data files are available under CC0 1.0. Attribute the original PDB authors where possible.

## What is in the sequence table

`public-maturation-pair.csv` contains the complete polymer sequences registered for the heavy and light chains of the 7N3G C098 Fab and 7N3H C099 Fab. These are Fab chains, not full IgG sequences. The deposited heavy-chain polymer sequence includes its expression purification tag; keeping the exact PDB sequence allows an exact chain-to-coordinate match. The structure itself has unobserved residues, which the viewer reports without assigning coordinates.

The paper compares C098 collected 1.3 months after infection with the clonally related 6.2-month C099 antibody. It reports no somatic hypermutations in the C098 VH and VL gene segment sequences, and discusses somatic mutations in C099 CDRH1/CDRH2 and framework regions. One example is paper notation `F27I_HC` in C099 CDRH1. This is a natural clonal maturation pair, not a constructed single-mutant experiment.

## Load the structures locally

1. Import `public-maturation-pair.csv` into a new project.
2. Download [7N3G mmCIF](https://files.rcsb.org/download/7N3G.cif) and import it into both C098 chain components. Confirm Chain H for Heavy chain and Chain L for Light chain, with origin `Experimental`.
3. Download [7N3H mmCIF](https://files.rcsb.org/download/7N3H.cif) and import it into both C099 chain components using the same exact chain choices.
4. Select C099 Heavy chain. In `Compare`, choose C098 Heavy chain and align. Select the CDR1 sequence position that differs, then choose `Inspect aligned reference` to view the mapped residue on C098/7N3G. `Return to aligned candidate` restores C099/7N3H.

For this deposited pair, C099 sequence position 27 is Ile and maps uniquely to C098 sequence position 27, PDB author Chain H residue 27, Phe. Antibody Insight's current IMGT display calls this IMGT 28 / CDR1 / sequence 27. The paper's mutation notation, sequence position, IMGT position, and PDB author residue are distinct identifiers and should be read with their labels.

## Interpretation boundary

The sequence and structure pairing supports locating a reported mutation on an experimental reference structure. It does not establish the isolated causal effect of F27I, predict a mutant structure, or show that the C099 structure is the C098 wild-type structure. No assay value, replicate count, or missing experimental condition is created in this example. Coordinate data remain local after the user imports the downloaded files.
