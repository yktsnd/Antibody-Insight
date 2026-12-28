# Third-party notices for the Web distribution

## Immunum 2.1.0

`src/vendor/immunum/immunum.js`, `immunum.d.ts`, and `immunum_bg.wasm` contain the browser WebAssembly build of Immunum 2.1.0 by ENPICOM. The upstream MIT license is included beside the files. The bundled scoring matrices are derived from IMGT/GENE-DB release 202641-7; IMGT data and metadata are under CC BY 4.0. Attribution and source description: <https://github.com/ENPICOM/immunum/tree/main/resources/consensus>.

The WebAssembly file SHA-256 is `C9FE78FAB0CDDBB953062AB21C65D6D5306D687B116C05362F12E59F054C29CA`. It is byte-identical to `immunum@2.1.0` on npm. The application loads it from its own built files; numbering does not send sequences to a service.

## Sequence property calculations

Protein molecular weight, pI, charge, GRAVY, extinction and primer Tm use the same published parameter sets and equations as the root Python application (Biopython ProtParam and `DNA_NN4`). No Biopython code is copied into this Web build.

The Python CoCoPUTs counts are not bundled. Browser and Windows workspace plots use independently derived codon statistics, not the Python CAI reference. See below.

## Antibody product catalog

The [catalog](https://yktsnd.github.io/Antibody-Insight/?market=1) is a dated, name-screened extract. Counts cannot be added to estimate distinct antibodies. Listings do not establish sales, availability, clinical benefit or worldwide coverage.

- [US FDA Purple Book](https://purplebooksearch.fda.gov/downloads), November 2026. Last full table, Licensed and Rx only. Grouped by BLA, brand and proper name. Includes combinations, conjugates and biosimilars. 254 records across 241 BLAs.
- [European Medicines Agency](https://www.ema.europa.eu/en/medicines/download-medicine-data), 23 December 2026. Authorised human medicines, 235 EMA numbers. US and EU filters use names ending in mab, tug, bart, mig or ment. This heuristic can miss atypical names.
- [Ministry of Health, Labour and Welfare of Japan](https://www.mhlw.go.jp/topics/2026/04/tp20260401-01.html), injection price list, 15 December 2026. 301 codes with マブ in the ingredient field. Includes separate strengths and transitional listings. English aliases were added for search by this project.
- [Thera-SAbDab, Oxford Protein Informatics Group](https://opig.stats.ox.ac.uk/webapps/sabdab-sabpred/therasabdab/about/), [Raybould et al.](https://doi.org/10.1093/nar/gkz827). Matched ingredient names supply targets and identifiers from the 100% SI structure field. These are component-level sequence links. A linked PDB can represent a fragment or a parent antibody. No product or formulation equivalence is implied.

US sequence references include single-ingredient 351(a) whole mAb names with an unambiguous sequence pair. A four-letter FDA suffix is ignored for name matching. Each name contributes once per complete Immunum-numbered domain. 111 names contribute to at least one plot, 110 per chain and 109 for combined CDR length. Theoretical variable-domain pI differs from measured formulation pI. Only matching calculations, units, sources and conditions can use the US overlay. The 664 clinical-stage TAP-2 Fvs remain a separate cohort.

From the repository root, with web dependencies and Python openpyxl installed, run `python web/scripts/market.py FDA.csv Thera.csv EMA.xlsx MHLW.xlsx`. The generated JSON records exact input URLs and SHA-256 digests. Rolling source links can change. The builder rejects unreviewed revisions. Source organizations have not endorsed this extract.

## Codon statistics

Nakamura, Y., Gojobori, T. and Ikemura, T. (2000). Codon usage tabulated from the international DNA sequence databases: status for the year 2000. Nucleic Acids Research 28, 292. https://doi.org/10.1093/nar/28.1.292

[Codon Usage Database](https://www.kazusa.or.jp/codon/readme_codon.html), Kazusa DNA Research Institute. Aggregate species records [9606](https://www.kazusa.or.jp/codon/cgi-bin/showcodon.cgi?species=9606), [10090](https://www.kazusa.or.jp/codon/cgi-bin/showcodon.cgi?species=10090), [10029](https://www.kazusa.or.jp/codon/cgi-bin/showcodon.cgi?species=10029). Derived within-family weights and deviations only. No HTML pages, original count tables or CDS datasets are distributed. The citation request does not confer a redistribution license.
