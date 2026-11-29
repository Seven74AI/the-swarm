# Sprint Change Proposal: Epic 7 (Endgame: Space and Transcendence)

**Date:** 2026-11-29 · **Mode:** batch, unattended (run-all-stories, decision #67) · **Scope:** moderate (new stories, no replan)

## 1. Issue summary

Every Epic 6 story (6.1–6.13) is built. `run-all-stories.md` (*Planning the rest*) plans Epic 7 last. `epics.md` held only a placeholder for it. This proposal turns that placeholder into stories. The one binding rule is the GDD *Difficulty Curve*: Expansion ends in weeks 5–7, Space ends when Transcendence opens, and Transcendence is reached in weeks 9–11 (target week 10). Epic 8's Phase 5–6 icons, palettes and sounds are folded in.

## 2. Impact analysis

- **Fold-in of #64–#66.** Already done by the batch 3 proposal and Epic 6. Story 6.9 moved the victory to Expansion, so `SPACE_TO_TRANSCENDENCE` records no victory. Nothing stale remains for Epic 7 beyond the placeholder.
- **Epic 7.** Twelve stories (7.1–7.12), built in order. FR49–FR53 (Phase 5), UX-DR45 (star map, entropy meter) and UX-DR46 are now covered by named stories in the coverage map.
- **Code found by the check (§6).**
  - Two fleets exist: the colony ship and the legacy `state.spaceships`, which no UI drives (Story 7.2).
  - Probes launch, but nothing resolves them (Story 7.2).
  - Entropy's thresholds are descriptions only (Story 7.4).
  - The four STARS panels and `refusal.ts` are the whole legacy-panel list (Story 7.3).
- **Architecture.** No new primitive needs an ADR before building:
  - Story 7.3 follows ADR 0004 and the MAP pattern (`TILE_ACTIONS`).
  - Story 7.8 adds an overlay kind under ADR 0014.
  - Story 7.11 follows ADRs 0042–0044.
  - Story 7.9's `transcendences` count is a field of the prestige record (decision #91), with a numbered migration.
- **Pacing.** Expansion's misses from Story 6.13 (#570: gate 3 at 30–45 s, idle-slot stretch 2 against ≤1) stay with that issue. Epic 7 must keep gates 1 and 2 and Expansion's days 29–49.

## 3. Recommended approach

Direct adjustment, in the shape of Epic 6:

1. Measure first (7.1).
2. Build the loop (7.2–7.6).
3. Build the finish (7.7–7.9).
4. Build the meta loop (7.10).
5. Add the look (7.11).
6. Tune last (7.12).

Effort: twelve story PRs. Risk: the second-run target (7.10) depends on the sim's prestige policy, and tuning the endgame may push back on Expansion's window. Stories 7.10 and 7.12 both re-check gates 1 and 2 and Expansion's days.

## 4. Detailed change proposals

- `epics.md`:
  - The Epic List entry for Epic 7 is rewritten.
  - The placeholder section is replaced by Stories 7.1–7.12 and *Done when (Epic 7)*.
  - The FR49–FR53 coverage lines name their stories.
- GDD `epics.md`: E7 now notes its stories.
- GDD `decision-log.md`: decisions #88–#93.

## 5. Implementation handoff

Moderate. After this PR merges, the run-all-stories session files Stories 7.1–7.12 as `ready-for-agent` issues, in build order. It then builds them through the issue → PR → CI flow. Success: every Epic 7 issue is closed, and the Story 7.12 sim run reaches Transcendence on days 57–77.

## 6. Readiness check (2026-11-29)

`gds-check-implementation-readiness` on Epic 7, run against the code: **READY**.

**Alignment.**
- Every story names the FRs and UX-DRs it covers.
- Each one-handed story names its viewport.
- Each balance story names the `pnpm sim` gates it keeps and asks for before and after verdicts.
- The critical moment in 7.12 (entropy above 75%) has a lower and an upper bound.

**Code facts the stories rely on, verified on `main` (4ad5617).**
- `SPACE_TO_TRANSCENDENCE` keeps void crystals, antimatter and dark matter (`transitions.ts`).
- `launchProbe` exists, and `processTick` runs only `tickProbeSwarm`: no probe ever resolves.
- `EntropySystem`'s thresholds carry descriptions only, and the dampener multiplies the rate. Neither has a card.
- `LEGACY_PANELS` in `tests/arch/architecture.test.ts` lists exactly `SpaceshipPanel`, `ExplorationPanel`, `CosmicPanel`, `StarmapPanel` and `refusal.ts`.
- `state.spaceships` is selected (`selectSpaceships`) but drives no view.

**No forward dependencies.** Each story uses only what earlier stories or the code provide. Story 7.7's values come from 7.12, and its test asserts only the shape of the guard.
