# Third-party components

The desktop application uses pywebview with Microsoft Edge WebView2 on Windows, Biopython for biological file parsing, openpyxl and defusedxml for workbooks, and SQLite via Python for project storage. Python packages are pinned in requirements.txt. Their distributions include their own license information. WebView2 is an operating environment installed separately.

The local 3Dmol.js 3.0.0 and Plotly.js basic 4.3.0 builds are from the npm distributions `3dmol` and `plotly.js-basic-dist-min`. The distributed JavaScript files were extracted unchanged. Their licenses accompany the files in `antibody_insight/ui/vendor/`. The example coordinates, short sequences and example observations are synthetic software fixtures.

Commercial distribution review covering all transitive runtime components is pending. No reference database is bundled.
