# Published signal peptide comparison

This example links published signal peptide sequences to reported relative production values for Pertuzumab and Trastuzumab Vκ1|VH3 models.

## Source

Ling W-L, Su C T-T, Lua W-H, Poh J-J, Ng Y-L, Wipat A, Gan S K-E. “Essentially Leading Antibody Production: An Investigation of Amino Acids, Myeloma, and Natural V-Region Signal Peptides in Producing Pertuzumab and Trastuzumab Variants.” *Frontiers in Immunology* 11 (2020), 604318. [doi:10.3389/fimmu.2020.604318](https://doi.org/10.3389/fimmu.2020.604318). The article is distributed under CC BY 4.0; cite the source when reusing these data.

## What the records contain

- `public-sp-variants.csv` stores the signal peptide amino acid sequences only. Candidate labels identify the antibody and tested SP; component labels expose the sequence origin stated by the paper. The production records identify the Vκ1|VH3 target model. The example does not claim to contain complete antibody chains.
- `public-sp-production.tsv` stores the published model-specific relative production values from Figure 4. The IgE-SP condition is the 100% normalization reference within each model. Pertuzumab and Trastuzumab use separate metric names so their distinct normalizers are not pooled.
- Table 1 gives the Vκ1 sequence `MDMRVPAQLLGLLLLWLPGARC` and the IgE sequence `MDWTWILFLVAAATRVHS`. P18R and P18S are reconstructed by applying the paper's stated single-residue substitutions at Vκ1 position 18; they are not separate sequence strings transcribed from the table.
- The paper describes Vκ1 and IgE signal peptide provenance and the myeloma-associated P18 variants. It does not provide an experimental cleavage position for these records, so none is added.
- The values are entered as `Reported`, because the cited text does not specify that each number is a mean or give replicate count, SD, or SEM. Those fields are left blank. They are published reference measurements, not individual raw replicates.

## Reported values

| Model | IgE SP | Vκ1 SP | Vκ1 P18R | Vκ1 P18S |
|---|---:|---:|---:|---:|
| Pertuzumab Vκ1/VH3 | 100% | 112% | 56% | 55% |
| Trastuzumab Vκ1/VH3 | 100% | 240% | 70% | 170% |

The article describes the signal-peptide work in a transient HEK293 expression context. A 14-day harvest is specified for a separate amino-acid supplementation test; it is not copied into these signal-peptide records. The relative percentage is not an absolute concentration or a prediction of performance in another host, construct, or assay.
