# THE SWARM: Development Epics

Companion to `gdd.md`. High-level stories only. The implementable stories are in `../../epics.md` (`gds-create-epics-and-stories`, 2026-11-21).

Every epic has the same shape: **Goal**, **Delivers** (the `gdd.md` sections it implements), stories, and **Done when** (testable as invariants). Each story ends with the pillar(s) it serves (P1–P4), or with *check-in loop* (the structural requirement "respect the check-in", which is not a pillar), *meta loop* or *technical*.

**Sequence:** E1 → E2 → E3 ↔ E4 (iterate) → E5 → **MVP playtest** → E9 → E6 → E7 → E10. E8 runs in parallel from E1. E9 comes from the 2026-11-22 playtest (Correct Course, `../../sprint-change-proposal-2026-11-23.md`).

---

## E1: Mobile shell and screens (MVP)

**Goal:** the game is fully playable one-handed in portrait on a phone.
**Delivers:** *Controls and Input*; the phase reveal (Pillar 2).

- Bottom tab bar with at most 5 destinations; each phase adds or changes tabs but never adds a sixth. (P2)
- Consolidate the 23 desktop panels into those destinations, following the `gds-ux` information architecture. (P2, P3)
- One primary action per screen in the thumb zone; hit targets at least 44×44 pt; tap-and-hold repeat on buy and assign controls; steppers with ×1, ×10 and ×max toggles. (P3)
- Decision events shown as a bottom sheet that pauses its own timer while the app is backgrounded. (P4)
- Desktop layout: the same screens in two or three columns. (secondary audience)

**Done when:** every Phase 1–3 action can be completed on a 360×640 touch viewport with no horizontal scrolling and no hover-only information, and no phase shows more than 5 tabs.

## E2: Offline and check-in (MVP)

**Goal:** every return shows a summary of the time away, and the game it returns to offers at least one decision worth making.
**Delivers:** *Economy and Resources* (offline progress decision: 12 h cap, efficiency, the 60 s short-gap rule, summary, in-session pause, no web notifications); the offline efficiency chain in *Meta-Progression*; the check-in loop in *Core Gameplay Loop*.

