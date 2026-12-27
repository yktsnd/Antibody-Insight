# Development and verification

[Full engineering log in Japanese](docs/ja/DEVELOPMENT.md) · [Acceptance requirements](docs/requirements/Product_Requirements_Public.md) · [Evidence archive](docs/evidence/) · [Design decisions](docs/future/README.md)

## December 27, 2026 · Web review

Measurement import, Library preview, PDB correspondence, observation exports and reference plots. See the [feature guide](docs/features.md) for input semantics and existing-project checks.

## December 26, 2026 · Explore antibodies

The [feature guide](docs/features.md) maps 45 tasks to the controls in each edition. The new film follows real selections in the Web application. The six README editions, both feature guides and the roadmap were rendered locally in Edge at 390 and 1050 CSS pixels. TypeScript and 68 Web tests passed. Windows now bundles the editable Web UI in WebView2 and keeps the existing desktop project tools. Automated checks and researcher acceptance are tracked separately.

## December 24, 2026 · Archive viewer and product references

Public structure links open the linked workspace. The [catalog](web/THIRD_PARTY.md#antibody-product-catalog) separates regulatory records, matched component structures and calculated reference values. Typecheck, public build and 55 Web tests passed. Edge checks at 1280 and 390 CSS pixels covered US, EU and Japanese searches, 2OSL and 1MLC, the 1HIL/1DBJ overlay and VH pI against 110 reference domains. These checks do not constitute user evaluation or verify worldwide product coverage.

## December 24, 2026 · Public previews

The [public Web demo](https://yktsnd.github.io/Antibody-Insight/) serves bundled examples only. Edge checks at 390 and 1280 pixels covered the gallery, a local-workspace URL, 1IGT and TAP-2. Residue selection worked in all ten examples at 390 pixels. All six README editions were checked at 390 and 1050 pixels. The application interface remains in English.

For the [Windows preview](https://github.com/yktsnd/Antibody-Insight/releases/tag/v2026.12.24), the Python suite passed 418 tests. The extracted ZIP passed CRC validation for 1,398 files. All seven executable icon resources matched the new ICO. The unsigned x64 executable saved and reopened a project on Windows 11 with WebView2 159.0.4402.78. This build excludes codon reference profiles pending redistribution review. See the [desktop guide](docs/desktop-guide.md) for the public build switch.

## December 24, 2026 · Project introduction

The English, Japanese and Spanish introductions use the same Web comparison. The film opens with an animated Cα trace of 1IGT, then switches to the C098 and C099 example in the local Web app. The soundtrack is original. The 3D rotation illustrates a change of viewpoint.

TypeScript, the Web build and 51 domain tests passed. A local Edge replay opened a project and its saved view together, verified the selected residue and restored the comparison after reload. The Web and Windows source trees include the new icon. The previously tested Windows package predates the branding update.

## December 23, 2026 · Project handoff

At `15af533`, a received Web project opens in separate browser storage. The sender's view is applied only when project, reference and structure checks pass. Earlier verification covered 417 Python tests, 51 Web tests, 35 browser checks, a Windows source handoff, an executable restart and an archive comparison. See the [dated record](docs/ja/DEVELOPMENT.md) for scope and limitations.

These checks cover implementation behavior. First use by researchers and third-party redistribution review remain independent questions.

## Reproduce

Follow the [setup guide](docs/workbench.md#run-locally). From the repository root on Windows, use Python 3.12 with `requirements-dev.txt` installed in `.venv`.

```powershell
.\.venv\Scripts\python.exe -B tests/run_suite.py
cd web
npm ci
npm run lint
npm run build
npx tsx --test src/domain/webviewEngine.test.ts
```

Keep the detailed record in [Japanese](docs/ja/DEVELOPMENT.md). Summarize changes to user-facing behavior and verification scope here.

## 2026-12-27 · Follow-up review

The local editor can reconcile earlier CSV mappings in a reviewed copy. Reference plots now share controls between registered sequences and coordinate inspections. The comparison viewer offers whole structures and selected chains. See the [Japanese development record](docs/ja/DEVELOPMENT.md) for the verification scope and remaining limits.

## 2026-12-27 · External records and plot context

A measurement in another context now has a separate count from a missing record. Plots keep source URLs intact. The CSV importer rejects malformed quotes, reports record and field information, and preserves valid zeros. A reference chart explains the difference between an inclusive rank and an interval cutoff. See [verification cases](docs/ja/record-review-20261227.md).
