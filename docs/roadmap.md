# Roadmap

[Available today](features.md) · [Suggest a workflow](https://github.com/yktsnd/Antibody-Insight/issues/new)

These are our current priorities for testing with researchers. Feedback will guide the order and timing. Both Web and Windows remain free.

## 1. See which measurements went into a plot

A table shows 13 AU for an antibody, but the plot has no bar for it. Was the sample never measured, or was it measured under a different condition?

The [measurement source rows](features.md#compare-measurements) already show why a reading was included or excluded. We want to make that distinction clear while reading the table and plot together.

- Show which assay condition the plot uses and show whether a missing bar means a different condition or no measurement.
- Make it clear how many readings went into a mean and whether the error bars show SD or SEM. Distinguish a reported summary from a mean calculated from individual readings.
- Check that changing conditions keeps the same antibody selected, even when two entries share a name. Follow the selection back to its sequence and structure.

## 2. Keep the main window in view (Windows)

When you select a residue in a separate Sequences window, the main window should stay on the tab you were using. We’ll check that the position stays in sync in both directions, including after reopening a Library comparison and docking the window again.

## 3. Make saving and resuming clearer on the Web

On a narrow screen, you should be able to tell when a project has been saved in the browser and what you can recover. We’ll test whether you can return to the same candidate, residue and tab after a reload, and clarify when to save a project file or a separate view.

## Further checks

- Verify the source sequences and dataset versions when reference values differ for the same antibody name.
- Ask two researchers to exchange a saved view and return a second observation without a walkthrough.
- Check whether users can distinguish missing coordinates, ambiguous alignments and unavailable metrics, and trace a residue back to its annotated DNA interval.