- Replace the two baseline offline caps (4 h and 8 h) with a single 12 h cap that upgrades can raise to 24 h. (check-in loop)
- Short gaps: time away under 60 s counts at full efficiency and opens no summary; from 60 s on, it is offline time at the offline efficiency. Applies to a return from the background and to a cold load. (check-in loop)
- Offline efficiency chain: base 50%; 50% → 75% through Phase 2–3 research (wiped on prestige, re-bought each run); 75% → 100% and the 12 h → 24 h cap raise through Legacy upgrades (kept on prestige). Replaces Temporal Resonance / Chrono Synchronization and migrates saves that own them. (check-in loop, technical)
- Return summary sheet: elapsed time, efficiency, resources gained and lost, and whether the cap was reached. It reports only the absence and suggests no next move (owner, 2026-11-22, PR #439). (check-in loop)
- Offline starvation floor: offline starvation never drops workers below 50% of their pre-absence count. (check-in loop; softens P4 offline)
- Pause is in-session only: PAUSE stops the simulation; hiding or closing the app ends the pause, and the time away counts as normal offline time. A pause is never saved. (check-in loop)
- No notifications in the web build. Local notifications are left to a later store build and nothing may depend on them. (check-in loop, technical)

**Done when:** a 12 h absence resolves in under 500 ms on resume; offline gains are integers and never exceed what the capped duration would produce at the current efficiency; workers never fall below the starvation floor; no decision event is generated offline; a gap under 60 s is simulated at full efficiency and opens no summary; a hidden or reloaded app is never paused on return; and every resumed state offers at least one available allocation change or affordable upgrade (the summary itself names none).

## E3: Pacing pass, phases 1–3 (MVP)

**Goal:** Phases 1–3 hit the *Difficulty Curve* targets.
**Delivers:** *Difficulty Curve*; *Number Balancing*; the Phase 2 basic-resource rule in *Economy and Resources*; the Combat-mandatory decision in *Player Progression*.

- Local, privacy-respecting play telemetry: time per phase, check-in length, decisions per check-in. (P1–P4, check-in loop)
- Resolve the tick-unit ambiguity in the hatch, mature and train times. (P1)
- Make every cost an integer (fix `antimatter: 0.1`). (P1)
- Phase 2 sources for basic resources: Gather yields food plus wood, the new Forage role yields nectar, and Dig yields nest capacity plus stone. Without these, no building is buyable in the MVP. (P1, P3)
- Automated reachability check: every phase guard is reachable from that phase's own production, with no prestige. (soft-lock rule, technical)
- Tune Phases 1–3 to the *Difficulty Curve* targets (first tuned to the old targets in Story 3.11; re-tuned to the first-week targets in E9). (P2)
- Remove the Colony → Expansion alternate route so Combat is mandatory; update the E2E seeds that rely on it. (P2)

**Done when:** a simulated player following the *Session Shape* meets the real-time targets for Phases 1–3 (E9 re-checks this against the first-week gates); the reachability check passes for every guard; every resource and cost is an integer; wood, stone and nectar each increase in Phase 2 from worker roles alone; and Expansion cannot be entered without passing through Combat.

## E4: Phase depth, phases 1–3 (MVP)

**Goal:** each MVP phase meets the depth bar.
**Delivers:** the depth bar and the Combat interest bar in *Level Progression*; *Upgrade Trees*; *Automation Systems*.

- At least 3 decision events unique to each phase, firing only while the game is open. (P2, P4)
- At least 4 upgrades or buildings per phase competing for that phase's currencies, none strictly dominant. (P3, P4)
- A narrative beat on entry to each phase and one near its guard. (P2)
- A guard-progress readout in every phase. (check-in loop)
- A player-set automation target (for example, "keep N in training") for each automated verb. (P3)
- Combat interest bar: at least 3 enemy types with traits visible before battle, a battle summary explaining the result, and army size kept a trade-off by food upkeep and worker cost. (P2, P4)

**Done when:** the depth-bar checklist passes for Phases 1, 2 and 3, and Phase 3 also passes the Combat interest bar checklist.

## E5: Prestige rework (MVP)

**Goal:** a clean-run prestige model (resolves #192).
**Delivers:** *Prestige and Reset Mechanics*; the Phase Skip review in *Meta-Progression*.

- Prestige wipes everything except LP, purchased Legacy upgrades (including the offline upgrades), lifetime statistics and the victory record. (P2)
- Keep the victory record as a permanent record and achievement only; it does not skip, unlock or shortcut anything. (meta loop)
- Save migration for existing saves that carry space resources across prestige. (technical)
- Phase Skip cannot skip a phase the player has never completed. (P2)
- Production bonus based on LP earned across all runs, not LP currently held, so spending LP never lowers it. (meta loop)

**Done when:** after prestige, every resource, building, research, mutation, equipment, territory and ship is reset except what Legacy upgrades grant; LP, Legacy upgrades, lifetime statistics and the victory record are unchanged; spending LP never lowers the production bonus; Phase Skip never lands past a phase that was never completed; and saves from every shipped version migrate and load.

## E6: Expansion, the main game, and the victory (post-MVP)

**Goal:** Expansion is the main game: about 5 weeks of check-ins (weeks 2–6) that end in a real, satisfying victory (owner, 2026-11-28, decisions #64–#65).
**Delivers:** *Win/Loss Conditions* (win); *Level Types* and the depth bar in *Level Progression* for Phase 4; the Expansion row of *Difficulty Curve*; *Controls and Input* for the map.

- Pacing targets for Phases 4–6 in `pacingTargets` (`src/data/balance/pacing.ts`) and `pnpm sim` gates for them, so the rest of the epic is measured: Expansion ends in weeks 5–7, its check-ins keep gate 3's 90–120 s median with a decision in each, and no idle wall. (technical)
- The 8×8 surface map usable one-handed in portrait. (P2)
- Depth bar for Expansion, sized for a 5-week phase: enough new verbs, decisions, events and upgrades that week 5 still differs from week 2. (P2, P4)
- Resolve the tick-unit ambiguity in the per-tick territory yield (the Phase 4 counterpart of the E3 story). (P1)
- The Expansion finish condition and its ending sequence (≤ 5 min): the narrative close of the main game; it records the victory and offers both prestige and the endgame. (P2, meta loop)
- Expansion tuned to the weeks 2–6 target, including #507 (gate 3 after Story 9.18). (P2)

*Stories written by run-all-stories (decision #67): Stories 6.1–6.13 in `../../epics.md`.*

**Done when:** Phase 4 passes the depth-bar checklist; every map action works on a 360×640 touch viewport; finishing Expansion always plays the ending, records the victory and offers prestige and the endgame; and a simulated run ends Expansion in weeks 5–7 with every gate passing.

## E7: Endgame: Space and Transcendence (post-MVP)

**Goal:** players who want more get about 4 more weeks of endgame after the victory, ending in Transcendence as a replayable prestige loop (decision #66).
**Delivers:** the Space and Transcendence rows of *Level Types* and *Difficulty Curve*; the second-run target in *Prestige and Reset Mechanics*; the Legacy tree in *Meta-Progression*.

- The star map usable one-handed in portrait. (P2)
- Depth bar for Space. (P2, P4)
- Entropy tuning so dark matter remains a real trade-off; resolve the tick-unit ambiguity in the entropy rates. (P1, P4)
- Spaceship and planet flow tuned so Transcendence is reached at about week 10. (P2)
- Transcendence as a prestige loop: reaching it offers prestige with an endgame reward; it does not replay the victory. (meta loop)
- Legacy tree balanced against the target of a second run reaching the first run's furthest phase in at most 50% of the time. (meta loop)

*Stories written by run-all-stories (decision #67): Stories 7.1–7.12 in `../../epics.md` (decisions #88–#93); E8's Phase 5–6 art and sound are folded in as Story 7.11.*

**Done when:** Phase 5 passes the depth-bar checklist; every star-map action works on a 360×640 touch viewport; a simulated run reaches Transcendence at about week 10 (weeks 9–11) with no idle wall; and a simulated second run reaches the first run's furthest phase in at most 50% of the first run's time.

## E8: Art and audio pass (partly MVP)

**Goal:** each phase looks and sounds distinct and readable on a phone.
**Delivers:** *Art Style*; *Audio and Music*; *Asset Requirements*.

- Art direction from `gds-ux`; an icon set for about 20 resources and 6 buildings. The icons for Phase 1–3 resources and buildings are MVP. (P1)
- A palette for each phase, applied on phase entry. The Phase 1–3 palettes are MVP. (P2)

*MVP scope of E8:* Phase 1–3 icons and palettes, the MVP sound effects and the full countable-ant nest scene (owner decision 2026-11-21, decision log #29). The Phase 4–6 assets are post-MVP.
- MVP sound effects for tap, hatch, battle result, phase transition and decision event; muted by default on mobile and respecting the device's silent mode. (MVP; P2)
- Countable-ant visualization: the full vector nest scene (dot cloud, camera steps, wandering, starving), MVP. (P1)

**Done when:** each of the 6 phases applies its own palette on entry; every resource and building has an icon; and the MVP sound effects play on their events, start muted on mobile and stay silent in the device's silent mode.

## E9: The first week digs in (MVP)

**Goal:** the first week feels hands-on and never walls the player: session 1 runs 45–60 min with no wait wall before about 30 min, Phases 1–3 fill the first week, and check-ins settle at 90–120 s after it. The swarm grows to thousands.
**Delivers:** *Session Shape*; *Core Click/Interaction* (DIG, FEED); *Space and Food*; the rescaled goals in *Player Progression*; the first-week *Difficulty Curve*; the `pnpm sim` gates in *Success Metrics*. Source: the 2026-11-22 playtest, issues #436 and #438, the brainstorm (`_bmad-output/brainstorming-session-2026-11-22.md`).

*Batch 1, DIG core (stories written):*
- `pnpm sim` plays the first-week session shape and reports the three gates. (check-in loop, technical)
- DIG is the main button from Colony on: fixed chunks, growing rooms, stone from the dirt, diggers add to presses and dig slowly alone; a room holds several ants. (P1, P3)
- NEXT ROOM progress: a crack at the dig face and a strip with a bar, time left and presses left. (P3)
- FEED: tap the brood to speed larvae, only while a room is free. (P3)
- Auto-dig, bought, hands digging to the diggers. (P3)
- The nest scene shows only dug rooms (no 2× crop), with a quick room-opening animation; the NEST wrapper is reworked for the digging loop. (P1, P2)
- Dig feel: crunch, small shake, dirt puff, breakthrough vibration where supported (sound fallback on iPhone). (P3)
- Tune batch 1: capacity rebalance and rescaled Phase 1–2 goals until gate 1 passes. (P2)

*Resource sheet (from #437, stories written):* the sheet answers "am I okay?" first (verdict line, runway, since-last-look), shows where food comes from and goes (food block, one-off spends, `ONE GATHERER FEEDS 4.`, food cost on controls that add eaters), and reads on a phone (two lines per resource, caps only where they exist, slow rates per minute). (P1, P4)

*Batch 2, space and food (stories after batch 1):* crowding replaces `workerEfficiency`; starvation that shrinks to fit, with its warning and the 20% offline cap in the same release; a food storage limit; room jobs (Pantry, Larder, Gallery); rescaled Phase 3+ goals and the tuning for gates 2 and 3. (P1, P4)

*Batch 3, flavour (stories written by run-all-stories, Stories 9.19–9.28):* a nest close-up (full-screen nest view), intruders (seeded randomness), finds, rhythm bonus, milestone pull-out, first-time event lines as the tutorial, sharper mandibles, reinforced rooms, a starvation-order building. (P2, P3, P4)

**Done when:** a player who never taps still gets rooms; the pacing report shows gate 1 passing after batch 1 and gates 2 and 3 passing after batch 2; starvation never kills the queen, eggs or larvae and never takes more than 20% of the eaters while away; crowding and starvation give the same result for any step length; and the reachability check passes for every guard.

## E10: Every check-in lands, and the second run is faster (post-MVP)

From #570 and #596 (owner, 2026-11-29, decision #94; stories written by run-all-stories, Stories 10.1–10.6). Design from the `bmad-party-mode` roundtable (`../../sprint-change-proposal-2026-11-29-epic-10.md` §3).

- Forays: a pool of charges that refills while away (capped), spent on short trips from claimed land and, from Space on, to near space; where sets the loot, party size trades loot for risk, one out at a time. (P3, P4)
- Three one-off Legacy nodes, one per limit that held the second run back: Deep Stores (food limit), Old Borders (claim-cost growth), Star Charts (Space loot). (P2)
- The simulated player's claim reserve never exceeds what the store can hold. (measurement)

**Done when:** after week 1, the median check-in is 90–120 s in Expansion and Space with a p90 of at most 3 min, every one with a decision; a second run reaches the first run's furthest phase in at most half the time; and every earlier gate and phase window still passes.

## E11: Scouting lasts into Expansion's later weeks (post-MVP)

From #561 (owner, 2026-11-29, decision #103; stories written by run-all-stories, Stories 11.1–11.6), with what main still lacked of #436 and #437. Design from the `bmad-party-mode` roundtable (`../../sprint-change-proposal-2026-11-29-epic-11.md` §3).

- Survey depth: a good trip adds one survey point to its target, and far ground needs several to come out of the fog; the rival nest's trail makes it one shallower. Expeditions no longer reveal their target's ring; claims still do. (P2, P3)
- A `pnpm sim` gate on the day the last tile is revealed: days 22–42, and within Expansion. (measurement)
- The resource sheet warns before trouble (food in three steps, `NEST FULL IN`, food price tags where eaters are added); an intruder can be chased out by hand for a small seeded reward. (P1, P3, P4)

**Done when:** the last hidden tile falls on days 22–42 and within Expansion on seeds 1–4, and every earlier gate and phase window still passes.

