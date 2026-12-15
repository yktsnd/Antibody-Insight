# Antibody Insight: public product requirements

## Purpose

Antibody Insight is a workspace for reviewing existing antibody records. Start with a difference in a plot, locate the candidate and chain, inspect its sequence and mapped residue, then return to the same comparison. Keep the record’s units, conditions and source available throughout.

This document describes observable product behavior. It is not an experimental protocol, a design or ranking service, or a claim that a displayed residue caused a measured difference.

## Product requirements

| ID | Requirement |
| --- | --- |
| UI-01 | Keep **Antibodies**, **Plots**, **Sequences**, and **Structures** in one workspace. Frequent actions belong next to their result; show units and active identities in the main view and place provenance and less frequent controls in detail views. Keep selection visible without depending on color alone. Support keyboard use and pane resizing. |
| ID-01 | Use stable project identifiers for candidates and components. Import review must show the assigned candidate and molecule type; do not merge distinct full labels or guess an ambiguous type. A failed import or open must leave the current project unchanged. |
| ID-02 | Candidate, table and plot selection resolve through the same identity rules. An explicit component takes precedence; otherwise retain a unique counterpart where possible and ask the reader to choose when there is more than one. Do not silently change the comparison’s scope or substitute a different structure for an unbound component. |
| SQ-01 | Distinguish registered sequence positions, numbering labels and structure author coordinates, including insertion codes. Show aligned gaps and unavailable positions explicitly. Only follow a residue link where correspondence is established. |
| SQ-02 | Show the numbered region and the selected position together. When a numbered region maps to observed coordinates, show its coverage and distinguish the highlighted region from the active residue. Do not invent missing atoms, coordinates or correspondences. |
| DA-01 | Keep observations, supplied summaries and computed reference values distinct, with units, conditions and source. Preserve zero as a value. Missing, ambiguous or incomparable rows must not become zero, gain incompatible comparisons, or acquire unknown error bars or sample sizes. |
| DA-02 | State what a plot counts: readings, candidate summaries, or reference members. Show the axis name and unit, any exclusions, and whether values are individual or summarized. Opening a source detail or returning from a selected candidate must not silently change the series or axes. |
| RF-01 | Match a reference’s metric, unit, value type, applicable region and method conditions before assigning a percentile or category. If unequal conditions are explicitly shown, show those values without comparable ranks. Retain the selected reference version. If the matching package is unavailable, show that explicitly and do not silently substitute another. A percentile describes position in a specified cohort, not clinical risk. |
| PR-01 | The desktop keeps authorized imported records and their source context in a local `.ais` file. A separately installed reference package is not part of that file. On reopen, restore valid selections and comparison context. Bookmarks restore the observation without replacing newer project notes. Displayed identifiers, positions, values and units must agree before and after reopening. |
| PR-02 | Keep browser data and its view state separate from the desktop file format. A browser reload may restore a view only to the same dataset when storage is available. Do not apply stale selections to modified data; explicit data import may open its defaults. Provide a distinct data export path. |
| QA-01 | Use documented, licensed public records or synthetic fixtures for distributed examples and tests. Preserve attribution and provenance, and report which platform and artifact were actually verified. Source rendering, native desktop behavior, packaged builds, and researcher acceptance are distinct claims. |

## Acceptance evidence to capture

- **Follow one target:** select a plotted reading and identify its candidate, intended component, sequence position and mapped structure, then return to the same plot context. Exercise explicit and ambiguous component selection and a missing coordinate. Use [selection tests](../../tests/selection_replay.py) and [Web selection checks](../../web/src/domain/candidateSelection.checks.ts).
- **Check value meaning:** verify a zero, a missing value, an individual reading and a supplied summary, including printed units, conditions and source. Check candidate counts and exclusions across table, plot and export. See the [measurement replay](../../tests/measurement_replay.py) and [unit checks](../../tests/test_measurements.py).
- **Check reference integrity:** compare matching and mismatched conditions, then remove and restore the chosen reference version. A mismatch may expose its value only after explicit opt-in and must not show a rank. See the [reference replay](../../tests/reference_replay.py).
- **Reopen, don’t reconstruct:** save an observation with component, residue, selected values, plot range and visible layout. Reopen the project and compare them. Restore a bookmark without reverting a later note. See the [workspace replay](../../tests/workspace_replay.py) and [recovery replay](../../tests/recovery_replay.py).
- **Verify the delivery environment:** record the artifact, platform, fixture attribution, result and limits for each check. The [Linux source and browser evidence](../evidence/linux/selection-and-reference-source-20261215.json) covers specific paths, not a blanket claim about the current Windows package, native dialogs, multi-monitor use, or researcher acceptance.

The [desktop guide](../desktop-guide.md) describes how to run the app and its checks. The [project README](../../README.md) distinguishes the desktop and browser entry points.
