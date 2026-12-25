# Structure examples

The examples are coordinate-only extracts from the public PDB archive, distributed under the [wwPDB usage policy](https://www.wwpdb.org/about/usage-policies) and its CC0 terms for archive data. Cite the original structure authors and their publication when using the data. The source records and citations are listed below.

| PDB source | Author chain IDs retained | Primary citation |
| --- | --- | --- |
| [1IGT](https://www.rcsb.org/structure/1IGT) | A, B, C, D | [Harris et al., Refined structure of an intact IgG2a monoclonal antibody](https://pubmed.ncbi.nlm.nih.gov/9048542/) |
| [1IGY](https://www.rcsb.org/structure/1IGY) | A, B, C, D | [Harris et al., Crystallographic structure of an intact IgG1 monoclonal antibody](https://pubmed.ncbi.nlm.nih.gov/9480774/) |
| [1HZH](https://www.rcsb.org/structure/1HZH) | H, K, L, M | [Saphire et al., Crystal structure of a neutralizing human IgG against HIV-1](https://pubmed.ncbi.nlm.nih.gov/11498595/) |
| [1HIL](https://www.rcsb.org/structure/1HIL) | A, B | [Rini et al., Structural evidence for induced fit as a mechanism for antibody-antigen recognition](https://pubmed.ncbi.nlm.nih.gov/1546293/) |
| [1DBJ](https://www.rcsb.org/structure/1DBJ) | L, H | [Arevalo et al., Molecular basis of crossreactivity and the limits of antibody-antigen complementarity](https://pubmed.ncbi.nlm.nih.gov/8413674/) |
| [1N8Z](https://www.rcsb.org/structure/1N8Z) | A, B, C | [Cho et al., Structure of the extracellular region of HER2 alone and in complex with the Herceptin Fab](https://pubmed.ncbi.nlm.nih.gov/12610629/) |
| [6BGT](https://www.rcsb.org/structure/6BGT) | A, B, C | Christie et al., *Stable human IgG antibody therapeutics with native framework structure*. The source PDB header lists the citation as to be published; see the entry for citation updates. |
| [5B8C](https://www.rcsb.org/structure/5B8C) | A, B, C | [Horita et al., High-resolution crystal structure of the therapeutic antibody pembrolizumab bound to the human PD-1](https://pubmed.ncbi.nlm.nih.gov/27734966/) |
| [5JXE](https://www.rcsb.org/structure/5JXE) | A, F, G | [Na et al., Structural basis for blocking PD-1-mediated immune suppression by therapeutic antibody pembrolizumab](https://pubmed.ncbi.nlm.nih.gov/27325296/) |
| [3WD5](https://www.rcsb.org/structure/3WD5) | A, L, H | [Hu et al., Comparison of the inhibition mechanisms of adalimumab and infliximab in treating tumor necrosis factor alpha-associated diseases from a molecular view](https://pubmed.ncbi.nlm.nih.gov/23943614/) |

## Reproduction

Obtain each original PDB file from `https://files.rcsb.org/download/<PDB_ID>.pdb` and place it in a local directory with uppercase IDs and the `.pdb` extension. From `web/` run

```text
python scripts/prepare_structure_examples.py --source-dir <original-pdb-directory> --check
```

Omit `--check` to write the extracts to `public/structures/atlas/`. Use `--output-dir` to select another directory.

The script retains positive-occupancy `ATOM` records for the listed author chain IDs in their original order. It removes trailing whitespace, writes ASCII with LF line endings and appends `END`. It preserves the source atom fields, including residue numbers, insertion codes and alternate-location fields. It also keeps non-water positive-occupancy HETATM on those chains and linked non-protein chains, HETNAM, and relevant LINK, SSBOND and MODRES records. It omits TER, MODEL and most headers. It does not generate missing atoms, apply assembly transforms or establish chain pairing. Consult the original entry for full metadata, model boundaries and biological assemblies.
