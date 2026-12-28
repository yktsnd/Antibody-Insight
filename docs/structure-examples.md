# Structure examples

The structure atlas contains ten selected public PDB entries for exploring antibody architecture, fragments and antibody–target complexes. The examples are a small teaching and inspection set. They are not a representative survey of antibodies or a basis for clinical decisions.

## Open and compare

Open [1HIL](https://yktsnd.github.io/Antibody-Insight/?pdb=1HIL). Drag the shaded window above **Sequences** to scroll horizontally without changing the selected atom. Choose **Wrap** for multiple rows. Select a residue to locate it in **Structures**. The sequence counts observed residues, while the structure uses author numbering.

[Open three aligned structures](https://yktsnd.github.io/Antibody-Insight/?pdb=1HIL&chain=B&vs=1DBJ&other=H&also=1N8Z:B). The eye toggles an overlay. **Solo** makes one structure the reference and hides the others. Choose **+ Compare** to add a PDB or search by medicine or target. **Add all chains** keeps the entry available in the list. **Overlay** aligns the selected chain to the reference. Up to six structures can be visible. Each fit uses the same reference, including when **All chains** displays the surrounding complex. An asterisk marks one of several optimal alignments.

Drop a single .pdb file on the gallery or a structure example to inspect it in memory. The viewer assumes no experimental or predicted origin for local files. It reads the first model, requires single alphanumeric chain IDs and does not upload or save the file. Reloading ends the preview. Use a local workspace to edit and save projects.

**Plots** calculates sequence properties locally for the visible structures. Chain details describe the observed sequence only. A US marker requires a matching calculation on an IMGT-numbered variable domain with the expected termini, conserved positions and a continuous observed Cα trace (no adjacent distance above 4.5 Å). This check cannot establish that every residue of the original antibody is present. Total CDR length requires both domains. Choose a partner when there are multiple possibilities. The [other four TAP-2 metrics](tap2-local.md) use the selected Fv coordinates. Incomplete inputs are flagged. Direct coordinate scores have no model-based rank.

Outside the ten bundled extracts, [open a public ID](https://yktsnd.github.io/Antibody-Insight/?pdb=1MLC) to fetch mmCIF from RCSB or PDBe. The archive receives the ID. A shared link can trigger the same request. The viewer uses observed standard protein residues and MSE in the first model. It does not infer antibody roles or assemble missing chains. The reader expects one atom per line, single alphanumeric author chain IDs and unambiguous PDB-compatible coordinates. Limits are 20 MiB per file, 99,999 retained atoms and 32 protein chains. Check the original entry for other components and models.

See the [product catalog sources and comparison criteria](../web/THIRD_PARTY.md#antibody-product-catalog) before interpreting distributions.

## Inspect a site

- **Structures → Surface** shows the molecular surface. Use the **Default** color menu for **Hydropathy (KD)**, **B field** or **SAP** when available. SAP requires a mapped structure and differs from TAP-2 PSH.
- **Antigen · HER2** in [1N8Z](https://yktsnd.github.io/Antibody-Insight/?pdb=1N8Z&chain=B) highlights nearby residues. **Contacts** alone does not assign an antigen role.
- **Modification** in Sequences or Structures selects a recorded site. Try a glycan in [1IGT](https://yktsnd.github.io/Antibody-Insight/?pdb=1IGT&chain=B) or the [9YZZ linker–payload](https://yktsnd.github.io/Antibody-Insight/?pdb=9YZZ&chain=H&feature=A1CZS). The latter requests public archive data. Published values for a related antibody do not constitute measurements of its conjugate.

## Whole antibodies

These intact IgG structures let the reader inspect the arrangement of the arms and Fc. Each entry represents a different antibody and a deposited crystal structure.

| Entry | Reason for inclusion |
| --- | --- |
| [1IGT](https://www.rcsb.org/structure/1IGT) | Intact mouse IgG2a, Mab231 |
| [1IGY](https://www.rcsb.org/structure/1IGY) | Intact mouse IgG1, Mab61.1.3 |
| [1HZH](https://www.rcsb.org/structure/1HZH) | Intact human IgG b12 |

The relative arm positions can be influenced by crystal packing. Missing coordinates remain missing.

## Fab fragments

These entries provide two examples of heavy and light chains. They come from different antibodies and cannot establish a before-and-after conformational change.

| Entry | Reason for inclusion |
| --- | --- |
| [1HIL](https://www.rcsb.org/structure/1HIL) | 17/9 Fab, with no antigen chain in this extract |
| [1DBJ](https://www.rcsb.org/structure/1DBJ) | DB3 Fab′, with the deposited AE2 ligand (H:229) |

## Antibodies and targets

The five entries illustrate Fab or Fv fragments beside their deposited target chains. The linked FDA labels identify the US brand names of the parent therapeutic antibodies. They do not establish that a deposited fragment or variant is identical to a marketed product.

| Entry | Reason for inclusion | Parent brand |
| --- | --- | --- |
| [1N8Z](https://www.rcsb.org/structure/1N8Z) | Trastuzumab Fab and HER2 extracellular domain | [Herceptin](https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/103792s5359lbl.pdf) |
| [5JXE](https://www.rcsb.org/structure/5JXE) | Pembrolizumab Fab and PD-1 | [Keytruda](https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/125514s194lbl.pdf) |
| [5B8C](https://www.rcsb.org/structure/5B8C) | Pembrolizumab Fv and PD-1, for comparison of fragment coverage | [Keytruda](https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/125514s194lbl.pdf) |
| [3WD5](https://www.rcsb.org/structure/3WD5) | Adalimumab Fab and one deposited TNF-α chain | [Humira](https://www.accessdata.fda.gov/drugsatfda_docs/label/2025/125057s425lbl.pdf) |
| [6BGT](https://www.rcsb.org/structure/6BGT) | Research trastuzumab Fab variant and HER2 | [Herceptin](https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/103792s5359lbl.pdf) |

The [downloadable CSV](../web/public/atlas/therapeutic-examples.csv) lists the five entries, retained author chain IDs, RCSB sources and FDA brand-label links. Brand names provide identification only. The examples do not support claims about efficacy, safety or clinical outcomes.

## Data and offline use

The extracts keep selected protein coordinates, non-water heteroatoms and relevant bond and modification records. Original chain IDs, author numbering, insertion codes and alternate locations are retained. Missing atoms and biological assemblies are not reconstructed. See the source list for extraction criteria.

The application uses bundled files for the atlas. The source and FDA links require a network connection when opened. The [source list](../web/public/structures/atlas/SOURCES.md) credits the original authors and describes reproduction. PDB archive data are available under [CC0 1.0](https://www.wwpdb.org/about/usage-policies). Cite the original structure authors and publications when using the data.
