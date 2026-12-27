# Calculate TAP-2 from an existing model

The optional **TAP-2 Local Web** download runs on your computer. The public site and standard Windows ZIP display the reference distributions without running the Python calculation. The model runner takes an existing ABodyBuilder2 Fv model. It does not generate a structure from a sequence or convert an experimental structure into a prediction.

## Open an existing model

1. Extract the **TAP-2 Local Web** ZIP. After the one-time runtime setup below, open **Start-TAP2.cmd**. Leave its console open.
2. In **Drop or open .pdb**, select a single ABodyBuilder2 Fv model with IMGT-numbered chains H and L, complete heavy atoms and no hydrogens. Use the original file. Do not rename unrelated chains to H and L.
3. In **Plots → Reference distributions → TAP-2**, open **Calculate TAP-2 from this model**. Confirm model provenance by entering the ABodyBuilder2 version or source ID. Select **Calculate TAP-2**.
4. Select a metric to inspect its reference distribution. Open **Model results → Download TAP results** before closing. The calculation stays in this session and is separate from project JSON. This local server uses a new loopback port on each start. Export any work you want to retain. Stop the server with Ctrl+C.

## One-time runtime setup

Windows x64 with Python 3.11 is the tested environment. If the optional runtime already works, skip this step. With Python 3.11 installed, run the following in PowerShell. It creates a dedicated environment and installs packages from PyPI. These commands install only the dependencies used by the model scorer. They do not install the full sequence modelling workflow.

```powershell
$runtime = Join-Path $env:LOCALAPPDATA 'AntibodyInsight\tap2\env'
py -3.11 -m venv $runtime
$python = Join-Path $runtime 'Scripts\python.exe'
& $python -m pip install --only-binary=:all: numpy==1.26.4 scipy==1.17.1 biopython==1.89 freesasa==2.2.1
& $python -m pip install --no-deps tap-developability==2.0.1
```

For a source checkout, first build Local Web with `npm ci` and `npm run build` in `web`. The launcher serves only the local build. It binds to 127.0.0.1 and does not upload models for scoring. The optional Python dependencies and their licenses are separate from the ZIP.

## Reading the results

Total CDR length counts the six IMGT CDR intervals, including insertions. PSH, PPC, PNC and SFvCSP come from the [Oxford TAP 2.0.1 surface profiler](https://github.com/oxpig/TAP/tree/v2.0.1). The result file includes the input text digest, units, conditions and runtime versions. The declared source is supplied by the user. Identifiers and model quality cannot be authenticated from the coordinates alone.

The [2024 reference cohort](https://doi.org/10.1038/s42003-023-05744-8) and the installed profiler may differ in implementation. The [upstream tests](https://github.com/oxpig/TAP/blob/ecd57bf7ab583dfe9fce1261da9cdb93ec522b55/tests/test_profilers.py) check three fixed models. This does not establish numerical identity across the entire reference cohort.
