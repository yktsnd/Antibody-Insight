# Calculate TAP-2 from an existing model

GitHub Pages, local Web and the Windows workspace calculate the same five metrics on the device. No Python installation or model upload is needed. This is for an existing ABodyBuilder2 Fv model. It cannot predict a structure from a sequence or convert an experimental structure into a model.

1. In **Drop or open .pdb / .cif**, select the original file. The model must contain complete IMGT-numbered H and L variable domains with standard heavy atoms only.
2. In **Plots → Reference distributions → TAP-2**, expand **Calculate TAP-2 from this model**. Enter the model version or source ID, then select **Calculate TAP-2**.
3. Select a metric for its distribution. **Model results → Download TAP results** saves the input digest, values, units, method and source. Results are session-only. Reopen the original model to recalculate. A project JSON contains a display copy of the coordinates, which is insufficient for this calculation.

Without a suitable model, compatible VH/VL pairs still support total CDR length. A dash is a missing value. Published distributions are available independently. A percentile cannot establish efficacy.

## Method and limits

The calculation adapts [Oxford TAP 2.0.1](https://github.com/oxpig/TAP/tree/v2.0.1) under its [BSD-3-Clause license](../web/public/tap-licence.txt). Model provenance is user-declared. The original Python command-line implementation remains available for independent checks. Display rounding leaves the result file and classification unchanged.

The [2024 reference cohort](https://doi.org/10.1038/s42003-023-05744-8) and the installed profiler may differ in implementation. The [upstream tests](https://github.com/oxpig/TAP/blob/ecd57bf7ab583dfe9fce1261da9cdb93ec522b55/tests/test_profilers.py) check three fixed models. This does not establish numerical identity across the entire reference cohort.
