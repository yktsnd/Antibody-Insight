# Antibody Insight development rules

Read the [public requirements](docs/requirements/Product_Requirements_Public.md), [goal](GOAL.md), [design specification](docs/design/DESIGN_SPEC.ja.md) and [development record](DEVELOPMENT.md), including the [Japanese log](docs/ja/DEVELOPMENT.md), at startup. Before changing implementation, map relevant requirements and acceptance criteria to existing measurements.

Prioritize researchers' ability to follow the same target across Antibodies, Sequences, Structures and Plots and make their own judgments. Preserve intake, observation, verification and export in the base product. Design, Advanced Analytics and AI Integration extend the same product. Do not use phases to reduce requirements. Deliver the product in English. Manage and report development in Japanese.

Before changes, document requirement and acceptance mappings, operations, inputs, outputs, targets, normal cases and boundary cases. Prefer existing libraries for scientific calculations and rendering. Check targets, coordinates, units, missing data and sources against independent values. Keep research material on the device. Confirm changes to agreed requirements, scientific meaning or license categories, external sharing and destructive operations with the requester. Run the software, inspect the GUI and iterate on each change. Record evidence and remaining issues. Resume from the latest measurements and limit completion claims to verified acceptance criteria and environments.

Install `requirements-dev.txt` in a Windows Python 3.12 virtual environment. For routine UI checks run `.\start.ps1` from source. Use source for routine GUI replays too. Only for distribution checks, build the executable and ZIP with `.\build.ps1` and pass `--executable dist/AntibodyInsight/AntibodyInsight.exe` to the replay script. Run regressions with `.\.venv\Scripts\python.exe -B .\tests\run_suite.py`, which uses a temporary basetemp and leaves no bytecode or pytest cache.

Within `antibody_insight/`, desktop.py handles local files, project.py handles SQLite storage and aggregation, imports.py, alignment.py and structures.py process scientific data, and ui/ renders the four panes. Put English input examples in examples/, verification procedures in tests/ and measurements in docs/evidence/.

Keep JSON results for regular GUI replays. Pass `--evidence` to desktop_replay.py and public_maturation_reference_replay.py only when collecting acceptance evidence. If other replays save images by default, use temporary output and retain only failure diagnostics and required acceptance images. Ensure 256 MiB free for replays and 1 GiB for builds in both temporary and working locations. Keep one current extracted app and ZIP in dist/. Preserve existing acceptance evidence and research material.

Create a dedicated temporary folder for each GUI test, close child processes and clean up afterward. If files remain, record their paths and sizes, fix the cause and rerun. Measure drive free space separately from the footprint of test files.

[Japanese rules](docs/ja/agent-guide.md)
