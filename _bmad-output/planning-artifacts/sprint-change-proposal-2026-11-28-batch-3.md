# Sprint Change Proposal: Epic 9 batch 3 (flavour) and the #64–#67 fold-in

**Date:** 2026-11-28 · **Mode:** batch, unattended (run-all-stories, decision #67) · **Scope:** moderate (new stories, no replan)

## 1. Issue summary

Batch 2 of Epic 9 (Stories 9.13–9.18) has shipped and every story issue is closed. `run-all-stories.md` (*Planning the rest*) now plans Epic 9 batch 3, the flavour list in `epics.md`, before Epics 6 and 7. This is the first epic of that plan, so the correct course also checks that decisions #64–#66 (Expansion is the main game, the victory moves to its end, Space and Transcendence become a 4-week endgame) reached every artifact they touch.

## 2. Impact analysis

- **Fold-in of #64–#66.** The GDD's *Win/Loss Conditions*, *Difficulty Curve* and E6/E7 were updated by PR #519. Still stale: `epics.md` FR33 (win = Transcendence), FR51 (the ending at Transcendence), FR53 (old Weeks 2–3 targets), FR54 (first victory in about 4 weeks), the FR coverage map rows for FR33 and FR51, and GDD assumption 5. All fixed in this PR. The code still sets `victoryAchieved` at Transcendence (`src/phases/transitions.ts`); moving it is Epic 6's work, not this plan's.
- **Epic 9.** Batch 3 becomes ten stories (9.19–9.28) with new FR67–FR71 and UX-DR52. No earlier story changes.
- **Architecture.** No new primitive needs an ADR before building. Stories 9.23 (intruders in state) and 9.27 (close-up overlay) follow ADR 0019 and ADR 0014; the builder records an ADR if one turns out to be needed.
- **Pacing.** Batch 3 must keep gates 1 and 2 and the batch 2 bounds, and leave gate 3 no worse. Gate 3 (#507) stays with Epic 6's first tuning story.

## 3. Recommended approach

Direct adjustment: add the batch 3 stories in the shape of Epic 9's, build them in order, and finish with a tuning story that checks the gates. Effort: ten story PRs. Risk: gate 1's margin (Story 9.18 left it at 1m 40s against 2m); Story 9.28 asks for at least 15 s of margin.

## 4. Detailed change proposals

- `epics.md`: FR33, FR51, FR53, FR54 reworded to #64–#66; FR67–FR71 and UX-DR52 added; coverage map updated; Epic 9's summary and intro updated; the batch 3 list replaced by Stories 9.19–9.28.
- GDD `gdd.md`: assumption 5 restated (the endgame split is the open part).
- GDD `epics.md`: E9 batch 3 marked as written.
- GDD `decision-log.md`: decisions #68–#78.

## 5. Implementation handoff

Moderate: after this PR merges, the run-all-stories session files Stories 9.19–9.28 as `ready-for-agent` issues in build order and builds them through the issue → PR → CI flow. Success: every batch 3 issue is closed and the Story 9.28 sim run passes its gates.
