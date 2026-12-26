# Design archive

[Current roadmap](../roadmap.md) · [Available features](../features.md)

These Japanese working papers preserve the original design discussions. Proposed behaviors may differ from the released app.

These documents were produced on 2026-12-22 by four instances of Claude Opus 4.6 (one coordinator + three independent designers A/B/C), then reviewed by Codex on 2026-12-22.

## Reading order

1. **[original-brief.md](original-brief.md)** — The prompt given to all designers
2. **[proposal-A-observation-return.md](proposal-A-observation-return.md)** — Designer A: "From handing over to coming back"
3. **[proposal-B-question-to-residue.md](proposal-B-question-to-residue.md)** — Designer B: "Question to residue in 3 seconds"
4. **[proposal-C-living-notebook.md](proposal-C-living-notebook.md)** — Designer C: "A living science notebook"
5. **[design-consensus.md](design-consensus.md)** — Coordinator's synthesis: agreements, disagreements, and final design decisions
6. **[codex-review-notes.md](codex-review-notes.md)** — Codex's implementation review notes

## Key agreements across all designers

- Keep the 4-pane structure. Don't add a 5th pane.
- Maintain scientific honesty (no auto-fill, no provenance mixing, no auto-ranking).
- Add sharing and initial-state features before depth features.
- LLM is optional — product must work without it.
- No cloud sync. Data stays local.

## Key disagreements (preserved for future reference)

- **Snapshot data inclusion:** A says state-only; B says include minimal data for self-contained sharing. Consensus: start with state-only, add data later.
- **First feature to build:** A/B say snapshots; C says temporary comparison point. Consensus: C's temporary comparison (smallest, fastest to validate).
- **LLM use case:** A says project digest; B says view navigation; C says column name inference. Consensus: B's navigation (only one that truly needs LLM).
