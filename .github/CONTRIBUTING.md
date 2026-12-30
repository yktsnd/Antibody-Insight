# Contributing to Antibody Insight

For help using the app, start with the [guides](../docs/README.md). For bugs, report your browser or Windows version, steps, expected result and actual result. Use public or synthetic examples. Keep confidential data out of reports, screenshots and pull requests.

## Opening a pull request

Keep the change focused. Describe the workflow, give a reproducible example and list the checks you ran. For a calculation, include a reference value, units, numbering convention and how missing data are handled. For a UI change, show the result at the affected screen size.

- **Web** · From `web/` with Node 24, run `npm ci`, `npm run lint`, `npm run build` and `npx tsx --test src/domain/webviewEngine.test.ts`.
- **Windows** · From the repository root, use a Python 3.12 virtual environment with `requirements-dev.txt`. Run `python -B tests/run_suite.py`. See the [desktop guide](../docs/desktop-guide.md) for source and package checks.
- **Documentation** · Check relative links and translated guides. Tell reviewers which instructions you tried.

The optional [browser replay fixtures](../web/scripts/replay-fixtures.md) are only needed for targeted regression checks.
