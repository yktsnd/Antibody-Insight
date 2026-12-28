# TAP-2 in Web, Local Web and Windows

## Score coordinates

Open **Plots → Reference distributions → TAP-2**. Select the partner if multiple chains are available. For example, select **A** for **1IGT B**. The app scores the selected Fv locally. Click **Coordinate results → Download scores & Fv coordinates** to save JSON with the exact input PDB for scoring, residue map, missing atoms, snapshot digest (where supported) and scores.

**Input Fv** uses the loaded geometry. **Partial Fv** means side-chain atoms or IMGT residue 1 are missing. They are omitted and listed, never rebuilt. Treat partial scores as exploratory. An internal gap, missing backbone, ambiguous mapping or absent VH/VL contact blocks structural scoring. A dash means unavailable. Only CDR length receives a reference rank in this mode. The structural distribution is provided for context. The [updated study](https://pmc.ncbi.nlm.nih.gov/articles/PMC10774428/) uses ABodyBuilder2 and warns that structure generation affects scores.

The input is the first model, ATOM records with blank or A alternate location, no H/D, only VH and VL. Immunum assigns IMGT positions. The app checks residue identities, consecutive Cα distances (≤4.5 Å) and at least one cross-domain Cα distance below 8 Å. These are application checks, not proof of native pairing. The browser adaptation of Oxford TAP 2.0.1 scores the extracted coordinates at pH 7.4. To check the same geometry in an environment with Oxford TAP 2.0.1 installed, run `python tools/check_coordinate_tap.py <export.json>` from the repository. The script counts IMGT CDR residues independently and compares the remaining scores with Oxford CreateAnnotation.

## Score an existing ABodyBuilder2 model

GitHub Pages, local Web and the Windows workspace calculate the same five metrics on the device. No Python installation or model upload is needed. This is for an existing ABodyBuilder2 Fv model. It cannot predict a structure from a sequence or convert an experimental structure into a model.

1. In **Drop or open .pdb / .cif**, select the original file. The model must contain complete IMGT-numbered H and L variable domains with standard heavy atoms only.
2. In **Plots → Reference distributions → TAP-2**, expand **Calculate TAP-2 from this model**. Enter the model version or source ID, then select **Calculate TAP-2**.
3. Select a metric for its distribution. **Model results → Download TAP results** saves the input digest, values, units, method and source. Results are session-only. Reopen the original model to recalculate. A project JSON contains a display copy of the coordinates, which does not preserve the model declaration.

When only sequences are available, compatible VH/VL pairs still support total CDR length. A dash is a missing value. Published distributions are available independently. A percentile cannot establish efficacy.

## Method and limits

The calculation adapts [Oxford TAP 2.0.1](https://github.com/oxpig/TAP/tree/v2.0.1) under its [BSD-3-Clause license](../web/public/tap-licence.txt). Model provenance is user-declared. The original Python command-line implementation remains available for independent checks. Display rounding leaves the result file and classification unchanged.

The [2024 reference cohort](https://doi.org/10.1038/s42003-023-05744-8) and the installed profiler may differ in implementation. The [upstream tests](https://github.com/oxpig/TAP/blob/ecd57bf7ab583dfe9fce1261da9cdb93ec522b55/tests/test_profilers.py) check three fixed models. This does not establish numerical identity across the entire reference cohort.

## Local Web ZIP

Extract the entire archive. On Windows run Start-TAP2.cmd. On other systems run `python3 -I -B tools/tap2_web.py` from the extracted folder. The launcher needs Python 3.10 or later to serve static files only. The browser performs the calculations. No scoring packages or installation steps are needed for the hosted app or Windows x64 bundle.

Keep the server running while using the workspace. The default address is http://127.0.0.1:4179/. Changing the port, browser or profile changes the available local storage. Use **Menu → Save options → Save project + view** for a portable backup. This file includes source records and review decisions.
