---
stepsCompleted: [1, 2, 3, 4]
inputDocuments:
  - _bmad-output/planning-artifacts/gdds/gdd-the-swarm-2026-11-20/gdd.md
  - _bmad-output/planning-artifacts/gdds/gdd-the-swarm-2026-11-20/epics.md
  - _bmad-output/planning-artifacts/gdds/gdd-the-swarm-2026-11-20/decision-log.md
  - _bmad-output/planning-artifacts/architecture/architecture-the-swarm-2026-11-20/game-architecture.md
  - docs/decisions/0001-single-state-signal-with-selectors.md
  - docs/decisions/0002-visible-only-simulation-and-resume.md
  - docs/decisions/0003-phase-conditions-and-continue.md
  - docs/decisions/0004-preact-ui-and-pwa-distribution.md
  - docs/decisions/0005-seeded-prng-in-state.md
  - _bmad-output/planning-artifacts/ux-designs/ux-the-swarm-2026-11-20/DESIGN.md
  - _bmad-output/planning-artifacts/ux-designs/ux-the-swarm-2026-11-20/EXPERIENCE.md
  - _bmad-output/planning-artifacts/sprint-change-proposal-2026-11-21.md
  - _bmad-output/planning-artifacts/sprint-change-proposal-2026-11-23.md
scope: "MVP stories (E1–E5, the MVP part of E8, and E9 batch 1); E6 and E7 stay epic stubs"
baseline_code: "Seven74AI/the-swarm main @ 1a79c18"
---

# the-swarm - Epic Breakdown

## Overview

This document provides the complete epic and story breakdown for the-swarm, decomposing the requirements from the GDD, UX Design if it exists, and Architecture requirements into implementable stories.

**Every story is written to be implemented unattended by an agent** (owner decision, 2026-11-21). Where a story needs new content or tuning (new events, upgrades, narrative lines, balance values), the agent designs it inside the story's constraints, and the PR description and story file record what was added and why. No story waits on a human design pass.

Each story becomes one `needs-triage` GitHub issue (CLAUDE.md → *Planning with BMAD*). Story status lives in GitHub, not here. Source code stays authoritative for current behaviour; phase guards live only in `src/phases/transitions.ts`.

## Requirements Inventory

### Functional Requirements

*From the GDD. MVP = Phases 1–3. Items tagged (post-MVP) are kept for coverage and map to the E6/E7 stubs.*

FR1: Tapping the queen lays eggs: 1 egg per tap plus 1 per Click Power level. Click Power (paid in food, cost rising per level) is the only egg-tap upgrade. From Colony on, DIG takes LAY EGG's place as the main button (FR55).
FR2: Population moves through physical pipelines, egg → larva → worker. Every pipeline exit feeds the next pipeline's count.
FR3: Workers can be assigned to six roles: Gather (food plus wood), Forage (new: nectar), Tend (hatch-rate bonus), Dig (adds to every DIG press and digs slowly on its own, FR55), Guard, Research. Unassigned workers produce at half the gather rate.
FR4: Workers cost food upkeep (baseline workers / 2). Starvation stops growth and shrinks the workforce but never wipes the colony (no hard loss). Batch 2 makes the shrink real (FR61).
FR5: Nest capacity (rooms dug plus Warehouse effect) is a hard cap on workers: larvae wait in the brood when it is full (owner, 2026-11-23).
FR6: Worker efficiency decays above 500 workers (baseline `1 / (1 + 0.0005 × (workers − 500))`). Replaced by crowding in batch 2 (FR60).
FR7: Six buildings (Barracks, Walls, Warehouse, Silk Weaving, Chitin Armory, Venom Lab) can be built and upgraded; cost grows exponentially and effects are soft-capped above Lv.5. The Buildings tree unlocks in Phase 2, combat buildings in Phase 3.
FR8: Combat soldiers cost food plus one worker, train through a pipeline and auto-battle escalating enemies (sub-linear scaling, bounded rounds). A battle ends in victory, defeat or draw.
FR9: Weapons and armor can be upgraded Lv.1–5 in Phase 3.
FR10: Six mutations (Efficient Gatherers, Swift Soldiers, Accelerated Hatching, Tough Shells, Potent Venom, Reinforced Mandibles) are bought with silk, chitin and venom.
FR11: Silk, chitin and venom drop only from battle wins.
FR12: Combat interest bar: at least 3 enemy types, each showing a type and trait before battle, that reward different soldier, equipment or mutation choices; every battle ends with a summary naming its cause; food upkeep and worker cost keep army size a trade-off, so "train the maximum and wait" is not always best.
FR13: Decision events offer 2 choices with visible cost or risk, spawn every 2–3 min of foreground play only while the game is open, never generate or queue offline, and each has an ignore policy (free, costly or unavoidable).
FR14: Each MVP phase (1–3) has at least 3 decision events unique to it.
FR15: Research runs in chains (automation tree from Phase 2, space tree from Phase 4–5); cancelling refunds 50%.
FR16: A verb can be automated once performed manually N times (assumption: 10) or once the next phase is reached; each automated verb has a player-set target and an on/off toggle; offline progress runs the same targets and never decides for the player.
FR17: Phases are strictly sequential and guarded by conditions in `transitions.ts`. The Colony → Expansion alternate route is removed, so Combat is mandatory.
FR18: The phase changes only when the player taps CONTINUE; a met goal stays met (latched) until then, even if numbers dip.
FR19: Depth bar per MVP phase: at least 4 upgrades or buildings competing for that phase's currencies with none strictly dominant, one narrative beat on entry and one near the guard, and a guard-progress readout.
FR20: Offline progress uses one cap: 12 h base, raised to 24 h by Legacy upgrades.
FR21: Offline efficiency chain: base 50%; Phase 2–3 research raises it to 75% (wiped on prestige); a Legacy upgrade raises it to 100% (kept). This replaces Temporal Resonance / Chrono Synchronization, and saves that own them migrate.
FR22: Time away under 60 s counts at full efficiency and opens no summary; 60 s or more is offline time. The rule is the same for a return from the background and a cold load.
FR23: On return after ≥ 60 s the player sees a summary: elapsed time, efficiency, resources gained and lost, and whether the cap was reached. It reports only the absence and suggests no next move (owner, 2026-11-22, PR #439).
FR24: Offline starvation never drops workers below 50% of their pre-absence count. With starvation deaths (FR61) at most 20% of the eaters can be lost while away (80% kept).
FR25: Pause is in-session only: hiding or closing the app ends it, the time away is normal offline time, and a pause is never saved.
FR26: No notifications in the web build; nothing in the game may depend on notifications.
FR27: Every check-in offers at least one decision worth making (an allocation change or an affordable upgrade) without relying on decision events. The game state carries this; the return summary does not name the decision (changed 2026-11-22, PR #439).
FR28: Prestige unlocks when Barracks, Walls and Warehouse reach Lv.5 and lifetime production passes the food, wood, stone and nectar thresholds.
FR29: Legacy Points = `floor(log10(totalFoodProduced) × phaseScore / 10)` + entropy bonus. The production bonus (+15% per LP) is based on LP earned across all runs, so spending LP never lowers it.
FR30: Prestige wipes everything except LP, purchased Legacy upgrades (including the offline upgrades), lifetime statistics and the victory record; existing saves that carry space resources across prestige migrate.
FR31: The victory record is a permanent record and achievement only; it skips, unlocks or shortcuts nothing.
FR32: Phase Skip never skips a phase the player has never completed.
FR33: Win = finish Expansion, the main game, and complete its ending (decision #65; Transcendence is a replayable prestige loop, not the win); there is no hard loss; from every reachable state the player can progress without prestige (soft-lock prohibition).
FR34: Every resource and cost is an integer (fix `darkMatterDetection: { antimatter: 0.1 }`); entropy is a 0–100 meter, not a resource; non-integer intermediates are internal only.
FR35: Numbers show in full up to 999,999, then short-scale suffixes; no scientific notation before Transcendence (refined per surface by UX-DR3).
FR36: Wood, stone and nectar are producible from worker roles in Phase 2, so the Buildings tree is buyable in the MVP.
FR37: Every resource is producible before the feature that consumes it unlocks (catch-22 rule).
FR38: Local, privacy-respecting play telemetry records time per phase, check-in length and decisions per check-in; no network.
FR39: An automated check proves every phase guard is reachable from that phase's own production, with no prestige.
FR40: Phases 1–3 are tuned to the Difficulty Curve targets (Phase 1 in 3–5 min active, Phase 2 in 20–40 min active within day 1, Phase 3 over days 2–3); the hatch, mature and train times have an unambiguous unit. Superseded by the first-week targets (FR54, FR65), tuned in Epic 9.
FR41: Each tap gives immediate visual feedback, plus haptics where available.
FR42: MVP sound effects for tap, hatch, battle result, phase transition and decision event; muted by default on mobile; respect the device's silent mode.
FR43: Each phase applies its own palette on entry (Phase 1–3 palettes are MVP); an icon exists for every resource and building (Phase 1–3 icons are MVP).
FR44: The colony is shown as countable ants (a nest cross-section that fills up).
FR45: Mobile controls: bottom tab bar with at most 5 destinations (never a sixth); one primary action per screen in the thumb zone; tap-and-hold repeats buy and assign (~8/s); steppers with ×1, ×10, ×max.
FR46: Decision events appear as a bottom sheet whose timer pauses while the app is backgrounded.
FR47: Desktop layout shows the same screens in 2–3 columns; keyboard shortcuts for the primary action and tab switching.
FR48 (post-MVP): Territory: an 8×8 fog-of-war map; scout, claim and send expeditions (max 3 active); scouts and warriors capped by Barracks level; claimed tiles yield by terrain.
FR49 (post-MVP): Spaceships (scout, cruiser, capital) explore 4 planets for space resources (max 3 active); scout ships bootstrap through 10% expedition space drops.
FR50 (post-MVP): Entropy (0–100) is raised by dark matter, erodes production, can be dampened and feeds the prestige bonus; tuned so dark matter stays a real trade-off.
FR51 (post-MVP): Finishing Expansion plays the ending sequence (≤ 5 min), records the victory and offers prestige and the endgame (decision #65); reaching Transcendence offers prestige with an endgame reward and never replays the victory (decision #66).
FR52 (post-MVP): The Legacy tree is balanced so a second run reaches the first run's furthest phase in at most 50% of the time.
FR53 (post-MVP): Phases 4–5 meet the depth bar and the weeks 2–6 (Expansion) / weeks 7–9 (Space) targets, Transcendence in weeks 9–11 (decisions #64–#66); the per-tick territory and entropy rates get an unambiguous unit.
FR54: Session shape (owner, 2026-11-22): session 1 runs 45–60 min with no wait wall before ~30 min; days 1–3 sessions of 5–15 min; check-ins taper to 90–120 s after about a week. Phases 1–3 fill the first week (Colony ends later on day 1, Combat lasts to ~day 7); Expansion, the main game, fills weeks 2–6 and ends in the first victory at about week 6; Transcendence at about week 10 (decisions #64–#66).
FR55: DIG is the main button from Colony on: one press digs one fixed chunk of the next room; each room takes more presses than the last; every chunk comes out as stone; a room holds several ants; diggers add to every press and dig slowly on their own, so a player who never taps still gets rooms.
FR56: Digging progress is visible: a crack grows at the dig face in the scene, and a NEXT ROOM strip shows a bar, the time left and the presses left.
FR57: FEED is a free tap on the brood in the scene that speeds larvae toward becoming workers, only while a room is free.
FR58: Auto-dig is bought with stone once the player has dug a few rooms by hand; from then on the diggers press DIG on their own and DIG becomes an optional boost.
FR59: The nest scene draws only the rooms dug so far, so a young nest fits a phone without zooming; each new room grows the picture with a quick opening animation (replaces the 2× camera crop).
FR60 (batch 2): Crowding replaces worker efficiency: work slows with creatures per unit of room space; workers, soldiers, eggs and larvae count (not the queen); no slowdown while the creatures fit the room space, then work falls with the overfill, never below 50% (owner, 2026-11-23); shown in the scene and the NEXT ROOM strip; a formula of the current state.
FR61 (batch 2): Starvation warns first, then kills only eaters (workers and soldiers, at random), just enough to bring food use back to production, spread over time (one death every 2–10 s, set by tuning; owner, 2026-11-23); queen, eggs and larvae never starve; at most 20% lost while away. The warning and the offline cap ship with the deaths. A formula of the current state.
FR62 (batch 2): Food has a storage limit; every dug room stores some and Larder rooms much more (owner, 2026-11-23); food past it is lost; the offline summary says when food stopped at the limit.
FR63 (batch 2): When a room opens (Colony on) the player may give it one of three jobs (Pantry, Larder, Gallery) or leave it plain; a job can be changed later for stone (owner, 2026-11-23); effects are colony-wide, counted by rooms.
FR64: The swarm reaches thousands: phase goals are rescaled to the GDD's target ranges (Phase 1–2 with batch 1, Phase 3+ with batch 2); exact guards live in `transitions.ts`.
FR65: `pnpm sim` reports three first-week gates as pass/fail (never asserted in CI): no idle gap over 2 min before 30 min of continuous play; Phase 3 lasts to about day 7; after day 7 the median check-in is 90–120 s and every check-in offers at least one decision.
FR66: The player can read at a glance whether the colony is okay and where its food comes from and goes: a verdict line with a runway, who brings food in, who eats it and what one-off spends took it (from the #437 brainstorm).
FR67 (batch 3): Two stone sinks for the DIG loop, sharper mandibles (bigger presses) and reinforced rooms (more room space before crowding), and a small rhythm bonus on the player's own DIG presses; none is ever needed to progress.
FR68 (batch 3): The nest turns things up and lets things in: finds when a room opens (seeded, added at once, never a claim) and intruders while the game is open (seeded, never offline), which guards drive out; a setback costs time, never the run.
FR69 (batch 3): A Combat building (the mess hall) lets the player choose who starves first: as they come, soldiers first or workers first.
FR70 (batch 3): The first time each new thing happens, one event line explains it (the tutorial), once per save, and the colony's 1,000- and 10,000-ant milestones get a moment of their own.
FR71 (batch 3): A full-screen nest close-up, opened from the scene, where every chamber, room group, intruder and find can be tapped; it takes over the remaining nest peeks.

### NonFunctional Requirements

NFR1: The interface gives a visual response to a tap within 100 ms, before the state write lands.
NFR2: Scrolling and transitions hold 60 FPS on the reference device (a mid-range ~2022 Android phone).
NFR3: Game outcomes are independent of frame rate and device speed.
NFR4: Offline catch-up for 12 h (24 h with upgrades) completes in under 500 ms on the reference phone (measured and reported; CI asserts a deterministic step budget, never wall-clock time).
NFR5: No processing while the app is hidden; progress is computed on return (no battery cost while closed).
NFR6: Fast first load is a quality goal with no hard target: terminal text renders first, the vector scene fades in, later launches load from cache. The download is kept small (no hard size limit).
NFR7: Portrait first, safe-area aware, minimum viewport 360×512 CSS px with a reflow floor of 320 px and 200% zoom; desktop layout from 1024 px.
NFR8: Saves are local, versioned and migrated; saves from every shipped version migrate and load or are retired explicitly; a rotating backup is kept; a save is never silently reset or overwritten by a bad state.
NFR9: Hit targets are at least 44×44 px with 8 px spacing; no information is hover-only; every tooltip has a tap equivalent.
NFR10: No network is needed to play; no accounts, cloud saves, leaderboards or multiplayer; telemetry and diagnostics stay on the device.
NFR11: No art budget: all art is vector/procedural (TSX SVG glyphs and scenes, synthesized audio); no emoji and no binary game assets.
NFR12: Zero soft-locks, enforced by a CI test.
NFR13: Every feature works within a 90–120 s phone check-in (the steady state after the first week) and keeps progressing offline ("respect the check-in").
NFR14: Banned: ads, gacha, energy timers, timed "claim" buttons, streaks, numeric badges, interstitials, and any mechanic that requires repeated tapping (DIG and FEED are first-week boosts: progress never depends on them).
NFR15: Accessibility floor: reduced motion, live regions, full keyboard operation, visible focus, hue never the only signal, measured contrast (DESIGN.md table).

### Additional Requirements

*From the architecture and ADRs 0001–0005. Brownfield: **no starter template**. Story 1 of the foundation epic is the Preact adoption, not a scaffold.*

- AR1 (Preact adoption, ADR 0004): add `preact` and `@preact/signals`; JSX in `tsconfig.json` (`"jsx": "react-jsx"`, `"jsxImportSource": "preact"`) with Vite's built-in transform (`@preact/preset-vite` only if its peer range covers Vite 8); a check that exactly one `@preact/signals-core` version is installed; one Preact root per tab container; panels migrate one at a time keeping their `data-*` / `id` selectors.
- AR2 (Time model, D1/ADR 0002): `Ticker` runs a 50 ms fixed step on rAF only while visible; on `visibilitychange`→hidden or `pagehide` force a save with `lastSeenAt` and stop; `beforeunload` is a fallback; `resume(elapsedMs)` is the only entry for cold start and return (≤ 0 → 0; < 60 s full efficiency, no summary; ≥ 60 s catch-up then summary); a visible frame gap > 1 s goes to `resume(gap)`; wall clock only for gaps, game time for everything simulated, a session clock for decision spawning.
- AR3 (One cap): `getOfflineCapMs(state)` replaces the 4 h cap (`OfflineProgression.ts`), the 8 h cap (`GameLoop.ts`) and the 1 s frame cap (`Ticker.ts`).
- AR4 (Catch-up, D2): macro-steps through the same `processTick` (initial `dt` 10 s); every system correct for any step length; offline-only rules inside catch-up (efficiency, starvation floor, no decision events, no phase commits; the latch may set); a property test compares macro-step with fine-step results; CI asserts a 24 h catch-up uses at most a fixed number of `processTick` calls (from `data/constants.ts`); `pnpm perf` reports timing on the reference phone.
- AR5 (Phase flow, D3/ADR 0003): `Transition.conditions: { id, label, current(s), target(s) }[]`, guard derived as all-met; `PhaseStateMachine` splits into pure `evaluate()` and `commit()` (only from CONTINUE); `state.phaseGoal = { phase, latched }` survives dips and saves, cleared by commit and prestige; order: remove `COLONY_TO_EXPANSION` → add conditions → split FSM → migrate E2E seeds to tap `[data-action="continue"]` (~7 E2E specs, 4 unit files assume auto-transition).
- AR6 (Persistence, D4): a `SaveStore` interface over localStorage (current key, 2-slot rotating backup); `load() → { status: 'ok' | 'recoveredFromBackup' | 'unreadable' | 'empty', state? }`; `navigator.storage.persist()` after first meaningful play; a one-time add-to-home-screen hint; export/import. Inside the save: state, `phaseGoal`, the open decision event with remaining time, the event log (last 100 lines), `lifetime.revealsSeen`, `lifetime.phasesCompleted`, PRNG state. Outside the save (own keys, survive prestige and import, not exported): settings, intro flag.
- AR7 (Migrations): one numbered step per schema change, two branches claiming one version merge into one function, never renumber; a fixture per shipped version under `tests/saves/` (v5–v7 there today, plus v1–v11 snapshots in `tests/snapshots/`) and a test that every fixture migrates to current and loads. Current save version: 13.
- AR8 (State, D5/ADR 0001): one `signal<GameState>`, one spread write per tick, user actions write between ticks; `src/state/selectors.ts` exports `computed` slices; components and effects read selectors only; delete `StateManager`, `Store`, `GameStatePool` (#186).
- AR9 (Randomness, D6/ADR 0005): a seeded 32-bit PRNG with its state in `GameState`; systems take and return it; no `Math.random` in `src/systems` or `src/sim` (11 files under `src/` use it today); UI-only randomness may.
- AR10 (UI shell, D7): a tab registry as data (`{ panelId → tab, segment?, unlockPhase }`) replacing `PHASE_PANELS` in `PhaseContent.ts`, with a test that no phase shows a sixth tab; one `SheetController` signal with a queue and priority (offline summary > decision event > battle summary > other modal > peek); modal sheets never stack, opening a modal closes any peek; an overlay layer (phase reveal, title cinematic, ending) blocks input and holds decision events.
- AR11 (Decision events, D8/N3): events are data `{ id, phases, ignorePolicy, timerMs?, ignoreLine, choices[], ignore? }` in `data/content/decisions.ts`; spawn on the session clock (≥ 2 min foreground since launch), never during an overlay or before the offline summary is dismissed, at most one open; countdown on game time; `state.decision = { open: { id, remainingMs, openedAtSessionMs } | null, nextSpawnSessionMs }` saved; reopens on resume after the summary; one pure `applyChoice(state, event, choice | 'ignore')`; catch-up skips `DecisionSystem.tick`; the countdown never runs while waiting behind another sheet.
- AR12 (Platform services, D9): `src/platform/` interfaces `Audio`, `Haptics`, `Notifications`, `Storage`, `Lifecycle`, with web implementations; `capabilities.ts` detected once at boot (features degrade, never crash); `settings.ts` one signal, own key, own version; `Notifications` has no web implementation and its toggle is hidden on web; haptics via `navigator.vibrate` or no-op, never the only feedback; platform passed in at boot (`createGame({ storage, audio, haptics, lifecycle })`).
- AR13 (PWA, D10): vite-plugin-pwa ≥ 1.3 generates manifest and service worker; precache everything; a new version activates on the next cold start and never reloads mid-session; manifest `display: "standalone"`, portrait.
- AR14 (Scene rendering, D11/N1): nest, map and star map as Preact SVG components with HTML label overlays; ≤ 50 individually animated ants, the rest one dot-cloud `<path>` per chamber; `selectNestView` (≤ 4 Hz) → pure `nestLayout` → dumb SVG; one `useSceneClock` rAF loop, stopped when hidden or under reduced motion; camera steps and cloud threshold in `data/balance/scene.ts`; no per-ant state in `GameState`; fallback to Canvas 2D if measured p95 frame time > 16 ms (`pnpm perf`, not CI).
- AR15 (Pacing harness, D12/N2): headless DOM-free `src/sim/` (`SimRunner`, `CheckInSchedule`, `PlayerPolicy`, `Probes`) using only `resume()` and `actions/`, no sim-only shortcuts; `checkReachability(phase)` gates CI with a generous ceiling (e.g. 10× target), not the target; `runPacingReport()` via `pnpm sim` (not CI); a local telemetry ring buffer exportable from settings.
- AR16 (Errors): expected outcomes return `Result` (`{ ok: false, reason }`), never throw; `GameLoop` catches per tick, discards that tick's write and logs; after 3 consecutive failed ticks the simulation pauses with an EXPORT SAVE / RELOAD sheet; errors never overwrite a good save; `EventBus` isolates listener errors and always logs them (today it silently drops them in browser builds).
- AR17 (Logging): `src/utils/log.ts` is the only `console.*` caller (11 direct calls migrate), enforced with oxlint `no-console` (lint is not in CI yet, #191); levels error/warn always, info in dev and `?debug=1`, debug dev-only; a 200-entry ring buffer; nothing logged per tick; catch-up logs one summary line.
- AR18 (Events): one typed `SwarmEvents` interface in `src/engine/events.ts` (no string index signature; ~45 names today); `snake_case` past-tense names, migrating `state:changed` and `click:egg`; events raised in a tick are queued and flushed after that tick's write; catch-up and `src/sim/` use a collecting bus; no listener writes state.
- AR19 (Config): `src/data/constants.ts`; balance in `src/data/balance/*.ts` (`as const`, one file per system); content tables in `src/data/content/*.ts` (decision events, enemy types, critical-path tables, tab registry, planets, prestige tree); tests import balance values, never re-type them; no remote config.
- AR20 (Units and integers): durations in ms with `Ms` suffix, rates `PerSec`; no ticks in balance data (resolves the tick-unit ambiguity); resources integer at rest, fractions only in pipeline `progress` / `*Remainder`; `formatInt` floors; a property test that every `state.resources` value is an integer ≥ 0 after random ticks and catch-ups.
- AR21 (Boundaries): `tests/arch/architecture.test.ts` enforces 6 import rules: game layers import no DOM/`ui`/`platform`/`debug`; `ui/` reads only selectors and writes only via `actions/`; only `engine/GameLoop` writes during a tick; `platform/` imports only types; nothing imports `debug/` except `main.tsx`; guard thresholds only in `transitions.ts`, balance only in `data/balance/`; also no `Math.random` in `systems/`/`sim/` and no `gameState.value` under `ui/`.
- AR22 (Communication): systems are modules of pure functions taking a `TickContext` (`{ rng, events, balance, dtSec }`); player intents live in `src/actions/` and return `Result`.
- AR23 (Entities and state): plain JSON-serializable data from pure factories; sequential integer IDs (`state.nextId`) or snake_case content IDs, no random IDs; discriminated unions for lifecycles (expeditions, explorations, research, battles) with game-time ms; only `commit` or prestige assigns `state.phase`; nested spreads at every changed level.
- AR24 (Debug tools): overlay (FPS, tick p50/p95, catch-up time, seed, save version), state inspector, log viewer, export diagnostics (also in Settings); toggled by backtick or 3-finger long-press in dev and `?debug=1`; cheats (`window.__swarm`: add resources, set phase, time-skip, set seed) dev-only and tree-shaken.
- AR25 (Dependency hygiene): add `pnpm audit --prod --audit-level=high` as a step inside an existing CI job (no new job key); weekly grouped Dependabot PRs for dev dependencies; runtime dependencies limited to `preact`, `@preact/signals`, `@preact/signals-core` and the PWA runtime (more needs an ADR).
- AR26 (Structure): target layout from the architecture (`engine, state, actions, systems, phases, persistence, platform, sim, data/{balance,content}, utils, debug, ui/{shell,tabs,sheets,overlays,scenes,primitives,glyphs,styles}`); `UIRoot.ts` and `ui/panels/*` are removed as each panel migrates; tests under `tests/{unit,arch,sim,perf,e2e,saves}`; unit tests build state with `makeState(overrides)`; E2E seeds with `seedSave(page, state, { introSeen: true })` before `page.goto('/')`.
- AR27 (already done, no story): `package-lock.json` is gone and Context7 is configured (`.mcp.json` plus the CLAUDE.md line). The handoff still lists the lock file as present.

### UX Design Requirements

*From DESIGN.md and EXPERIENCE.md. Visual specs and tokens in DESIGN.md are normative; mockups are illustrative.*

UX-DR1: Design tokens in `ui/styles/tokens.css`: 6 phase palettes × 7 values (`bg, raised, line, edge, dim, accent, warn`) plus `scrim`; runtime aliases (`--color-accent` …, `on-accent` = phase `bg`) rebound on phase entry; components reference aliases only; a unit test recomputes the DESIGN.md contrast table from the tokens.
UX-DR2: Typography: one shipped OFL monospace subset ("Swarm Mono", WOFF2 regular + bold, covering ASCII, box-drawing, blocks and `· − × ✓ ✗ ▲ ▼ • █ ░ ▒ ▓`) with system monospace fallback; 6 roles (display 24, title 20, value 15, body 14, aside 13, meta 12) authored in rem; nothing below 12 px; no sentence case below 13 px; text glow only ≥ 15 px; zoom never disabled.
UX-DR3: Number formatting: strip shows full digits to 9 999, then 5-character suffixes (`12.4K`, `1.24M`); elsewhere full digits with space grouping to 999 999, then suffixes; tabular figures; floor, never round up; no scientific notation before Transcendence.
UX-DR4: Character grid: `cols = floor(contentWidth / advanceWidth(body))`, target 36; at 28–35 meters shrink to `cols − 8` and two-column rows stack; below 28 box-drawing becomes 1 px CSS borders, text wraps, meters become `74 % ████····`, tables become label-over-value stacks; never clip text.
UX-DR5: Portrait skeleton: resource strip (min 56 px), phase line, goal meter, nest scene `clamp(120px, remaining, 220px)`, event lines (3, or 1 below 560 px height), pinned primary zone (64 px), tab bar (52 px); safe-area insets; primary action, tab bar and sheet actions in the bottom 40% of `100dvh`; scroll areas padded by primary zone + tab bar; `scroll-padding-bottom` so focused items are never hidden; margins 14 px, 8 px below 360 px.
UX-DR6: Responsive: 600–1023 px single column centred at 600 px; landscape never blocked, primary zone un-pins below 480 px height; desktop ≥ 1024 px: 160 px left text rail replaces the tab bar, NEST in column 1, the active tab in columns 2–3 (BUILD on first visit), each column with its own primary zone, sheets become centred dialogs (max 480 px), content max 1280 px.
UX-DR7: Resource strip: five equal cells with glyph, ≤ 4-letter label, value (≤ 5 chars) and delta (no `/s`, negatives `warn` with `−`); per-phase sets (P1 EGG LRVA WRKR FOOD; P2 FOOD WRKR WOOD STON NECT; P3+ capped or falling first); capped value `warn` with ▲; refresh ≤ 4×/s; above ~125% text scale 3 cells plus `+2 ▸`; tap opens the resource sheet; hosts the persistent `• SAVE FAILED` marker.
UX-DR8: Resource sheet: every unlocked resource with a 30 px glyph, full name, exact integer, rate (unit stated once), cap and source; `[ SETTINGS ⚙ ]` at the bottom (so settings are reachable in Phase 1). **Changed 2026-11-23 (#437):** two lines per resource (glyph, name, amount; then rate, source and a text sparkline in `dim`); a cap only where one exists, as a fill meter (no `—`); falling or capped resources first; rates under 1/s read per minute; groups by tier past about 8 rows; a new resource marked `NEW` once; a tap on a row opens its sources and spends (Stories 9.10–9.12).
UX-DR9: Tab bar: tabs revealed by phase (Phase 1 none; Colony reveals NEST · WRKR · BUILD · LOG at once; Combat adds FRONT); active tab inverse video; `•` when something on that tab became affordable since the last visit, cleared on visit; tapping the active tab scrolls to top; 4-letter names above 130% text; no numeric badges; each tab keeps scroll position and segment for the session; nothing deeper than tab → segment → sheet.
UX-DR10: FRONT segment row `WAR · MAP · STARS` that grows by phase, opens on the newest segment, remembers the last used, 44 px targets.
UX-DR11: Primary action: 1.5 px accent border, `> ` prefix, block cursor blinking 1 Hz for ≤ 5 s after input (steady under reduced motion or CRT OFF); pressed = inverse video held until release (not re-inverted per repeat); truncates the target name, never the verb; cost line moves inside as a second line when the label would wrap or height < 560 px; fires on pointer-up (drag-off cancels); hold repeats ~8/s, accelerating after 1 s.
UX-DR12: Next-action rule as a pure `getNextAction(state)` shared by NEST (after Phase 1), WRKR and the offline summary: 1 goal met → CONTINUE (Phase 6 TRANSCEND); 2 food critical → allocation fix; 3 capacity ≥ 95% → DIG or Warehouse; 4 affordable item from the phase's critical-path table (data); 5 any affordable item; 6 none → `NEXT AFFORDABLE: <item> IN ~<time>`; target locked during a hold and for 1 s after the last tap. **Changed 2026-11-23:** from Colony on NEST's primary action is DIG (CONTINUE when the goal is met), and the offline summary has no next-action button (PR #439); the rule stays for WRKR, the tab dots and the simulated player.
UX-DR13: Goal meter: `NEXT: <conditions>` read from `transitions.ts` conditions, one row per condition with `met`/`need` and ✓/✗, never naming the next phase; latched state `GOAL MET` with dipped rows reading `<now> now, reached <value> at <time>`; a condensed one-line meter (`NEXT ████······ 74%`) on other tabs.
UX-DR14: Phase change: never automatic; when the goal is met NEST gets `•` and its primary action becomes `> CONTINUE`; nothing about the next phase shows before the tap.
UX-DR15: Stepper and role row (WRKR): `[−] value [+]` 44 px brackets with a `×1 ×10 ×MAX` multiplier row; every step applies immediately; values stay within 0 and available (×MAX respects capacity; Research counts toward the assigned total); hold repeats; role rows show name, text bar, count; `[+]` disabled with `no free workers`; the upkeep readout `UPKEEP n / PRODUCTION n` with net (negative `warn` ▼) updates live.
UX-DR16: Automation target row: `KEEP [−] N [+] IN TRAINING` plus `[AUTO]` toggle (inverse when on), appears under the verb once automatable, shows `holding at N` or a `warn` reason (`food short`).
UX-DR17: Card (building, research, mutation, enemy, Click Power): only the action is tappable; title line with glyph and level change, effect line, cost line with inline glyphs and shortfall in `warn` (`needs 60 more △`); first time affordable it highlights for 2 s; BUILD header `NEXT: <item> IN ~<time>` when nothing is affordable.
UX-DR18: Click Power card: on NEST under the event lines in Phase 1 once first affordable (buying it doesn't change the primary action); in BUILD from Phase 2.
UX-DR19: Research card: `> START` runs one chain step with progress meter and time remaining; while running `CANCEL (50 % BACK)` needs hold-to-confirm and shows the refund before confirming.
UX-DR20: Button states: secondary action (dim, no border, ≥ 44 px); disabled (dim label, 1 px dashed `edge` border, reason on the cost line, no opacity fade); focus indicator (2 px accent outline, 2 px offset, no reliance on glow).
UX-DR21: Hold-to-confirm primitive for prestige, research cancel and save import: a square ring of block cells fills over the hold (1 s default, adjustable); releasing early drains it; two-tap mode arms for 5 s with `> TAP AGAIN TO …` in inverse; holding Enter or Space works on keyboard.
UX-DR22: Sheets: modal bottom sheet (raised, accent top rule, handle, display headline, body, ≤ 2 actions, scrim; closes by swipe down, scrim tap, `[ CLOSE ]` or Esc except decision sheets); peek sheet (≤ 160 px, no scrim, header names the target, ≤ 2 actions); sheets never stack; `role="dialog"`, `aria-modal`, focus to headline, trapped, returned to trigger on close.
UX-DR23: Decision sheet: situation, 2 choices with visible cost/risk, timer meter under the headline when timed, `IGNORE: <outcome>` line; free (`IGNORE: NOTHING HAPPENS`), costly (outcome on timeout, logged, toast once) and unavoidable (no timer, no dismiss) policies; a one-time `TIMERS CAN BE SLOWED IN SETTINGS` hint on the first timed event; not closable with Esc; held while an overlay is up.
UX-DR24: Offline summary sheet: `YOU WERE GONE 6H 12M. THE NEST KEPT WORKING.` voice; elapsed time, efficiency %, gains and losses with glyphs, a cap line reading the live cap (`THE NEST STOPPED GROWING AFTER <cap>.`), warn lines (e.g. upkeep outran food); no next-action button (removed 2026-11-22, PR #439); never empty; focused on open.
UX-DR25: Battle summary sheet: VICTORY / DEFEAT / DRAW headline, losses, drops, one cause line (`THEIR SHELLS TURNED YOUR VENOM.`), `> CHANGE → <card>` opening the relevant mutation or equipment card.
UX-DR26: Enemy card: type and trait shown before committing; `> FIGHT` as primary action, disabled with `train soldiers first` when there are no soldiers; round counter while a battle runs.
UX-DR27: Phase reveal overlay: full screen, input-blocking, 3 s palette cross-fade, phase name in display, one event line typing in, ≤ 3.5 s; skippable (tap, Enter, Esc) only after that reveal has been seen once (`lifetime.revealsSeen`); the Combat reveal draws the first enemy; decision events wait until it ends.
UX-DR28: Title cinematic (first launch: no save and no intro flag): ~11 s, Phase 1 amber visuals only, skippable by tap/Enter/Space/Esc, ends on a real `[ TAP TO WAKE THE QUEEN ]` button, then `A QUEEN, ALONE.`, the brood chamber and a coach mark on LAY EGG; the flag (own key) is set when it starts; replay intro in settings; E2E sets the flag.
UX-DR29: Toast (one line, 2 s, replaces earlier toasts, never the only place for something actionable) and coach mark (one element, one line, once per concept, dismissed by the action or `[ GOT IT ]` with the tap consumed, announced politely).
UX-DR30: Event lines: newest first, newest prefixed `> ` in accent, older `· ` in dim; persisted with the save (last 100); tapping a line that points at something jumps to it; NEST shows the newest 3 (1 below 560 px).
UX-DR31: LOG tab: full persisted event log (never empty after Phase 1), lifetime stats, settings including PAUSE, and a LEGACY section once the prestige unlock condition is met (prestige and Legacy tree).
UX-DR32: Settings (reached from the resource sheet and LOG; stored outside the save): sound (off by default, respects silent mode), haptics, reduced motion (follows the OS), CRT effects SCENE/FULL/OFF, decision timers normal/×2/off, confirm style hold/two-tap plus hold duration, lay mode hold/toggle, keyboard shortcuts on/off and remappable, replay intro, PAUSE, export/import save, export diagnostics; no notifications toggle on web; text size follows the browser.
UX-DR33: App states: corrupt save or failed migration → `THIS SAVE COULDN'T BE READ.` with LOAD BACKUP / START OVER; save write failed → `• SAVE FAILED` strip marker that explains and offers EXPORT SAVE; import invalid → `THAT FILE ISN'T A SWARM SAVE.`, valid → hold-to-confirm sheet stating it replaces the run; paused → `PAUSED` overlay line, next tap resumes, never reopens paused; cold load renders terminal text before the scene.
UX-DR34: Nest scene: vector soil (accent 7% fill, grain, strata, pebbles, grass line), round-capped tunnels, ellipse chambers, solid-accent queen, workers, eggs and larvae; the scene draws only the rooms dug so far, so a young nest fits without zooming (replaces the 2×/1.5×/1× camera steps, Story 9.6); an individually drawn worker never under 12 px; beyond ~15% chamber coverage extras become a dot cloud with 30–50 ants on top; exact counts as HTML chamber labels; each chamber a labelled focusable button opening a chamber peek sheet (from Colony on the brood's button feeds instead, Story 9.4); a starving colony visibly thins; ants wander gently between check-ins; root labelled "Nest: 37 workers, 5 eggs, 4 larvae".
UX-DR35: Glyphs: 20 TSX SVG line glyphs (14 resources, 6 buildings) plus a gear, 24×24 grid, 1.6 px round-capped stroke, `currentColor`, used only inside text (15 px strip, 13–14 px cost lines, 18–22 px cards, 30 px resource sheet); VNOM redrawn as fang or vial; no emoji anywhere, placeholders included.
UX-DR36: CRT effects: SCENE (default) puts scanlines only on the vector scene and overlays, glow (3 px drop-shadow) on line-work, text-shadow ≤ 2 px at ≤ 35% on accent text ≥ 15 px; FULL adds scanlines everywhere and states the contrast caveat; OFF removes both; OFF auto-selected for more-contrast / reduced-transparency or text scale > 130%; scanlines in device pixels.
UX-DR37: Game feel per trigger (lay egg, hatch/mature, newly affordable, press/hold buy, battle result, decision event, phase change, camera pull-back, ending): visual, haptic and sound as in the EXPERIENCE table; sounds rate-limited (hatch ≤ 1/s, key click ≤ 8/s).
UX-DR38: Flash rule: no element changes luminance more than 3 times in any 1 s; an E1 test asserts this during a 2 s hold.
UX-DR39: Reduced motion (OS or in-game): no typing effects, wandering, camera easing or floating `+N`; 300 ms palette fade instead of 3 s; cinematic opens on its logo; ending is a 1 s fade; steady cursor; CRT OFF; the cursor stops blinking after 5 s idle in any mode.
UX-DR40: Accessibility semantics: typed decoration (`>`, `·`, `█`, brackets, box-drawing, text meters) `aria-hidden`; meters `role="progressbar"` with `aria-valuetext`; goal conditions as a list reading met/not met; full accessible names ("Add one gatherer", "Stone"); real list/table markup; typing effects visual only; polite live regions for goal met, phase entered, battle result, decision arrived, costly ignore applied, starving, capacity reached, save failed, offline summary; no per-tick announcements; focus order strip → goal → nest summary → event lines → primary action → tab bar (desktop: rail → col 1 → cols 2–3).
UX-DR41: Keyboard: Space triggers the active tab's primary action only when focus is on the page or that button (a focused stepper takes Space itself); 1–5 switch tabs; P pauses (today's Space-to-pause moves to P); Esc closes non-decision sheets; shortcuts can be switched off and remapped; hover shows only what a tap would, stays dismissible and hoverable (WCAG 1.4.13).
UX-DR42: Voice and tone: colony lines short, present tense, upper case; interface plain; no exclamation marks anywhere (rename `Overcrowding!` → `OVERCROWDING.`); title `ONE EGG. ONE QUEEN. ONE SWARM.`; nothing names a later phase early; abbreviations visual only.
UX-DR43: Resume from background: after ≥ 60 s the offline summary opens exactly as after a cold load; after < 60 s no sheet opens and strip deltas flash once.
UX-DR44 (post-MVP): Map tile select-only: a tap selects (inverse video) and opens a peek sheet with terrain, yield, risk and SCOUT / CLAIM / EXPEDITION; a tap never commits; tapping another tile retargets; auto-scroll keeps the tile 16 px above the sheet; FRONT primary hidden while the peek is open; below 352 px tiles stay 40 px and the map pans with a `[◂ ▸ ▴ ▾]` control; unknown tiles `?` with `SEND SCOUTS TO SEE.`
UX-DR45 (post-MVP): Expedition force steppers capped by Barracks level, expedition result sheet (success/partial/failure, losses, loot, tiles revealed), `3 of 3 out · back in 14m` disabled state, star map with planet peek sheets, entropy meter `warn` above 75%.
UX-DR46 (post-MVP): Phase 6 NEST final goal meter with `> TRANSCEND`; Transcendence ending overlay (colony breaks into characters, scatters, `THE SWARM IS EVERYWHERE NOW.`), then LOG → LEGACY opens with prestige offered; after prestige `A QUEEN, AGAIN.` with no cinematic.
UX-DR47: NEXT ROOM strip under the nest scene: `NEXT ROOM` (or `NEXT ROOM · AUTO-DIG ON`), the next room's size `+N`, a text meter, `IN <time>` and `· <n> DIGS`; a matching crack at the scene's dig face; batch 2 adds `CROWDED · −<n>% WORK`.
UX-DR48: NEST from Colony: the goal block condensed to at most 4 lines; scene; NEXT ROOM strip; brood control on one line (`BROOD <n> EGGS · <n> LARVAE  KEEP [−] N [+] AUTO`); event lines; `> DIG` in the pinned primary zone with a hint line (`chunk +n · n stone · tap the brood to feed when a room is free`); FEED is a tap on the brood in the scene (a labelled button), greyed `FEED · NEST FULL` with no free room. Mockups: https://claude.ai/artifact/Rs3RWvuwqrsbx7p5CWEsNp (their two-button row is superseded: DIG alone, FEED in the scene). Amended by Story 12.5 (the laying rule is a sentence on its own line under the counts) and Story 12.6 (FEED's label is `FEED 3 · 2` / `BROOD 3 · 2`, its reason on the brood line, and DIG's hint reads `tap FEED`).
UX-DR49: Dig feel: each press a crunch, a small shake (none under reduced motion) and a dirt puff; breakthrough a short opening animation, a sound and a vibration where `navigator.vibrate` works (iPhone Safari: sound and shake only); within the flash rule (UX-DR38) and the sound rate limits.
UX-DR50: Resource sheet verdict line: the first line names the worst state (`FOOD LASTS 14M`, `NEST FULL · 3 LARVAE WAIT`, `EVERYTHING IS GROWING`) with a runway (`LASTS <t>` when falling, `FULL IN <t>` when a limit exists); tapping it opens the screen that fixes it (never on its own); a `SINCE <time>` line shows what changed since the sheet was last opened.
UX-DR51: Resource sheet food block (from Colony): `FOOD IN +n/S ← gatherers n · idle n`, `EATEN −n/S → workers n · soldiers n`, `SPENT THIS HOUR: <item> n · …`, `ONE GATHERER FEEDS <n>.`; each name opens its role row or WAR; controls that add an eater show its food cost (`+0.75/S EATEN`).
UX-DR52 (batch 3): Nest close-up: a full-screen overlay of the nest scene, opened by a tap on the scene (not the brood) or `VIEW NEST`; each part (queen, brood, workers chamber, room groups by job, intruder, finds) is a labelled button whose facts show in a bottom panel; `CLOSE` in the thumb zone, Escape closes; never stacked on a sheet; no horizontal scroll at 320 px.
UX-DR53 (Epic 6): The Expansion ending: an overlay of at most 5 min (the map fills with the colony's colour tile by tile, the scene pulls back, closing lines), skippable after its first line, once per save, a still sequence under reduced motion; then a sheet with PRESTIGE NOW and ON TO THE STARS.
UX-DR54 (Epic 12): Rows stack: a row's controls move onto their own line under its info when the grid is narrow or they don't fit; the info is never narrower than its longest word.
UX-DR55 (Epic 12): The reason line: a disabled control inside a row shows only its face (a Button outside a row keeps its cost-line reason); one reason line under its row, in whole words, says why (`[data-reason]`); a tap on a disabled control announces its reason and flashes the line; reasons are sentence case and start with `needs`, `no` or `at`, naming what is missing and how much.
UX-DR56 (Epic 12): The automation sentence: `KEEP n <what> ▸` plus `[AUTO]` at the row's end (one line at 360 px and up at 100 % text), with the status line under it; a tap on the sentence opens a rule sheet with the stepper.
UX-DR57 (Epic 12): The nest scene's chamber labels, the queen's control and the intruder are placed by a pure placer: each label's plate inside its chamber, no hit area over another control's; short forms (`FEED 3·2`, `BROOD 3·2`) when space is short; below 28 columns the chamber buttons move to a text line under the scene.
UX-DR58 (Epic 12): Peeks size to their content up to 50dvh and sit above the primary zone and tab bar; every sheet's own choices and `[CLOSE]` are in a footer (`[data-sheet-actions]`) that is always in view, at most a third of the viewport (a sheet that can't be closed, such as a timed decision, may take what its choices need); per-item actions scroll above it.
UX-DR59 (Epic 12): The chrome at large text: a one-row tab bar (glyphs, the active tab's 4-letter form), a one-line full-width primary zone (the item's short name when the target doesn't fit) that takes no height when a tab has no primary, a one-row strip.

### FR Coverage Map

Built systems that already work (FR1, FR2, FR4–FR11, FR15) get stories only where the plan changes them.

FR1: Epic 1 - Lay egg on NEST, hold-to-repeat, Click Power card
FR2: Epic 3 - Pipelines stay correct for any step length (macro-step catch-up relies on it)
FR3: Epic 3 - Forage role; Gather/Dig yield wood and stone
FR4: Epic 3 - Upkeep and starvation keep their soft-setback rule under the new units
FR5: Epic 3 - Nest capacity (existing; covered by the unit and integer passes)
FR6: Epic 3 - Scale penalty (existing; balance moves to data files)
FR7: Epic 3 - Buildings buyable from Phase 2, combat buildings in Phase 3
FR8: Epic 4 - Combat soldiers, auto-battle, draw outcome
FR9: Epic 4 - Equipment competes with mutations as counterplay
FR10: Epic 4 - Mutations as counterplay to enemy traits
FR11: Epic 4 - Combat drops only from wins (kept; asserted)
FR12: Epic 4 - Enemy types, traits, battle cause, army trade-off
FR13: Epic 1 (lifecycle) + Epic 4 (content and policies) - Decision events
FR14: Epic 4 - 3 unique decision events per MVP phase
FR15: Epic 1 (research card and cancel confirm) - Research chains with 50% refund
FR16: Epic 4 - Automation unlock rule and player-set targets
FR17: Epic 1 - Colony → Expansion route removed; Combat mandatory
FR18: Epic 1 - CONTINUE with latched goal
FR19: Epic 4 - Depth bar: 4 competing upgrades, 2 narrative beats, guard readout
FR20: Epic 2 - One offline cap, 12 h → 24 h
FR21: Epic 2 - Offline efficiency chain; Temporal Resonance / Chrono Synchronization migrated
FR22: Epic 2 - 60 s full-efficiency window
FR23: Epic 2 - Offline summary sheet
FR24: Epic 2 - Offline starvation floor
FR25: Epic 2 - In-session pause
FR26: Epic 2 - No web notifications (interface only)
FR27: Epic 2 - Every check-in offers a decision (summary never empty)
FR28: Epic 5 - Prestige unlock condition
FR29: Epic 5 - LP formula; bonus on lifetime LP
FR30: Epic 5 - Prestige wipe and its save migration
FR31: Epic 5 - Victory record is a record only
FR32: Epic 5 - Phase Skip never skips an uncompleted phase
FR33: Epic 3 (soft-lock prohibition) + Epic 6 (win and ending, decision #65)
FR34: Epic 3 - Integer resources and costs
FR35: Epic 1 - Number display rules
FR36: Epic 3 - Phase 2 basic-resource sources
FR37: Epic 3 - Catch-22 rule enforced by the reachability check
FR38: Epic 3 - Local play telemetry
FR39: Epic 3 - Automated guard-reachability check
FR40: Epic 3 - Phase 1–3 tuning; unambiguous time units
FR41: Epic 1 - Tap visual feedback and haptics service
FR42: Epic 8 - MVP sound effects, muted by default
FR43: Epic 8 - Phase 1–3 palettes on entry and the glyph set
FR44: Epic 8 - Countable-ant nest scene (full version, MVP by owner decision 2026-11-21)
FR45: Epic 1 - Tab bar ≤ 5, primary action, hold-repeat, steppers
FR46: Epic 1 - Decision sheet with paused timer
FR47: Epic 1 - Desktop columns and keyboard shortcuts
FR48: Epic 6 - Territory on mobile (Stories 6.2–6.6)
FR49: Epic 7 - Ships and planets on mobile (Stories 7.2, 7.3)
FR50: Epic 7 - Entropy tuning (Story 7.4)
FR51: Epic 6 - Expansion ending and victory (Stories 6.9–6.11); Epic 7 - Transcendence as a prestige loop (Stories 7.7–7.9)
FR52: Epic 7 - Legacy balance for the second run (Story 7.10); Epic 10 - Legacy nodes on the second run's limits (Story 10.5)
FR53: Epic 6 - Phase 4 depth and units (Stories 6.1, 6.2, 6.7, 6.8, 6.13); Epic 7 - Phase 5 (Stories 7.1, 7.4–7.6, 7.12)
FR54: Epic 9 - Session shape (sim schedule, Story 9.1; tuning, Story 9.9 and batch 2)
FR55: Epic 9 - DIG (Story 9.2)
FR56: Epic 9 - NEXT ROOM progress (Story 9.3)
FR57: Epic 9 - FEED (Story 9.4)
FR58: Epic 9 - Auto-dig (Story 9.5)
FR59: Epic 9 - Nest shows only dug rooms (Story 9.6)
FR60: Epic 9 - Crowding (Story 9.13)
FR61: Epic 9 - Starvation (Story 9.16; hunger on the sheet, Story 9.17)
FR62: Epic 9 - Food limit (Story 9.15; on the sheet, Story 9.17)
FR63: Epic 9 - Room jobs (Story 9.14 Gallery, 9.15 Larder, 9.16 Pantry)
FR64: Epic 9 - Rescaled goals (Phase 1–2 in Story 9.9, Phase 3+ in Story 9.18)
FR65: Epic 9 - Sim gates (report in Story 9.1; gate 1 passes in Story 9.9, gates 2–3 in Story 9.18); Epic 10 - gate 3 after week 1 (Stories 10.1, 10.6); Epic 11 - the last-reveal gate (Stories 11.1, 11.6)
FR66: Epic 9 - Resource sheet verdict and food flow (Stories 9.10–9.12; hunger parts in Story 9.17)
FR67: Epic 9 - Mandibles, rhythm, reinforced rooms (Stories 9.19–9.21)
FR68: Epic 9 - Finds and intruders (Stories 9.22–9.23)
FR69: Epic 9 - Mess hall starvation order (Story 9.24)
FR70: Epic 9 - First-time lines and milestones (Stories 9.25–9.26)
FR71: Epic 9 - Nest close-up (Story 9.27)

NFR1–NFR3, NFR7, NFR9, NFR14, NFR15: Epic 1 · NFR4–NFR6, NFR8, NFR10, NFR13: Epic 2 · NFR12: Epic 3 · NFR11: Epic 8 · UX-DR47–UX-DR52: Epic 9 · UX-DR44, UX-DR45 (map, expeditions), UX-DR53: Epic 6

## Epic List

**Order:** Epic 1 → Epic 2 → Epic 3 ↔ Epic 4 → Epic 5 → MVP playtest → Epic 9 → Epic 6 → Epic 7 → Epic 10 → Epic 11 → Epic 12. Epic 8 runs alongside Epics 1–4 and starts once Epic 1's selectors and shell exist. Epic numbers match the GDD's E1–E8.

**Owner decision (2026-11-21):** the full countable-ant nest scene (UX-DR34) is MVP, which changes the GDD's E8 assumption that it was post-MVP.

#### Epic 10: Every check-in lands, and the second run is faster
From #570 and #596 (decision #94). Forays give every post-week check-in about 1.5–2 minutes of decisions that land and then stop, in Expansion, Space and Transcendence. Three Legacy nodes act on the second run's limits (food limit, claim-cost growth, Space loot). Stories 10.1–10.6, written by the run-all-stories session.
**FRs covered:** FR48 (forays), FR49, FR52, FR53 (Phase 5), FR65 (gate 3)

#### Epic 11: Scouting lasts into Expansion's later weeks
From #561 (decision #103), with what main still lacked of #436 and #437. Far ground takes several good trips to scout (survey depth), so the last hidden tile falls in Expansion's weeks 4–6 and every expedition slot keeps a destination. A new `pnpm sim` gate bounds the day the last tile is revealed. The resource sheet warns before trouble lands, and an intruder can be chased out by hand. Stories 11.1–11.6, written by the run-all-stories session.
**FRs covered:** FR48 (expeditions), FR65 (gates), FR68 (intruders), UX-DR8 (resource sheet)

#### Epic 12: The game fits a phone, at any text size
From the owner's mobile UX pass (decision #112), folding in #489, #491 and #493. Every screen of every phase reads and plays one-handed from 320 to 412 px, at 100 % and 200 % text. Rows stack instead of squeezing, a disabled row control says why on its row, sheets show their actions, automation rules read as one line, scene labels never cover a control, the chrome leaves the screen to the game, and the late-game panels join the terminal register. A CI spec keeps it that way. Stories 12.1–12.10, written by the run-all-stories session.
**FRs covered:** FR45, FR46, FR47 (one-handed play), NFR7, NFR9 (reflow, targets), UX-DR4, UX-DR15, UX-DR54–UX-DR59

## Epic 1: Play the game one-handed on a phone
Every Phase 1–3 action works in portrait on a 360×512 touch screen through at most five tabs, one primary action, and sheets that never stack. The phase changes only when the player taps CONTINUE. Brings in the foundations the shell needs: Preact, selectors, typed events, logging, boundary tests, error boundaries and debug tools.
**FRs covered:** FR1, FR13 (lifecycle), FR15 (UI), FR17, FR18, FR35, FR41, FR45, FR46, FR47

### Epic 2: Come back to a colony that kept working
Every return, from the background or a cold load, goes through one resume path with one cap and ends in a summary that offers a real decision. Saves are durable and never fail silently.
**FRs covered:** FR20, FR21, FR22, FR23, FR24, FR25, FR26, FR27

### Epic 3: Phases 1–3 pace right and never soft-lock
Phases 1–3 are reproducible, integer-clean and tuned against the GDD targets, and a CI test proves every guard is reachable.
**FRs covered:** FR2, FR3, FR4, FR5, FR6, FR7, FR33 (soft-lock), FR34, FR36, FR37, FR38, FR39, FR40

### Epic 4: Every MVP phase is worth playing
Phases 1–3 each meet the depth bar, and Combat meets the combat interest bar.
**FRs covered:** FR8, FR9, FR10, FR11, FR12, FR13 (content), FR14, FR16, FR19

### Epic 5: Prestige gives every run a clean start
Prestige wipes the run except LP, Legacy upgrades, lifetime stats and the victory record (#192), and old saves migrate.
**FRs covered:** FR28, FR29, FR30, FR31, FR32

### Epic 6: Expansion, the main game, and the victory
Expansion is the main game (weeks 2–6), playable one-handed, meets the depth bar and ends in the victory (GDD decisions #64–#65). Stories 6.1–6.13, written by the run-all-stories session (decision #67).
**FRs covered:** FR33 (win), FR48, FR51 (the ending), FR53 (Phase 4)

### Epic 7: Endgame: Space and Transcendence
Optional weeks after the victory: Space fills weeks 7–9, Transcendence is reached in weeks 9–11 (target week 10) and is a replayable prestige loop (decisions #64–#66). Stories 7.1–7.12, written by the run-all-stories session (decision #67); Epic 8's Phase 5–6 icons, palettes and sounds are folded in (Story 7.11).
**FRs covered:** FR49, FR50, FR51 (Transcendence as a prestige loop), FR52, FR53 (Phase 5)

### Epic 8: Each phase looks and sounds like itself
Phases 1–3 each have their own palette, glyphs, sounds and a living countable-ant nest.
**FRs covered:** FR42, FR43, FR44

### Epic 9: The first week digs in
From the 2026-11-22 playtest (Correct Course, `sprint-change-proposal-2026-11-23.md`). Session 1 runs 45–60 min with no wait wall before about 30 min, Phases 1–3 fill the first week, check-ins settle at 90–120 s after it, and the swarm grows to thousands. Batch 1 (the DIG core), batch 2 (space and food) and batch 3 (flavour, Stories 9.19–9.28) are written as stories.
**FRs covered:** FR54, FR55, FR56, FR57, FR58, FR59, FR64, FR65, FR66 (batch 1) · FR60, FR61, FR62, FR63 (batch 2) · FR67, FR68, FR69, FR70, FR71 (batch 3)

## Epic 1: Play the game one-handed on a phone

Every Phase 1–3 action works in portrait on a 360×512 touch screen through at most five tabs, one primary action, and sheets that never stack. The phase changes only when the player taps CONTINUE. Brings in the foundations the shell needs: Preact, selectors, typed events, logging, boundary tests, error boundaries and debug tools.

### Story 1.1: Combat is the only way into Expansion

As a player,
I want every run to pass through Combat,
So that no run skips the soldiers, drops and mutations that Phase 3 introduces.

**Acceptance Criteria:**

**Given** a state in COLONY that satisfies the old shortcut (any worker count, any food)
**When** the phase machine evaluates it
**Then** no transition from COLONY to EXPANSION exists in `src/phases/transitions.ts`, and the only exit from COLONY leads to COMBAT
**And** a unit test walks the transition list and asserts each phase has exactly one successor, in the order EGG_LAYING → COLONY → COMBAT → EXPANSION → SPACE → TRANSCENDENCE

**Given** the unit and E2E specs that seed the shortcut (`phases.test.ts`, `property.test.ts`, `golden-path.spec.ts`, `phase3-expansion.spec.ts`, `expedition-buildings.spec.ts`)
**When** they run
**Then** their seeds reach EXPANSION through COMBAT, satisfying the real guards, and they pass
**And** a save that is already in EXPANSION still loads in EXPANSION (no migration moves it back)

**Covers:** FR17 · AR5 (step 1)

### Story 1.2: Errors are always logged, never swallowed

As a developer debugging a player's report,
I want every error to reach one logger,
So that a failing listener or system is visible instead of silently dropped.

**Acceptance Criteria:**

**Given** `src/utils/log.ts` with `error`, `warn`, `info`, `debug` and a 200-entry ring buffer
**When** any level is called
**Then** the entry is prefixed `[scope]`, stored in the ring buffer, and printed for `error`/`warn` always, `info` only in dev builds or with `?debug=1`, and `debug` only in dev builds
**And** the 11 direct `console.*` calls in `src/` go through `log`, and oxlint's `no-console` rule is on with `log.ts` as the only exception

**Given** an `EventBus` listener that throws
**When** the event is emitted in a production build
**Then** the other listeners still run, and the error reaches `log.error` (today it is dropped because the `process.env` check never passes under Vite)

**Covers:** AR16 (listener isolation), AR17

### Story 1.3: Events are typed and arrive after the state they describe

As a developer,
I want every event name and payload checked by the compiler and delivered after the tick's state write,
So that listeners never act on stale state or misspelled events.

**Acceptance Criteria:**

**Given** `src/engine/events.ts` with one `SwarmEvents` interface listing every event currently emitted
**When** code emits an event that is not in the interface, or with the wrong payload
**Then** `pnpm typecheck` fails (no string index signature remains)
**And** `state:changed` and `click:egg` are renamed to `snake_case` past-tense names, with all emitters and listeners updated

**Given** a system that raises an event during a tick
**When** the tick completes
**Then** the event is queued on the tick context and flushed to the bus only after `gameState.value` holds the new state, which a unit test asserts by reading state inside the listener
**And** no listener writes `gameState.value` (asserted in the boundary test once it exists; until then by a unit test on the listeners)

**Covers:** AR18

### Story 1.4: Layer boundaries are enforced by a test

As a maintainer working with AI agents,
I want import rules checked on every PR,
So that the simulation stays DOM-free and the UI stays behind selectors and actions.

**Acceptance Criteria:**

**Given** `tests/arch/architecture.test.ts`, which scans import statements with no new dependency
**When** it runs in `pnpm test`
**Then** it fails if `systems/`, `phases/`, `state/`, `data/`, `sim/` or `utils/` import a DOM API, `ui/`, `platform/` or `debug/`; if anything but `main` imports `debug/`; if `platform/` imports more than types from game layers; or if `Math.random` appears in `systems/` or `sim/`
**And** it fails if a file under `ui/` writes `gameState.value`, or reads it outside an allowlist of legacy files (`ui/UIRoot.ts`, `ui/panels/*`, `ui/components/*`)

**Given** the legacy allowlist
**When** a legacy file is deleted or migrated
**Then** its entry must be removed (the test fails on allowlist entries for files that no longer exist), so the list only shrinks
**And** existing `Math.random` uses in `systems/` are listed as known exceptions with a pointer to Story 3.1, and the list may only shrink

**Covers:** AR21

### Story 1.5: The UI reads game state through selectors

As a player on a phone,
I want the interface to update only the parts that changed,
So that taps stay responsive while the game ticks 20 times a second.

**Acceptance Criteria:**

**Given** `src/state/selectors.ts` exporting `computed` slices named `select<Noun>`
**When** a tick changes only food
**Then** a selector for an unrelated slice (for example buildings) does not notify, which a unit test asserts by counting notifications (#186)
**And** every effect in `src/ui/` that depended on `gameState.value` now depends on a selector

**Given** `src/state/StateManager.ts`, `Store.ts` and `GameStatePool.ts`
**When** this story lands
**Then** all three and their tests are deleted, `GameStatePool.spread()` call sites use plain spreads, and the game still runs one spread write per tick
**And** the boundary test's legacy allowlist does not grow

**Covers:** AR8 · NFR1

### Story 1.6: Player intents go through actions that explain refusals

As a player,
I want a refused tap to tell me why,
So that "can't afford" or "no free workers" is never a silent no-op.

**Acceptance Criteria:**

**Given** `src/actions/` with one function per existing player intent (lay egg, assign/unassign workers, buy building, buy upgrade, start/cancel research, train soldiers, fight, buy mutation, recruit, start expedition, prestige)
**When** an intent is valid
**Then** the action writes the new state between ticks (one spread write) and returns `{ ok: true }`
**And** when it is invalid it returns `{ ok: false, reason }` with a typed reason (`cannot_afford`, `no_free_workers`, `at_capacity`, `slots_full`, …) and leaves the state reference unchanged

**Given** the legacy panels
**When** a button is pressed
**Then** it calls the action instead of a system, and the boundary test enforces that `ui/` never imports `systems/`

**Given** state that has a lifecycle (research, battles, expeditions, explorations)
**When** an action or system touches it
**Then** it is modelled as a discriminated union on `status` with game-time ms (never wall clock), created by pure factories returning plain JSON data with sequential or content IDs (no random IDs), so `JSON.parse(JSON.stringify(state))` round-trips (unit test)

**Covers:** AR16 (expected outcomes), AR22, AR23

### Story 1.7: The UI renders through Preact

As a maintainer,
I want a Preact root hosting the existing panels,
So that panels can migrate one at a time without breaking E2E specs.

**Acceptance Criteria:**

**Given** `preact` and `@preact/signals` added, `tsconfig.json` set to `"jsx": "react-jsx"` and `"jsxImportSource": "preact"`, and Vite's built-in JSX transform (add `@preact/preset-vite` only if its peer range covers Vite 8; check with Context7)
**When** `pnpm install` and `pnpm build` run
**Then** a test (or CI step inside an existing job) fails if more than one version of `@preact/signals-core` is installed
**And** `src/main.tsx` mounts `ui/App.tsx`, which hosts the legacy `UIRoot` unchanged, and every existing E2E spec passes without selector changes

**Given** a Preact component reading a selector
**When** the slice changes
**Then** only that component re-renders (component test with Preact Testing Library)

**Covers:** AR1, AR26 · ADR 0004

### Story 1.8: Every phase repaints the interface from one token set

As a player,
I want each phase to have its own single-color look,
So that entering a phase feels like a reveal.

**Acceptance Criteria:**

**Given** `ui/styles/tokens.css` defining the 6 phase palettes from DESIGN.md front matter (7 values each, plus `scrim`) and runtime aliases (`--color-bg`, `--color-raised`, `--color-line`, `--color-edge`, `--color-dim`, `--color-accent`, `--color-warn`, `--color-on-accent`)
**When** the phase changes
**Then** only the alias bindings change (one attribute on the root), and no component stylesheet references a phase hex directly (a test greps `ui/` CSS for phase hex values)
**And** no color, name or picture from a later phase is reachable before that phase is entered

**Given** the DESIGN.md contrast table
**When** the token test runs
**Then** it recomputes every pair's WCAG ratio from the tokens and fails if any falls below the stated minimum (accent/bg ≥ 7.7, dim/raised ≥ 5.3, edge/bg ≥ 3.0, …)

**Covers:** UX-DR1

### Story 1.9: Numbers read cleanly at phone size

As a player,
I want counts that fit their cell and never round up,
So that I can trust the number I'm about to spend.

**Acceptance Criteria:**

**Given** `utils/format.ts` exporting `formatInt` (floors), `formatStrip` and `formatFull`
**When** a value is formatted for the strip
**Then** it shows full digits up to 9 999 and 5-character suffixes above (`12.4K`, `124K`, `1.24M`), never more than 5 characters
**And** `formatFull` shows full digits with space grouping up to 999 999, then suffixes; neither uses scientific notation before Transcendence

**Given** any non-negative input, including fractions
**When** it is formatted
**Then** the displayed value is never greater than `Math.floor(input)` at the shown precision (property test)

**Covers:** FR35 · UX-DR3

### Story 1.10: Settings, device capabilities and haptics as platform services

As a player,
I want my preferences kept separately from my run,
So that prestige or importing a save never resets how the game behaves for me.

**Acceptance Criteria:**

**Given** `src/platform/settings.ts` (one signal, key `the_swarm_settings`, its own version) and `src/platform/capabilities.ts` (vibrate, standalone, reduced motion, more contrast, detected once at boot)
**When** the game boots with no settings key
**Then** defaults apply: sound off, haptics on where supported, reduced motion following the OS, CRT SCENE, decision timers normal, confirm style hold (1 s), lay mode hold, keyboard shortcuts on
**And** settings survive prestige and save import and are not included in a save export

**Given** a `Haptics` interface with a web implementation
**When** a light, medium, heavy or double pattern is requested
**Then** it calls `navigator.vibrate` where available and is a no-op otherwise, never throwing, and respects the haptics setting
**And** game layers receive platform services only through what `main` passes in (boundary test)

**Covers:** AR12 (settings, capabilities, haptics) · FR41 (haptics)

### Story 1.11: Buttons that answer within 100 ms and can be held

As a player tapping with one thumb,
I want buttons to react instantly and repeat while held,
So that buying ten of something isn't ten taps.

**Acceptance Criteria:**

**Given** `ui/primitives/Button` with primary, secondary and disabled variants
**When** it is pressed
**Then** it shows the pressed (inverse) state on pointer-down, before any state write, and keeps it until release without re-inverting on each repeat
**And** the action fires on pointer-up, so dragging off cancels it; disabled buttons show a dashed `edge` border and their reason on the cost line, with no opacity fade

**Given** a hold on a repeatable action (buy, assign, lay)
**When** the pointer stays down
**Then** the action repeats at about 8 per second and speeds up after 1 s, each repeat going through the same action and stopping at the first refusal
**And** a primary action shows `> ` before its label and a block cursor that blinks at 1 Hz for at most 5 s after input (steady under reduced motion); a long label truncates the target name, never the verb

**Given** a 2 s hold on a primary action
**When** a test samples the element's luminance
**Then** it changes no more than 3 times in any 1 s window (flash rule)
**And** every focusable control has a 2 px `accent` outline at a 2 px offset when focused

**Covers:** FR45 (hold-repeat), UX-DR11, UX-DR20, UX-DR38 · NFR1

### Story 1.12: Steppers, cards, meters, toasts and coach marks

As a player,
I want the same controls to behave the same way on every screen,
So that I learn them once.

**Acceptance Criteria:**

**Given** `ui/primitives/Stepper`
**When** `[−]` or `[+]` is tapped with the ×1, ×10 or ×MAX multiplier active
**Then** the change applies immediately, the value stays between 0 and what is available, and holding repeats (via Story 1.11)
**And** each bracket is a 44 px target with an accessible name supplied by the caller ("Add one gatherer")

**Given** `ui/primitives/Card`
**When** a card renders
**Then** only its action is tappable; an unaffordable card shows its shortfall in `warn` (`needs 60 more` plus glyph), and the first time it becomes affordable its border highlights for 2 s

**Given** `Meter`, `Toast` and `CoachMark` primitives
**When** they render
**Then** a meter is `role="progressbar"` with `aria-valuetext`, its cells `aria-hidden`; a toast shows one line for 2 s and replaces any earlier toast; a coach mark is shown once per concept (remembered in settings), is dismissed by the action it points to or `[ GOT IT ]`, consumes the dismissing tap and is announced politely

**Covers:** FR45 (steppers), UX-DR15 (stepper), UX-DR17, UX-DR29

### Story 1.13: Irreversible actions need a hold or two taps

As a player,
I want irreversible actions to need a deliberate confirm,
So that a stray tap never costs me a run.

**Acceptance Criteria:**

**Given** `ui/primitives/HoldToConfirm` in hold mode (the default, 1 s, adjustable in settings)
**When** the player holds it
**Then** a square ring of block cells fills clockwise and the action fires only when the ring completes; releasing early drains the ring and does nothing
**And** holding Enter or Space on the focused control behaves the same way

**Given** two-tap mode in settings
**When** the player taps once
**Then** the button re-labels `> TAP AGAIN TO <VERB>` in inverse video for 5 s; a second tap within 5 s fires, otherwise it disarms

**Given** prestige, research cancel and save import
**When** each is triggered
**Then** it goes through `HoldToConfirm` (prestige and research cancel migrate in this story; save import uses it in Story 2.11)

**Covers:** UX-DR21

### Story 1.14: One sheet at a time

As a player,
I want overlays to queue rather than pile up,
So that I'm never facing two dialogs at once.

**Acceptance Criteria:**

**Given** `ui/shell/SheetController` (one signal holding the open sheet and a queue) and modal and peek sheet components
**When** two sheets are requested together
**Then** the higher-priority one opens first (offline summary > decision event > battle summary > other modal > peek), the other waits, and modal sheets never stack; opening a modal closes any peek
**And** a modal sheet has a scrim, handle, `display` headline and at most two actions, and closes by swipe down, scrim tap, `[ CLOSE ]` or Esc, unless it is a decision sheet

**Given** an open modal sheet
**When** it opens and closes
**Then** it is `role="dialog"` with `aria-modal`, focus moves to the headline and is trapped inside, and focus returns to the trigger on close

**Given** the legacy `OfflineSummaryPopup` and `DecisionPopup`
**When** this story lands
**Then** both render as sheets through the controller with their current behavior, and the E2E specs that drive them pass with their existing `data-*` hooks

**Covers:** AR10 (SheetController), UX-DR22

### Story 1.15: Five tabs, one primary action, thumb-reachable

As a player holding the phone in one hand,
I want every screen reachable from a bottom tab bar with its main action under my thumb,
So that the whole game works one-handed.

**Acceptance Criteria:**

**Given** a tab registry in `data/content/tabs.ts` (`{ panelId → tab, segment?, unlockPhase }`) replacing `PHASE_PANELS` in `PhaseContent.ts`, and the consolidation table in EXPERIENCE.md
**When** each phase is rendered
**Then** Phase 1 shows no tab bar, entering Colony reveals NEST · WRKR · BUILD · LOG at once, Combat adds FRONT, and a test asserts that no phase shows more than 5 tabs
**And** each legacy panel is hosted in its destination tab, keeping its `data-*` and `id` hooks

**Given** the portrait skeleton at 360×640 and 360×512
**When** any tab is shown
**Then** the strip is at the top, the primary zone (64 px) and tab bar (52 px) are pinned in the bottom 40% of `100dvh` above the safe-area inset, and scroll areas are padded by their combined height
**And** the active tab is inverse video, tapping it scrolls to top, a tab shows `•` when something on it became affordable since the last visit (cleared on visit), there are no numeric badges, and each tab keeps its scroll position for the session

**Covers:** FR45 (tab bar, primary action), AR10 (tab registry), UX-DR5, UX-DR9 · NFR9, NFR14

### Story 1.16: The resource strip and resource sheet

As a player glancing at my phone,
I want the five numbers that matter now at the top, and every number one tap away,
So that I see what changed without hunting.

**Acceptance Criteria:**

**Given** the strip's per-phase sets (P1 EGG LRVA WRKR FOOD; P2 FOOD WRKR WOOD STON NECT; P3+ capped or falling resources first)
**When** the game ticks
**Then** each cell shows a glyph, a label of at most 4 letters (accessible name is the full word), the value via `formatStrip` and the delta (no `/s`, negatives in `warn` with `−`), refreshed at most 4 times a second
**And** a capped value turns `warn` with ▲, and above about 125% text scale the strip shows 3 cells plus a `+2 ▸` cell

**Given** a tap on the strip
**When** the resource sheet opens
**Then** it lists every unlocked resource with its full name, exact integer (`formatFull`), rate (unit stated once in the header), cap and source, and ends with `[ SETTINGS ⚙ ]`
**And** `ResourcePanel` and the rate part of `FoodDisplay` are replaced by these components

**Covers:** UX-DR7, UX-DR8

### Story 1.17: A bug in a tick never corrupts the run

As a player,
I want a failing tick to leave my colony as it was,
So that a bug costs me a moment, not my save.

**Acceptance Criteria:**

**Given** `GameLoop` running `processTick`
**When** a system throws
**Then** that tick's write is discarded (the state reference is unchanged), the error goes to `log.error`, and the next tick runs normally

**Given** 3 consecutive failed ticks
**When** the third fails
**Then** the simulation stops and a sheet offers EXPORT SAVE and RELOAD
**And** the save written afterwards is the last good snapshot, never the failing state (unit test with a system stubbed to throw)

**Covers:** AR16 (tick boundary)

### Story 1.18: The goal meter shows each condition of the next goal

As a player,
I want to see exactly what's left before the next phase,
So that I know what to work on without the game naming what comes next.

**Acceptance Criteria:**

**Given** each `Transition` in `transitions.ts` with `conditions: { id, label, current(s), target(s) }[]` and `guard` derived as all conditions met
**When** any state is evaluated
**Then** the derived guard equals the old boolean guard for that transition (property test over random states)
**And** no threshold number appears outside `transitions.ts` (boundary test)

**Given** NEST
**When** the goal meter renders
**Then** it reads `NEXT: <conditions>` with one row per condition showing `met`/`need`, ✓/✗ and `current/target`, never naming the next phase; the rows are a list whose items read "met" or "not met"
**And** every other tab shows the condensed one-line meter (`NEXT ████······ 74%`), replacing `PhaseIndicator`

**Covers:** AR5 (conditions), UX-DR13 (meter)

### Story 1.19: The phase changes only when I tap CONTINUE

As a player,
I want to choose the moment I enter the next phase,
So that a reveal never happens while I'm not looking.

**Acceptance Criteria:**

**Given** `PhaseStateMachine` split into a pure `evaluate(state) → Transition | null` (run every tick) and `commit(transition, state, bus)` (runs `onEnter`, emits `phase_committed`, which replaces today's `phase_changed` in every emitter and listener)
**When** a guard becomes true
**Then** the phase does not change; `state.phaseGoal = { phase, latched: true }` is written once, NEST gets `•`, and its primary action becomes `> CONTINUE` (`data-action="continue"`)
**And** only `commit` (or prestige) assigns `state.phase` (asserted in the boundary test)

**Given** a latched goal whose numbers dip below target
**When** the meter renders and the game is saved and reloaded
**Then** the goal still reads `GOAL MET`, the dipped row reads `<now> now, reached <value> at <time>`, and CONTINUE still commits
**And** the latch is cleared by `commit` and by prestige

**Given** save version 13
**When** it loads
**Then** a numbered migration adds `phaseGoal` (null, or latched if the save's guard is already met) without renumbering existing steps
**And** the ~7 E2E specs and 4 unit files that relied on auto-transition now tap `[data-action="continue"]` and pass

**Covers:** FR18, AR5 (evaluate/commit, latch), AR23 (only commit assigns the phase), UX-DR13 (latch), UX-DR14 · ADR 0003

### Story 1.20: The phase reveal

As a player who just tapped CONTINUE,
I want a short, full-screen reveal of the new phase,
So that each phase change feels like an event.

**Acceptance Criteria:**

**Given** `ui/shell/OverlayHost` and a `PhaseReveal` overlay
**When** CONTINUE commits a phase
**Then** the overlay blocks input for at most 3.5 s, cross-fades the palette over 3 s (300 ms under reduced motion), shows the phase name in `display` and types in one line, then releases
**And** decision events and sheets requested meanwhile wait until it ends

**Given** `lifetime.revealsSeen` in the save (added by a numbered migration)
**When** a reveal plays for the first time
**Then** it cannot be skipped; once seen, a tap, Enter or Esc skips it
**And** the legacy overlay's `pointer-events: none` is gone

**Covers:** AR10 (overlay layer), UX-DR27

### Story 1.21: The game suggests the one most useful next action

As a player with 30 seconds,
I want the game to put the single most useful action under my thumb,
So that every check-in has an obvious next move.

**Acceptance Criteria:**

**Given** a pure `getNextAction(state)` in `systems/NextAction.ts` and one critical-path table per phase in `data/content/criticalPath.ts`
**When** it is evaluated
**Then** the first matching rule wins: goal met → CONTINUE; food critical (net food rate < 0 and stock under 60 s of upkeep) → the allocation fix; capacity ≥ 95% → DIG or Warehouse; an affordable critical-path item; any affordable item; otherwise none, with `NEXT AFFORDABLE: <item> IN ~<time>`
**And** unit tests cover each rule's precedence with `makeState` overrides, and thresholds come from `data/balance/`, not from the tests

**Given** the primary action showing a suggestion
**When** the player is holding it or tapped within the last 1 s
**Then** the target does not change under the thumb

**Covers:** UX-DR12

### Story 1.22: The NEST tab

As a player,
I want the home screen to show what changed, how close the goal is, what just happened and what to do,
So that a check-in starts with everything in view.

**Acceptance Criteria:**

**Given** NEST in Phase 1
**When** it renders
**Then** the order top to bottom is strip deltas, phase line and goal meter, a scene area (placeholder until Story 8.5), event lines and the primary action `> LAY EGG`
**And** tapping lays an egg through the action with a visual response and a light haptic, holding repeats (or toggles, in toggle lay mode), and the Click Power card appears under the event lines once first affordable, without changing the primary action

**Given** NEST after Phase 1
**When** it renders
**Then** the primary action follows `getNextAction`, and when no action exists the zone shows `NEXT AFFORDABLE: <item> IN ~<time>`
**And** event lines show the newest 3 (1 below 560 px viewport height), newest prefixed `> ` in accent, older `· ` in dim; `ClickButton` and the NEST part of `EventLog` are replaced, keeping `#click-egg`

**Covers:** FR1, FR41 (tap feedback), UX-DR18 (Phase 1), UX-DR30 (NEST lines)

### Story 1.23: The WRKR tab

As a player,
I want to split my workforce with steppers and see upkeep live,
So that allocation, the core skill, is quick on a phone.

**Acceptance Criteria:**

**Given** WRKR with one role row per role in the role data (Gather, Tend, Dig, Guard, Research; Forage appears automatically when Story 3.4 adds it)
**When** it renders
**Then** each row shows the role name, a text bar (`█` per worker up to 16 cells, then scaled; `aria-hidden`), the count and a stepper, with the `×1 ×10 ×MAX` multiplier row above
**And** `[+]` is disabled with `no free workers` when none are free, while reassigning still works; ×MAX respects capacity, and Research counts toward the assigned total

**Given** any assignment change
**When** it applies
**Then** the upkeep readout `UPKEEP n / PRODUCTION n` and its net (negative in `warn` with ▼) update on the same frame
**And** the primary action is the single most useful reallocation when one exists (for example `> MOVE 4 TO GATHER`), otherwise none; `WorkerAssignment`, the upkeep part of `FoodDisplay` and `AutoProductionPanel` are replaced, keeping `[data-role]` and `.role-count`

**Covers:** UX-DR15

### Story 1.24: The BUILD tab

As a player,
I want buildings, research and the converter as cards with clear costs,
So that I can see what to buy next and what I'm short of.

**Acceptance Criteria:**

**Given** BUILD
**When** it renders
**Then** buildings, research and the resource converter appear as cards (title with glyph and level change, effect line, cost line with shortfall), the highlighted card's action is the tab's `> BUY`, and from Phase 2 the Click Power card lives here
**And** when nothing is affordable the header reads `NEXT: <item> IN ~<time>`

**Given** a research card
**When** the player starts a chain step
**Then** it shows a progress meter and time remaining; while running its action is `CANCEL (50 % BACK)` through `HoldToConfirm`, with the refund shown before confirming, and cancelling refunds 50%
**And** `BuildingPanel`, `ResearchPanel`, `TechTreePanel` and `ResourceConverterPanel` are replaced, keeping `#building-panel` and `#research-panel`

**Covers:** FR15 (UI), UX-DR17, UX-DR18 (Phase 2+), UX-DR19

### Story 1.25: The FRONT tab and its WAR segment

As a player in Combat,
I want soldiers, the enemy and my upgrades on one screen,
So that preparing for a fight takes a few taps.

**Acceptance Criteria:**

**Given** FRONT, which appears in Combat
**When** later phases are reached
**Then** its segment row grows WAR → WAR · MAP → WAR · MAP · STARS, opens on the newest segment, remembers the last used for the session, and each segment is a 44 px target
**And** MAP and STARS host the legacy expedition, map, spaceship, star-map, exploration and cosmic panels unchanged (their mobile rework is Epic 6)

**Given** the WAR segment
**When** it renders
**Then** it shows soldiers and training, equipment, mutations, the enemy card and the combat log, with `> FIGHT` as the primary action, disabled with `train soldiers first` when there are no soldiers, and a round counter on the enemy card while a battle runs
**And** `SoldierPanel`, `BattlePanel`, `CombatLogPanel` and `MutationPanel` are replaced, keeping `#soldier-panel` and `#battle-panel`

**Covers:** UX-DR10, UX-DR26 (card and states)

### Story 1.26: The LOG tab keeps the colony's history

As a returning player,
I want a full log of what happened that survives reloads,
So that I can read what the colony did while I was away.

**Acceptance Criteria:**

**Given** the event log
**When** a line is added
**Then** it is stored in the save (last 100 lines, via a numbered migration), newest first, and tapping a line that points at something jumps to it

**Given** LOG
**When** it renders
**Then** it shows the full log (never empty after Phase 1), lifetime stats and a settings entry, and a LEGACY section once the GDD's prestige unlock condition is met, hosting the prestige and Legacy-tree panels with prestige behind `HoldToConfirm`
**And** `EventLog`, `PrestigePanel` and `PrestigeTreePanel` move here, keeping `#prestige-panel`

**Covers:** UX-DR30 (persisted log), UX-DR31

### Story 1.27: The settings screen

As a player,
I want to control sound, motion, timers and confirmations,
So that the game fits my situation and needs.

**Acceptance Criteria:**

**Given** the settings screen, reached from the resource sheet's `[ SETTINGS ⚙ ]` (so it works in Phase 1) and from LOG
**When** it renders
**Then** it offers sound, haptics, reduced motion, CRT effects (SCENE/FULL/OFF, with FULL stating that contrast is reduced), decision timers (normal/×2/off), confirm style plus hold duration, lay mode (hold/toggle), keyboard shortcuts (on/off, remap), replay intro, and export diagnostics
**And** it has no notifications toggle on the web build, and every change writes to the settings store immediately

**Covers:** UX-DR32 (screen)

### Story 1.28: Decision events wait for me, even if I close the app

As a player,
I want a pending decision to pause when I leave and come back with me,
So that closing the app is neither a penalty nor a free escape.

**Acceptance Criteria:**

**Given** events declared as data in `data/content/decisions.ts` (`{ id, phases, ignorePolicy: 'free' | 'costly' | 'unavoidable', timerMs?, ignoreLine, choices[], ignore? }`), with the 3 existing events converted
**When** the game runs in the foreground
**Then** an event spawns only after at least 2 minutes of foreground play this session (the spawn timer resets each session, timing seeded), at most one is open, and none spawns while an overlay or the offline summary is up
**And** choices and timeouts go through one pure `applyChoice(state, event, choice | 'ignore')`

**Given** an open timed event
**When** the app is hidden, closed and reopened
**Then** its countdown, which runs on game time, has paused; `state.decision.open` with `remainingMs` is in the save (numbered migration); and it reopens on resume after any offline summary with the same time left
**And** the countdown does not run while the sheet waits behind another sheet or overlay

**Given** the decision sheet
**When** it renders
**Then** it shows the situation, 2 choices with visible cost or risk, a timer meter when timed and the `IGNORE: <outcome>` line; it cannot be closed with Esc; a costly timeout writes the outcome to the log and toasts once; unavoidable events have no timer and no dismiss
**And** the decision-timer setting doubles or removes timers for free and costly events, and the first timed event shows `TIMERS CAN BE SLOWED IN SETTINGS` once

**Covers:** FR13 (lifecycle), FR46, AR11 (lifecycle), UX-DR23 · N3

### Story 1.29: The same game in columns on desktop

As a desktop player,
I want the nest and the active tab side by side,
So that a wide screen isn't wasted.

**Acceptance Criteria:**

**Given** a viewport of at least 1024 px
**When** the game renders
**Then** a 160 px left text rail with full tab names and number-key hints replaces the tab bar, NEST stays in column 1 and the active tab fills columns 2–3 (BUILD on first visit), each column ending in its own primary zone, content at most 1280 px wide
**And** sheets render as centered dialogs at most 480 px wide, and picking NEST in the rail focuses column 1 and leaves columns 2–3 on the last tab

**Given** 600–1023 px
**When** the game renders
**Then** it is the single-column layout centered at 600 px

**Covers:** FR47 (layout), UX-DR6

### Story 1.30: Keyboard shortcuts

As a desktop or keyboard player,
I want keys for the primary action, tabs, pause and closing sheets,
So that I can play without the mouse.

**Acceptance Criteria:**

**Given** shortcuts on in settings
**When** the player presses a key with focus on the page or the primary button
**Then** Space triggers the active tab's primary action (on desktop, the action in columns 2–3), 1–5 switch tabs, P pauses (Space no longer pauses) and Esc closes a non-decision sheet
**And** Space on a focused control (a stepper, a card action) activates that control instead

**Given** shortcuts switched off or remapped in settings
**When** keys are pressed
**Then** disabled shortcuts do nothing and remapped ones follow the new binding
**And** anything shown on hover is exactly what a tap shows, and stays dismissible and hoverable (WCAG 1.4.13)

**Covers:** FR47 (shortcuts), UX-DR41

### Story 1.31: Text reflows at large sizes and narrow screens

As a player using large text or a small phone,
I want text to wrap rather than clip,
So that I can read everything at 200% zoom or 320 px wide.

**Acceptance Criteria:**

**Given** the character grid `cols = floor(contentWidth / advanceWidth(body))`
**When** columns are 36 or more
**Then** panels render as designed; at 28–35 meters shrink to `cols − 8` cells and two-column rows stack; below 28 box-drawing becomes 1 px CSS borders, text wraps, meters become `74 % ████····` and aligned tables become label-over-value stacks

**Given** viewports of 320 px wide, 200% text, a height below 560 px and below 480 px (landscape)
**When** each tab is checked in Playwright
**Then** there is no horizontal scrolling and no clipped text; below 560 px NEST shows 1 event line and primary actions carry their cost line inside; below 480 px the primary zone un-pins and content scrolls Amended by Story 12.7: in the primary zone a primary is one line on every grid (its target fits by its short name or whole words, never wrapping under the verb), and on the narrow grid an enabled primary's cost line gives way; a disabled one keeps it.
**And** zoom is never disabled, sizes are in rem, and margins drop from 14 px to 8 px below 360 px

**Covers:** UX-DR4, UX-DR5 (height rules), UX-DR6 (landscape) · NFR7

### Story 1.32: Screen readers and reduced motion get the full game

As a player using assistive technology or reduced motion,
I want every state and change available to me,
So that the terminal look never hides information.

**Acceptance Criteria:**

**Given** the shell and tabs
**When** they are audited (axe in Playwright plus targeted unit tests)
**Then** typed decoration (`>`, `·`, `█`, brackets, box-drawing, text meters) is `aria-hidden`, labels expose full words ("Stone"), aligned rows use real list or table markup, and typing effects are visual only (the accessible node holds the full string from the start)
**And** polite live regions announce goal met, phase entered, battle result, decision arrived (the sheet takes focus), costly ignore applied, starving, capacity reached and save failed, and resource values are never announced per tick

**Given** keyboard navigation
**When** the player tabs through a screen
**Then** focus order is strip → phase line and goal meter → scene summary → event lines → primary action → tab bar (desktop: rail → column 1 → columns 2–3), and focused items are never hidden behind the primary zone

**Given** reduced motion (OS or setting)
**When** the game renders
**Then** typing effects, floating `+N` and easing are off, palette fades take 300 ms, the cursor is steady and CRT effects are OFF
**And** hue never carries meaning alone: every loss or warning has `−`, ▼ or a word

**Covers:** UX-DR39, UX-DR40 · NFR15

### Story 1.33: The game speaks in one voice

As a player,
I want terse, consistent copy,
So that the game reads like a terminal watching an ant farm, not a slot machine.

**Acceptance Criteria:**

**Given** every player-facing string in `src/`
**When** a test scans them
**Then** none contains an exclamation mark, `Overcrowding!` reads `OVERCROWDING.`, and no copy names a phase the player hasn't entered
**And** colony lines are upper case and present tense, interface copy is plain, and abbreviations have full-word accessible names

**Covers:** UX-DR42

### Story 1.34: Debug overlay and dev cheats

As a developer reproducing a bug on a phone,
I want an overlay with timings and state, and cheats in dev builds,
So that I can see and reproduce what the player saw.

**Acceptance Criteria:**

**Given** a dev build, or production with `?debug=1`
**When** the backtick key or a 3-finger long-press is used
**Then** an overlay shows FPS, tick time p50/p95, catch-up time, seed and save version, plus a read-only state inspector and a log viewer
**And** "export diagnostics" (logs, state, seed, build hash) is available here and in settings for everyone

**Given** a dev build
**When** `window.__swarm` is used
**Then** it can add resources, set the phase, time-skip N hours and set the seed
**And** a production build contains none of the cheat code (a build test greps the bundle), and nothing but `main` imports `debug/`

**Covers:** AR24

### Story 1.35: CI fails on high-severity production vulnerabilities

As the owner,
I want a production-dependency audit in CI,
So that nothing vulnerable ships to players.

**Acceptance Criteria:**

**Given** `.github/workflows/ci.yml`
**When** this story lands
**Then** `pnpm audit --prod --audit-level=high` runs as a step inside an existing job, with no new job key, no job-level `name:`, no `|| true` and no `--if-present`
**And** Dependabot groups development-dependency updates into one PR (daily schedule, owner decision 2026-11-21)

**Covers:** AR25

### Story 1.36: The legacy UI is gone

As a maintainer,
I want the old panel system removed once every panel has a home,
So that agents can't copy the old patterns.

**Acceptance Criteria:**

**Given** that every panel in the consolidation table has been migrated by Stories 1.14–1.28 and Epic 6 still hosts the Phase 4–5 panels inside FRONT
**When** this story lands
**Then** `src/ui/UIRoot.ts`, every migrated file under `src/ui/panels/` and `src/ui/components/`, and `PHASE_PANELS` are deleted, and the remaining Phase 4–5 panels are mounted directly by their FRONT segment
**And** the boundary test's legacy allowlist contains only those remaining Phase 4–5 panels, and every E2E spec passes

**Covers:** AR26 (removals)

## Epic 2: Come back to a colony that kept working

Every return, from the background or a cold load, goes through one resume path with one cap and ends in a summary that offers a real decision. Saves are durable and never fail silently.

### Story 2.1: Saves from every shipped version keep loading

As a player with an old save,
I want my run to load after every update,
So that the rework never costs me progress.

**Acceptance Criteria:**

**Given** `tests/saves/` with one fixture per shipped save version (v1 up to the version before the current one, including the versions Epic 1 adds; today `tests/saves/` holds v5–v7 and `tests/snapshots/` holds v1–v11 for `saveCompatibility.test.ts`, so reuse those and add v12 onward), each a real save shape for that version
**When** the migration test runs
**Then** every fixture migrates step by step to the current version, loads through `SaveManager`, and the result passes the state invariants (integer resources ≥ 0, a valid phase, pipeline counts ≥ 0)
**And** a test fails if `SAVE_VERSION` is raised without a fixture for the previous version

**Given** a missing historical shape that can't be rebuilt from git history
**When** the fixture would be invented
**Then** the version is listed in the test as explicitly retired, with the reason, instead of faked

**Covers:** AR7 · NFR8

### Story 2.2: A save that can't be read is never silently reset

As a player,
I want to be told when my save is damaged and offered the backup,
So that a bad write never wipes my run without my say.

**Acceptance Criteria:**

**Given** a `SaveStore` interface in `src/platform/storage/` with a localStorage implementation (same key, same 2-slot rotating backup)
**When** `load()` runs
**Then** it returns `{ status: 'ok' | 'recoveredFromBackup' | 'unreadable' | 'empty', state? }`, and game code no longer touches `localStorage` directly (boundary test)

**Given** `unreadable` (parse error or a migration that throws)
**When** the game boots
**Then** the sheet `THIS SAVE COULDN'T BE READ.` offers LOAD BACKUP and START OVER, and nothing is overwritten until the player chooses
**And** `recoveredFromBackup` logs a `warn` and tells the player once with a toast

**Given** a save write that fails (quota or storage error)
**When** it happens
**Then** the strip shows a persistent `• SAVE FAILED` marker; tapping it explains and offers EXPORT SAVE; the marker clears after the next successful write
**And** the game keeps running and the last good save is untouched

**Covers:** AR6 (SaveStore, load status), UX-DR33 (corrupt, save failed) · NFR8

### Story 2.3: Every return goes through one resume path

As a player who switches apps all day,
I want time away handled the same way whether I backgrounded the app or closed it,
So that progress never depends on how I left.

**Acceptance Criteria:**

**Given** a `Lifecycle` platform service listening to `visibilitychange` and `pagehide`
**When** the page is hidden
**Then** the game saves with a `lastSeenAt` wall-clock timestamp and stops the ticker; `beforeunload` remains only as a fallback; nothing is simulated while hidden

**Given** a cold load or a return to visible
**When** the game resumes
**Then** it calls `resume(elapsedMs)` exactly once, with `elapsedMs` from `lastSeenAt` (negative values treated as 0)
**And** a gap under 60 s is simulated at full efficiency with no summary sheet; 60 s or more is handed to the offline path at the current offline efficiency

**Given** a visible tab whose frame gap exceeds 1 s (a stall, or a throttled tab that never fired `visibilitychange`)
**When** the next frame arrives
**Then** the gap goes to `resume(gap)` instead of being dropped by the 1 s frame cap

**Covers:** FR22, AR2, AR12 (lifecycle) · NFR3, NFR5 · ADR 0002

### Story 2.4: One offline cap

As a player who sleeps,
I want one clear limit on how long the nest keeps working,
So that I know what to expect when I return.

**Acceptance Criteria:**

**Given** `getOfflineCapMs(state)` returning 12 h at baseline (value in `data/constants.ts`), plus any cap raise from owned Legacy upgrades (none exist until Story 2.8; the function already sums them)
**When** any elapsed time is resumed
**Then** at most `getOfflineCapMs(state)` of it is simulated
**And** the 4 h cap in `OfflineProgression.ts`, the 8 h accumulator cap in `GameLoop.ts` and the 1 s frame cap in `Ticker.ts` no longer limit resumed time (a test greps for no other cap constants)

**Given** a gap longer than the cap
**When** the summary is built
**Then** it knows the cap was reached and which cap value applied

**Covers:** FR20, AR3

### Story 2.5: Systems give the same result for any step length

As a player,
I want a long absence to produce what the same time would produce in play,
So that coming back is never better or worse than staying.

**Acceptance Criteria:**

**Given** `processTick(state, ctx, dt)` with `dt` as a step length
**When** any system advances by one step of `n × 50 ms` versus `n` steps of 50 ms
**Then** a seeded property test over random states finds the results within a stated tolerance for rates, and exactly equal on integer invariants (resources are integers ≥ 0, no pipeline loses items: every exit feeds the next pipeline)
**And** amounts are floored where credited or spent, with fractional carry kept only in pipeline `progress` or `*Remainder` fields

**Covers:** FR2 (pipelines under any step), AR4 (systems correct for any `dt`)

### Story 2.6: A 24-hour absence catches up fast

As a player opening the app after a day away,
I want the colony ready within half a second,
So that a check-in doesn't start with a wait.

**Acceptance Criteria:**

**Given** the offline path of `resume(elapsedMs)`
**When** it runs
**Then** it advances in macro-steps (initial `dt` 10 s, in `data/constants.ts`) through the same `processTick` the game uses, logging one summary line, not one per step
**And** a CI test asserts that a 24 h catch-up calls `processTick` at most a fixed number of times (from `data/constants.ts`), never asserting wall-clock time

**Given** `pnpm perf`
**When** it runs on the reference phone (about 2022 mid-range Android)
**Then** it reports the 12 h and 24 h catch-up times against the 500 ms budget; it is not part of CI

**Covers:** AR4 (macro-steps, step budget) · NFR4

### Story 2.7: Offline time follows its own rules

As a player,
I want offline time to keep my colony alive without making choices for me,
So that the worst absence costs time, never my workforce.

**Acceptance Criteria:**

**Given** an offline catch-up
**When** it runs
**Then** no decision event spawns or counts down, no phase commit happens (the goal latch may set), and events go to a collecting bus so nothing plays or animates
**And** player-set automation targets run as configured

**Given** a starvation scenario during catch-up
**When** it completes
**Then** workers are never below `floor(0.5 × workers before the absence)` (property test over random states and durations)
**And** the floor does not apply to foreground play

**Covers:** FR24, AR4 (offline-only rules)

### Story 2.8: Offline efficiency grows from 50% to 100%

As a first-run player,
I want offline efficiency I can improve during this run,
So that coming back is rewarded before my first prestige.

**Acceptance Criteria:**

**Given** a new run
**When** offline time is simulated
**Then** efficiency is 50%; a research project available in Phase 2–3, paid in that phase's currencies, raises it to 75%; a Legacy upgrade raises it to 100%; Legacy upgrades also raise the cap from 12 h toward 24 h
**And** the research is wiped on prestige like other research, while the Legacy upgrades are kept

**Given** a save that owns Temporal Resonance or Chrono Synchronization
**When** it loads
**Then** a numbered migration grants the matching new Legacy nodes, nothing the player bought is lost, and neither old node remains buyable (owner decision 2026-11-21: grant, not refund). Today neither node has an ownership flag: ownership is read from `state.offlineEfficiency` (0.75 = Temporal Resonance, 1.0 = both). Temporal Resonance → the Legacy efficiency node (+25 points, so the save keeps 75% without the research); Chrono Synchronization → the first Legacy cap-raise node, and the current run's offline-efficiency research is marked complete so the save stays at 100% until its next prestige
**And** efficiency is computed as 50% plus 25 points for the run research plus 25 points for the Legacy node, so the research and the Legacy node can be bought in either order
**And** efficiency is never above 100% and the cap never above 24 h

**Covers:** FR21

### Story 2.9: The return summary always offers a next move

> **Changed 2026-11-22 (PR #439, owner after the playtest):** the summary reports only what happened while away and has no next-action button (`getReturnMove` removed). The "never empty" property now applies to the game state, not the summary: every resumed state offers at least one allocation change or affordable upgrade. The criteria below are kept as built, with the next-move parts struck by this note.

As a player checking in,
I want to see what happened while I was away and one useful thing to do,
So that every return starts with a decision.

**Acceptance Criteria:**

**Given** a resume of 60 s or more
**When** catch-up completes
**Then** the offline summary sheet opens first, focused on open, reading `YOU WERE GONE <time>. THE NEST KEPT WORKING.`, with the efficiency %, gains and losses with glyphs built from the before/after states, warn lines such as `UPKEEP OUTRAN FOOD FOR 20M.`, and `THE NEST STOPPED GROWING AFTER <cap>.` (reading the live cap) when the cap was reached
**And** it has one next-action button from `getNextAction` that opens the relevant tab with the target highlighted

**Given** any resumed state
**When** the summary is built
**Then** it names at least one available allocation change or affordable upgrade, or `NEXT AFFORDABLE: <item> IN ~<time>` (property test over random states: never empty)

**Given** a resume under 60 s
**When** the game returns
**Then** no sheet opens and the strip deltas flash once

**Covers:** FR23, FR27, UX-DR24, UX-DR43 · NFR13

### Story 2.10: Pause lasts only while I'm watching

As a player stepping away from a desktop tab,
I want to pause the colony,
So that nothing happens until I'm back, without pause becoming an exploit.

**Acceptance Criteria:**

**Given** PAUSE in settings or the P key
**When** it is used
**Then** the ticker stops, the `PAUSED` overlay line shows, and the next tap or key resumes

**Given** a paused game
**When** the page is hidden or closed
**Then** the pause ends; on return the time away is normal offline time (Story 2.3 applies, including the summary after 60 s)
**And** no `paused` field exists in the save, and the game always reopens unpaused

**Covers:** FR25, UX-DR33 (paused)

### Story 2.11: Export and import my save

As a player,
I want to keep a copy of my save and restore it,
So that my run survives a browser wipe or a new phone.

**Acceptance Criteria:**

**Given** settings
**When** the player exports
**Then** they get a file containing the save (not the settings or intro flag)

**Given** an import
**When** the file isn't a valid swarm save
**Then** `THAT FILE ISN'T A SWARM SAVE.` shows and nothing changes
**And** when it is valid, a confirm sheet states that it replaces the current run and needs `HoldToConfirm`; the imported save is migrated to the current version before it loads

**Covers:** AR6 (export/import), UX-DR32 (export/import), UX-DR33 (import)

### Story 2.12: The browser keeps my save

As a mobile player,
I want the browser not to delete my run after a week away,
So that Safari's storage limits never end a run.

**Acceptance Criteria:**

**Given** the first meaningful play (for example, reaching Colony)
**When** it happens
**Then** the game calls `navigator.storage.persist()` once where supported, and logs the result

**Given** a mobile browser that is not running the installed app
**When** the player reaches the same point
**Then** a one-time hint explains adding the game to the home screen (home-screen web apps are exempt from Safari's 7-day storage cap), remembered outside the save

**Covers:** AR6 (durability)

### Story 2.13: The game installs and plays offline

As a player on a train,
I want the game to open with no connection,
So that playing never needs the network.

**Acceptance Criteria:**

**Given** vite-plugin-pwa (≥ 1.3, checked against Vite 8 with Context7) configured in `vite.config.ts`
**When** the site is built
**Then** it has a manifest with `display: "standalone"` and portrait orientation, and a service worker that precaches every asset
**And** a Playwright test loads the game once, goes offline and reloads, and the game plays

**Given** a new version deployed while a session is open
**When** the service worker sees it
**Then** it activates on the next cold start and never reloads the page mid-session

**Covers:** AR13 · NFR6, NFR10

### Story 2.14: Notifications have a seam but no web implementation

As the owner,
I want a place for a future store build's notifications,
So that adding them later needs no rework, while the web build never depends on them.

**Acceptance Criteria:**

**Given** a `Notifications` interface in `src/platform/` (schedule and cancel at predicted times)
**When** the web build runs
**Then** it uses a no-op implementation, never requests notification permission, and shows no notifications toggle
**And** no game layer imports it, and a test asserts that no game outcome changes whether the service is present or not

**Covers:** FR26, AR12 (notifications)

## Epic 3: Phases 1–3 pace right and never soft-lock

Phases 1–3 are reproducible, integer-clean and tuned against the GDD targets, and a CI test proves every guard is reachable.

### Story 3.1: Randomness is seeded and saved

As a developer reproducing a reported bug,
I want every random outcome to come from a seed stored in the save,
So that the same save and seed replay the same battles and events.

**Acceptance Criteria:**

**Given** `src/utils/rng.ts` (a small 32-bit seeded generator) and its state in `GameState`, added by a numbered migration that seeds existing saves
**When** a system needs randomness (battles, enemy scaling, decision timing, expedition and exploration outcomes, map generation)
**Then** it takes the generator state through the tick context and returns the advanced state; no `Math.random` remains in `src/systems/` or `src/sim/`, and the boundary test's known-exception list for it is empty
**And** two runs from the same state and seed produce identical states (unit test), while UI-only effects may still use `Math.random`

**Given** combat tests
**When** they run
**Then** they pass a fixed seed and still assert outcome sets (`victory | defeat | draw`), never one specific outcome

**Covers:** AR9 · ADR 0005

### Story 3.2: Balance lives in data files, in milliseconds

As a designer tuning pacing,
I want every number in typed data files with explicit units,
So that tuning never means hunting through system code or guessing what a "tick" is.

**Acceptance Criteria:**

**Given** `src/data/constants.ts` and one `src/data/balance/<system>.ts` per system, each an `as const` object
**When** this story lands
**Then** costs, rates, timers and caps for Phases 1–3 (hatch, mature and train times, role yields, upkeep, scale penalty, building costs and soft cap, Click Power, enemy scaling, decision timing) are read from these files, durations are named `…Ms` and rates `…PerSec`, and no balance value is expressed in ticks
**And** each converted duration keeps today's real-time behavior at 20 Hz (for example, a 50-tick hatch becomes 2 500 ms), with the conversion noted in the file, so this story changes no pacing

**Given** the unit tests
**When** they need a balance number
**Then** they import it from `data/balance/`; phase-guard targets stay only in `transitions.ts`; the boundary test fails on balance literals in `systems/`

**Covers:** FR40 (time units), AR19, AR20 (units) · FR5, FR6 (moved to data)

### Story 3.3: Every resource and cost is a whole number

As a player,
I want every count to be a whole ant, a whole seed, a whole crystal,
So that the colony stays physical.

**Acceptance Criteria:**

**Given** a property test that runs random seeded states through random ticks, actions and catch-ups
**When** it checks the state after each step
**Then** every value in `state.resources` satisfies `Number.isInteger` and is ≥ 0

**Given** every cost table in `data/balance/`
**When** a test scans them
**Then** every cost is a non-negative integer; `darkMatterDetection: { antimatter: 0.1 }` becomes an integer cost
**And** entropy is treated as a 0–100 meter outside `state.resources`, shown rounded, never spent

**Covers:** FR34, AR20 (integer property test)

### Story 3.4: Workers gather wood, forage nectar and dig stone

As a Colony player,
I want my workers to produce wood, stone and nectar,
So that buildings are buyable long before I find territory.

**Acceptance Criteria:**

**Given** a new Forage role and new yields for Gather and Dig in `data/balance/roles.ts`
**When** workers are assigned in Phase 2
**Then** Gather produces food and wood, Forage produces nectar, and Dig raises nest capacity and produces stone; each yield is floored when credited
**And** a unit test shows wood, stone and nectar each increase in Phase 2 from worker roles alone, with no territory

**Given** an existing save
**When** it loads
**Then** a numbered migration adds `forage: 0` to the assigned roles; the WRKR tab shows the Forage row automatically (from the role data)
**And** territory still adds to wood, stone and nectar from Phase 4

**Covers:** FR3, FR36

### Story 3.5: Buildings unlock in Colony

As a Colony player,
I want to build Barracks, Walls and Warehouse in Phase 2,
So that Colony has upgrades to spend on.

**Acceptance Criteria:**

**Given** the tab registry and phase content
**When** the player is in Colony
**Then** Barracks, Walls and Warehouse are listed and buyable in BUILD, and Silk Weaving, Chitin Armory and Venom Lab appear from Combat
**And** building costs stay `floor(base × growth^level)` with the soft cap above Lv.5 (values from `data/balance/buildings.ts`)

**Given** each building available in a phase
**When** a test checks its cost
**Then** every resource in the cost has a producer unlocked in that phase or earlier

**Covers:** FR7

### Story 3.6: No feature consumes a resource the player can't yet produce

As a player,
I want everything I can unlock to be payable,
So that I never meet a cost I have no way to meet.

**Acceptance Criteria:**

**Given** the content tables (buildings, research, mutations, equipment, ships, Legacy nodes) and a producer table (resource → earliest phase it can be produced)
**When** the catch-22 test runs
**Then** it fails if any feature's cost includes a resource whose earliest producer unlocks after that feature
**And** the scout-ship bootstrap through the 10% expedition space drops counts as a producer for void crystals

**Covers:** FR37

### Story 3.7: A headless simulated player

As a designer,
I want to run the real game with no browser,
So that pacing and soft-locks can be measured automatically.

**Acceptance Criteria:**

**Given** `src/sim/` with `SimRunner`, `CheckInSchedule`, `PlayerPolicy` and `Probes`
**When** a run starts from a seed and an initial state
**Then** it advances time only through `resume(elapsedMs)` and applies moves only through `actions/`, with no DOM, no sim-only shortcuts and no mocked systems (boundary test: `sim/` imports no `ui/`, `platform/` or DOM)
**And** the default policy follows `getNextAction`, rebalances roles and taps CONTINUE when the goal is met; it also performs the goal verbs that are not purchases, through the same actions a player uses: in Egg Laying it lays eggs during each check-in (tapping is the only egg source before automation), it assigns a GUARD when a goal condition needs one, and in Combat it trains soldiers and fights; decision events do not fire

**Given** the probes
**When** a run ends
**Then** they report the time each phase was entered, the number of actions per check-in and the decisions available per check-in

**Covers:** AR15 (runner, policy, probes)

### Story 3.8: CI proves every MVP phase goal is reachable

As the owner,
I want a test that fails when a phase can't be finished,
So that no balance change ever ships a soft-lock.

**Acceptance Criteria:**

**Given** `tests/sim/reachability.test.ts`
**When** it runs in `pnpm test`
**Then** for each of Egg Laying, Colony and Combat, starting at that phase's entry state, the guard is met within a generous ceiling (for example 10× the GDD target, set in the test file, not the target itself) without prestige
**And** it uses a fixed seed, asserts `reached === true` and `prestiged === false`, and fails if the run stalls (no progress in any guard condition across a full simulated day) (decision #111: a rise at any check-in counts; spending a goal stock is not a stall)

**Covers:** FR33 (soft-lock), FR39 · NFR12

### Story 3.9: A pacing report against the GDD targets

As a designer,
I want a table of simulated phase durations next to the targets,
So that I can see what to tune without putting balance numbers in tests.

**Acceptance Criteria:**

**Given** `pnpm sim`
**When** it runs (outside CI)
**Then** it prints, per MVP phase, the active-play time and the real-time duration for a player checking in about 6 times a day, next to the GDD targets (Phase 1: 3–5 min active; Phase 2: 20–40 min active, within day 1; Phase 3: days 2–3)
**And** it also reports the share of eggs from tapping in the first 2 min and after Colony, the median actions per check-in, and every check-in where nothing was affordable within about 4 h (a pacing defect)

**Covers:** AR15 (report), FR40 (measurement)

### Story 3.10: Play telemetry stays on the device

As a playtester,
I want my play to be measured locally and shared only when I choose,
So that the owner can tune pacing without the game calling home.

**Acceptance Criteria:**

**Given** a telemetry ring buffer outside the save
**When** the player plays
**Then** it records time per phase, check-in length and decisions available per check-in, with a fixed maximum size
**And** "export telemetry" in settings downloads it as a file; the game makes no network request (Playwright asserts no outgoing requests during play)

**Covers:** FR38 · NFR10

### Story 3.11: Tune Phases 1–3 to the target curve

> **Superseded targets (2026-11-23):** the first-week session shape and gates replace this story's targets; Story 9.9 and batch 2 re-tune against them.

As a mobile player,
I want Phase 1 in a few minutes, Colony within my first day and Combat over the next two,
So that the first days feel like steady discovery.

**Acceptance Criteria:**

**Given** the pacing report from Story 3.9
**When** balance values in `data/balance/` are tuned (and phase-guard targets in `transitions.ts` if needed)
**Then** the report's simulated durations fall within the GDD's Phase 1–3 targets, and no check-in in the run leaves the next affordable item more than about 4 h away
**And** upkeep, starvation and capacity still bite: the report shows at least one food-critical and one capacity-critical moment in Phase 2

**Given** the changes
**When** CI runs
**Then** the reachability test still passes, no test hard-codes a tuned number, and the story file records the before and after report
**And** the agent tunes autonomously: if a target can't be met by balance values alone, it gets as close as it can, keeps every invariant green, and explains the remaining gap in the PR description

**Covers:** FR40 (tuning) · FR4, FR5, FR6 (tuned)

## Epic 4: Every MVP phase is worth playing

Phases 1–3 each meet the depth bar, and Combat meets the combat interest bar.

### Story 4.1: Enemies show a trait before the fight

As a Combat player,
I want to see what I'm about to fight and what it's strong against,
So that preparing for a battle is a decision, not a gamble.

**Acceptance Criteria:**

**Given** `data/content/enemies.ts` listing enemy types (today's `red_ant`, `termite`, `spider`, `beetle`, `wasp`, `scorpion` as the starting set), each with a trait such as thick shell, swarm or venom resistance, and the stats that trait affects
**When** the next enemy is created with the seeded generator
**Then** at least 3 types can appear in Phase 3, and the enemy card shows its type and trait before the player commits (`ARMORED BEETLE · THICK SHELL`)
**And** enemy strength still scales sub-linearly with battles won (exponent in `data/balance/combat.ts`)

**Given** the combat simulation over a fixed set of builds (soldier count, equipment levels, mutations)
**When** each build fights each Phase 3 enemy type with a fixed seed set
**Then** no single build has the best win rate against every type (test asserts this relation, not specific rates)

**Covers:** FR12 (types and traits), UX-DR26 (trait on the card)

### Story 4.2: Equipment and mutations counter traits

As a Combat player,
I want each upgrade to answer some enemies better than others,
So that what I buy depends on what I face.

**Acceptance Criteria:**

**Given** weapons and armor (Lv.1–5) and the 6 mutations
**When** their effects are defined in `data/balance/combat.ts`
**Then** each one is marked as strong against at least one trait and gives no bonus, or a weaker one, against at least one other
**And** a pure `counterFor(cause)` returns the cheapest owned-or-buyable counter card for a battle cause, for the battle summary to use

**Given** Phase 3's currencies (food, silk, chitin, venom)
**When** a test lists Phase 3 purchases by currency
**Then** each combat-drop currency has at least two purchases competing for it

**Covers:** FR9, FR10, FR12 (counterplay)

### Story 4.3: Every battle explains its result

As a player who just lost a fight,
I want one line telling me why,
So that I know what to change before the rematch.

**Acceptance Criteria:**

**Given** `BattleSystem` resolving a battle
**When** it ends
**Then** the outcome is `victory`, `defeat` or `draw` (today's max-rounds case, where the enemy flees, becomes an explicit draw), with a typed `BattleCause` (for example `trait_beat_mutation`, `outnumbered`, `equipment_gap`), emitted as `battle_completed`
**And** silk, chitin and venom drop only on victory (asserted)

**Given** a completed battle
**When** the battle summary sheet opens
**Then** it shows VICTORY, DEFEAT or `DRAW · THEY RETREATED.`, losses, drops and one cause line in the colony's voice (`THEIR SHELLS TURNED YOUR VENOM.`), and `> CHANGE → <card>` opens the card `counterFor(cause)` returns (Story 4.2)
**And** when that card is unaffordable it shows its shortfall, and a cheaper counter is suggested if one exists

**Covers:** FR8 (draw), FR11, FR12 (summary), UX-DR25

### Story 4.4: A bigger army has a real cost

As a Combat player,
I want every soldier to cost the colony something ongoing,
So that "train the maximum and wait" is not always the best play.

**Acceptance Criteria:**

**Given** combat soldiers
**When** they exist
**Then** each costs a worker to train and food upkeep while alive (values in `data/balance/combat.ts`), shown on the WAR segment next to the soldier count
**And** a starving colony trains no new soldiers

**Given** the pacing harness
**When** the max-army policy and the default policy both play Combat from the same seed
**Then** the report shows at least one point where the max-army colony is food-critical while the default is not; the reachability test still passes for both
**And** (restated by Story 9.15, owner decision 2026-11-24, #478) once food has a limit, the target is relative: the max-army colony spends at least as many Combat check-ins food-critical as the default one (Story 9.15), and more once Combat spans days 2–7 (Story 9.18)

**Covers:** FR12 (army trade-off)

### Story 4.5: Three decision events for each MVP phase

As a player,
I want events that fit the phase I'm in,
So that each phase brings its own dilemmas.

**Acceptance Criteria:**

**Given** `data/content/decisions.ts`
**When** a test groups events by phase
**Then** Egg Laying, Colony and Combat each have at least 3 events unique to that phase, each with 2 choices whose cost or risk is visible on the sheet
**And** every event has an ignore policy: across the MVP set there is at least one free, one costly and one unavoidable event (Beetle Sighting costly; `OVERCROWDING.` unavoidable, as in EXPERIENCE Flow 4)

**Given** any event's choices and ignore outcome
**When** `applyChoice` runs on random states
**Then** resources stay integers ≥ 0, workers never go negative, and no outcome wipes the colony

**Given** that this story needs new content
**When** the agent writes it
**Then** each addition serves at least one pillar (P1–P4), follows the colony voice (UX-DR42: upper case, present tense, no exclamation marks), names nothing from a later phase, and keeps every resource producible before it is consumed (Story 3.6)
**And** the PR description lists every addition with the pillar it serves and why it isn't strictly dominated, and the reachability test (Story 3.8) still passes

**Covers:** FR13 (content), FR14

### Story 4.6: Egg Laying has choices worth making

As a new player,
I want more than one thing to buy in my first minutes,
So that Phase 1 teaches spending, not just tapping.

**Acceptance Criteria:**

**Given** Phase 1's purchasables (Click Power plus the additions this story makes)
**When** a test lists them
**Then** there are at least 4, competing for Phase 1's currencies, and none is strictly dominant (no item costs the same or less and gives at least as much on every effect as another)
**And** Click Power remains the only tap upgrade; the additions improve hatching, upkeep or capacity, and appear in Phase 1's critical-path table

**Given** that this story needs new content
**When** the agent writes it
**Then** each addition serves at least one pillar (P1–P4), follows the colony voice (UX-DR42: upper case, present tense, no exclamation marks), names nothing from a later phase, and keeps every resource producible before it is consumed (Story 3.6)
**And** the PR description lists every addition with the pillar it serves and why it isn't strictly dominated, and the reachability test (Story 3.8) still passes

**Covers:** FR19 (Phase 1 upgrades)

### Story 4.7: Colony has choices worth making

As a Colony player,
I want several buildings and research projects pulling on the same resources,
So that how I spend shapes my colony.

**Acceptance Criteria:**

**Given** Phase 2's buildings and research
**When** a test lists them by currency
**Then** there are at least 4 purchasables competing for Phase 2's currencies, at least two of which compete for the same currency, and none is strictly dominant
**And** Phase 2's critical-path table lists them in the order the next-action rule should prefer

**Given** that this story needs new content
**When** the agent writes it
**Then** each addition serves at least one pillar (P1–P4), follows the colony voice (UX-DR42: upper case, present tense, no exclamation marks), names nothing from a later phase, and keeps every resource producible before it is consumed (Story 3.6)
**And** the PR description lists every addition with the pillar it serves and why it isn't strictly dominated, and the reachability test (Story 3.8) still passes

**Covers:** FR19 (Phase 2 upgrades)

### Story 4.8: Combat has choices worth making

As a Combat player,
I want equipment, mutations and combat buildings to compete,
So that there is no single build to copy.

**Acceptance Criteria:**

**Given** Phase 3's equipment, mutations and combat buildings
**When** a test lists them
**Then** there are at least 4 purchasables competing for Phase 3's currencies, none strictly dominant
**And** Phase 3's critical-path table lists them, and the combat-build test from Story 4.1 still finds no build best against every enemy type

**Given** that this story needs new content
**When** the agent writes it
**Then** each addition serves at least one pillar (P1–P4), follows the colony voice (UX-DR42: upper case, present tense, no exclamation marks), names nothing from a later phase, and keeps every resource producible before it is consumed (Story 3.6)
**And** the PR description lists every addition with the pillar it serves and why it isn't strictly dominated, and the reachability test (Story 3.8) still passes

**Covers:** FR19 (Phase 3 upgrades)

### Story 4.9: Each phase has a story beat on entry and near its goal

As a player,
I want a short line when a phase begins and when its goal is in sight,
So that the colony's story moves with my progress.

**Acceptance Criteria:**

**Given** `data/content/narrative.ts` with an entry beat and a near-goal beat for each MVP phase, in the colony's voice (`THE FIRST WORKER STIRS.`)
**When** a phase is committed
**Then** its entry beat types in during the reveal and is written to the log
**And** when the goal progress first passes a threshold (in `data/balance/`), the near-goal beat is written once per run, recorded in the save so it never repeats after a reload

**Given** that this story needs new content
**When** the agent writes it
**Then** each addition serves at least one pillar (P1–P4), follows the colony voice (UX-DR42: upper case, present tense, no exclamation marks), names nothing from a later phase, and keeps every resource producible before it is consumed (Story 3.6)
**And** the PR description lists every addition with the pillar it serves and why it isn't strictly dominated, and the reachability test (Story 3.8) still passes

**Covers:** FR19 (narrative beats)

### Story 4.10: Automation takes over verbs I've already learned

As a player,
I want to hand a repeated job to the colony once I've done it myself,
So that allocation stays the skill and tapping doesn't.

**Acceptance Criteria:**

**Given** each automatable verb the player performs by hand (egg laying, soldier training, recruitment; hatching has no manual action, and the automation research Basic Incubation, Queen's Pheromones and Thermal Regulation already add an automatic egg-laying rate in the code today, so "hatching" automation means egg laying)
**When** the player has performed it manually N times (N in `data/balance/`, starting at 10) or has reached the following phase
**Then** an automation target row appears under that verb: `KEEP [−] N [+] IN TRAINING` with an `[AUTO]` toggle (inverse when on)

**Given** automation on with a target
**When** the game runs, in the foreground or offline
**Then** the colony works toward the target and shows `holding at N`, or a `warn` reason (`food short`, `no free workers`) when it can't, and never spends past the target
**And** the manual-performance count is saved (numbered migration), and automation never answers decision events

**Given** that this story needs new content
**When** the agent writes it
**Then** each addition serves at least one pillar (P1–P4), follows the colony voice (UX-DR42: upper case, present tense, no exclamation marks), names nothing from a later phase, and keeps every resource producible before it is consumed (Story 3.6)
**And** the PR description lists every addition with the pillar it serves and why it isn't strictly dominated, and the reachability test (Story 3.8) still passes

**Covers:** FR16, UX-DR16

### Story 4.11: Each MVP phase passes the depth bar

As the owner,
I want a test that checks the depth bar for Phases 1–3,
So that "the phase is complete" is a fact, not a feeling.

**Acceptance Criteria:**

**Given** the content tables
**When** `tests/unit/depthBar.test.ts` runs
**Then** for each of Egg Laying, Colony and Combat it asserts at least 3 unique decision events, at least 4 competing purchasables with none strictly dominant, an entry beat and a near-goal beat, and a goal readout with one condition row per guard condition
**And** for Combat it also asserts at least 3 enemy types with traits, a battle cause for every outcome, and that soldiers cost food upkeep

**Covers:** FR19 (verification), FR12 (verification), FR14

## Epic 5: Prestige gives every run a clean start

Prestige wipes the run except LP, Legacy upgrades, lifetime stats and the victory record (#192), and old saves migrate.

### Story 5.1: The prestige condition is data and shows what's missing

As a player nearing prestige,
I want to see which requirements are still unmet,
So that I can plan for it.

**Acceptance Criteria:**

**Given** the prestige unlock check (already in `PrestigeSystem.isPrestigeAvailable`: Barracks, Walls and Warehouse at Lv.5; lifetime food, wood, stone and nectar thresholds)
**When** this story lands
**Then** the levels and thresholds come from `data/balance/prestige.ts`, and `isPrestigeAvailable` and `getUnmetRequirements` read them, so the two can never disagree (a property test asserts `isPrestigeAvailable(s) === (getUnmetRequirements(s).length === 0)`)
**And** the LOG → LEGACY section appears exactly when the condition is first met, stays once revealed, and lists unmet requirements in the colony's voice

**Covers:** FR28

### Story 5.2: Spending Legacy Points never lowers my production bonus

As a player who prestiged,
I want my production bonus based on all the LP I've ever earned,
So that buying Legacy upgrades never makes me weaker.

**Acceptance Criteria:**

**Given** `state.prestige.lifetimeLpEarned`, added by a numbered migration that initializes it to LP held plus LP already spent on Legacy upgrades
**When** a prestige awards LP
**Then** `lifetimeLpEarned` rises by the award, and LP is still computed as `floor(log10(totalFoodProduced) × phaseScore / 10)` plus the entropy bonus, with constants in `data/balance/prestige.ts`
**And** `productionMultiplier` uses `lifetimeLpEarned` (+15% per LP) instead of LP currently held

**Given** any Legacy purchase
**When** it spends LP
**Then** the production multiplier is unchanged (property test over random states and purchases)

**Covers:** FR29

### Story 5.3: Prestige wipes the run

As a player starting a new run,
I want every run to start clean,
So that each run revisits every phase and faster replays come from Legacy upgrades I can see.

**Acceptance Criteria:**

**Given** a state where prestige is available
**When** the player prestiges (through `HoldToConfirm`)
**Then** every resource, including void crystals, antimatter, dark matter and survey data, plus buildings, research (including the offline-efficiency research), mutations, equipment, territory, expeditions, ships, explorations, the goal latch and any open decision event are reset to their initial values, except what owned Legacy upgrades grant (starting resources, Phase Skip)
**And** LP, `lifetimeLpEarned`, purchased Legacy upgrades (including the offline-efficiency and cap upgrades), lifetime statistics and the victory record are unchanged (property test over random pre-prestige states)

**Given** the new run
**When** it starts
**Then** the phase is Egg Laying, or Colony when Phase Skip is owned (as today; Story 5.6 later restricts it), and the log reads `A QUEEN, AGAIN.` with no title cinematic; settings are untouched

**Covers:** FR30 (wipe)

### Story 5.4: Saves that carried space resources across prestige migrate

As a player with a save from before the rework,
I want my current run to follow the new prestige rules,
So that leftover space resources don't let me skip Space's decisions.

**Acceptance Criteria:**

**Given** a save from before this story, with at least one prestige and a current phase before Space
**When** it loads
**Then** a numbered migration sets void crystals, antimatter, dark matter and survey data to 0, because in a run that hasn't reached Space they can only have been carried over
**And** a save whose current run is in Space or Transcendence, or that has never prestiged, keeps its space resources unchanged

**Given** fixtures for both cases in `tests/saves/`
**When** the migration test runs
**Then** both migrate and load, and LP, Legacy upgrades, lifetime stats and the victory record are unchanged

**Covers:** FR30 (migration)

### Story 5.5: The victory record is a record, not a reward

As a player who has won,
I want my victory kept forever,
So that I can see it without it changing how my next run plays.

**Acceptance Criteria:**

**Given** `victoryAchieved` (kept across prestige, as today)
**When** any system runs
**Then** no system, guard, cost or unlock reads it (boundary test: only `ui/` selectors and the save reference it)
**And** two states identical except for `victoryAchieved` produce identical states after any sequence of ticks and actions (property test)

**Given** LOG
**When** the victory is recorded
**Then** the lifetime stats show it as a permanent entry

**Covers:** FR31

### Story 5.6: Phase Skip never skips a phase I haven't completed

As a player buying Phase Skip,
I want it to skip only phases I've already played through,
So that every phase is played at least once.

**Acceptance Criteria:**

**Given** `lifetime.phasesCompleted`, added by a numbered migration that derives it from the save's recorded history (each prestige implies the phases its requirements need; missing information means "not completed")
**When** `commit` moves the run out of a phase
**Then** that phase is added to `phasesCompleted`, which survives prestige

**Given** Phase Skip owned
**When** a new run starts
**Then** the start phase is never later than the first phase not in `phasesCompleted` (property test over random histories)

**Covers:** FR32

## Epic 6: Expansion, the main game, and the victory

Expansion is the main game: weeks 2–6 of check-ins (about 5 weeks), playable one-handed in portrait, meeting the depth bar, and ending in the victory (GDD decisions #64–#65). Written by the run-all-stories session (decision #67, 2026-11-28) after Epic 9 shipped.

**Where it starts (the code on 2026-11-28).** The surface exists but can't be played: no tile is ever claimed, so every claim is refused (`TerritorySystem.claimTile` needs a claimed neighbour, and nothing sets the first); expeditions last seconds and only bump `territory.ownedTiles` without revealing a tile; territory income is `0.5 × every worker × every claimed tile` a second (about 750 wood/s from one forest tile at 1,500 workers); FRONT → MAP is the vanilla `MapPanel` canvas, which never redraws; Expansion has no decision event, building, beat or research of its own; its goal is 5,000 workers and 5,000 food; and the simulated player has no Expansion move, so its post-week check-ins last 10 s (gate 3, #507). The victory is still set at Transcendence.

**The binding rule (GDD *Difficulty Curve*, decisions #64–#66):** for the *Session Shape* player, Expansion ends in weeks 5–7 (days 29–49; target day 42), with the ending sequence (≤ 5 min) and the victory; its check-ins have a median of 90–120 s, a decision in every one, and none idle. Every story that changes balance keeps gates 1 and 2 and the first-week bounds (Stories 9.16, 9.18, 9.28) and asks for the `pnpm sim` verdicts before and after; every story that adds an Expansion action adds the simulated player's move for it, through the same intent. Order: measure first (6.1), make the surface playable (6.2–6.6), give it its choices (6.7–6.8), its goal and ending (6.9–6.11), its look (6.12), then tune (6.13).

### Story 6.1: The pacing report measures the main game and the endgame

As the developer,
I want `pnpm sim` to play past the first week and judge Phases 4–6 against their targets,
So that every Epic 6 and Epic 7 story is measured against the weeks it must fill.

**Acceptance Criteria:**

**Given** `pacingTargets` (`src/data/balance/pacing.ts`)
**When** the Phase 4–6 targets are added
**Then** `phases` gains Expansion (finish on days 29–49, target day 42) and Space (finish, which is Transcendence reached, on days 57–77, target day 70), as data from the GDD *Difficulty Curve* (decisions #64–#66); Transcendence gets no finish row (it is a loop); `PhaseTarget` is extended with an optional post-week check-in target (median 90–120 s, every check-in with a decision), set for Expansion and Space; no number is restated in a test
**And** `pacingReportDefaults.days` becomes at least 77; the first-week schedule's steady check-ins after day 7 are unchanged

**Given** the report
**When** it runs to its default length
**Then** it prints, for Expansion and Space, the day each was entered and ended, its played and real time, and a verdict (FAST, ok, SLOW, open) against its window, plus per phase the check-in median, the share with a decision and the idle check-ins; gate 3 is judged over every check-in after day 7 to the end of the run
**And** the "Later phases (no GDD target in the MVP)" section is replaced by these rows; a phase never reached reads `not reached`, never a pass

**Given** CI
**When** the sim tests run
**Then** the default 77-day run is not part of CI; the sim tests use a reduced `days` and assert invariants only; `pnpm sim --days <n>` still works

**Given** the report today
**When** this story lands
**Then** its PR prints the current verdicts as the epic's baseline (nothing is tuned here)

**Covers:** FR65 (Phases 4–6), FR53 · #507 (measured)

### Story 6.2: The surface can be claimed

As a player entering Expansion,
I want my nest to stand on the map and the tiles around it to be there to claim,
So that the surface is a place I can grow into.

**Acceptance Criteria:**

**Given** Expansion is entered (CONTINUE from Combat) or a save already in Expansion or later loads
**When** the map is ready
**Then** the home tile (named in `data/balance/territory.ts`, near the map's centre) is claimed and revealed with its eight neighbours, once (a numbered save migration fixes saves already past Combat); `territory.ownedTiles` is derived from `mapTiles` (claimed count), never counted on its own
**And** the map stays generated from the run's seeded stream, and `createEmptyMap` uses the same `y*8+x` index as `MapSystem` (the E2E seeds that copy it migrate in the same PR)

**Given** the tile table
**When** it moves to data
**Then** terrain weights, yields and risks live in `data/balance/territory.ts`, names and lines in `data/content/territory.ts`; the yield unit is whole resources a second per worker posted (FR53's per-tick ambiguity resolved as per second, the unit the code applies); forest yields wood, meadow food, mountain stone, empty nothing, and an enemy-nest tile can't be claimed (raided in Story 6.6)
**And** until Story 6.3, claimed tiles bring in nothing: the old "every worker × every tile" territory bonus goes in this story (so claiming can't flood a stock)

**Given** a revealed, unclaimed, non-nest tile next to a claimed one
**When** the player claims it (`actions.claimTile`, `Result`)
**Then** it costs a claim price that rises with the tiles owned (food and wood, `data/balance/`), the tile becomes claimed, its neighbours are revealed, and `claimTile` no longer mutates its input (one spread write); refusals explain themselves (`not_adjacent`, `hidden`, `cannot_afford`, `already_owned`, `locked` for a nest)

**Given** the simulated player in Expansion
**When** it looks
**Then** it claims the best affordable frontier tile through the same intent, and the report prints tiles owned per day

**Covers:** FR48, FR53 (units) · Pillar 1

### Story 6.3: Outposts put workers on the land

As a player with claimed tiles,
I want to post workers to each tile so it brings in its resource,
So that splitting the workforce across the surface is the skill of Expansion.

**Acceptance Criteria:**

**Given** a claimed tile other than home
**When** the player posts workers to it (`actions.postWorkers(tile, delta)`, `Result`; a stepper in the tile's peek from Story 6.4, a row per outpost until then)
**Then** posted workers leave the free pool, each brings in its terrain's yield a second (Story 6.2's unit), up to a per-tile cap (`outpostCap` in `data/balance/territory.ts`); posted workers count for upkeep and **not** for nest crowding (they live on the surface: a relief valve that costs their work in the nest)
**And** the state stores posted workers per tile (`mapTiles[i].posted`, a numbered save migration adds 0); invariant (property test): posted + role + free workers equals the worker count, and no resource ever becomes fractional

**Given** the yields
**When** territory income is computed
**Then** it comes only from posted workers, through the same rates offline (any step length gives the same income); the resource sheet's food block names outposts where meadows bring food (Story 9.12); starvation's death order (Story 9.16) treats workers posted to a non-food tile as non-food roles and those on a meadow as food bringers

**Given** WRKR
**When** Expansion is open
**Then** one line shows `OUTPOSTS <n> WORKERS ON <n> TILES` with a jump to MAP

**Given** the simulated player
**When** workers are free and a claimed tile is under its cap
**Then** it posts them through the same intent, by the colony's scarcest resource; gates 1 and 2 still pass (before and after verdicts in the PR)

**Covers:** FR48 · Pillar 3 (allocation) · Pillar 1

### Story 6.4: FRONT → MAP works one-handed

As a player on a phone,
I want the map to be a grid of tiles I tap to look at, with the actions in a sheet,
So that a mis-tap never spends anything and every tile is reachable with a thumb.

**Acceptance Criteria:**

**Given** FRONT → MAP in Expansion
**When** it renders
**Then** it is a Preact view (ADR 0004, replacing the vanilla `MapPanel` canvas) reading only `select*` selectors: an 8×8 grid of 40 px tiles with 2 px gaps, each a button labelled with its terrain and state (claimed with posted workers, frontier, hidden `?`), and with only home's neighbours revealed `SEND SCOUTS TO SEE.` (UX-DR44)
**And** the E2E specs keep their hooks where they still apply (`[data-tile]`, `[data-x]`, `[data-y]`) or migrate in the same PR

**Given** a tap on a tile
**When** it lands
**Then** it selects the tile (inverse video) and opens a peek sheet with its terrain, yield, risk and the actions available for it, listed from a table (CLAIM and the outpost stepper now; Story 6.5 adds EXPEDITION, Story 6.6 adds RAID), each with its price or reason; a tap never commits; tapping another tile retargets; the selected tile sits at least 16 px above the sheet; FRONT's primary is hidden while the peek is open

**Given** a content width below 352 px
**When** the map overflows
**Then** tiles stay 40 px, the map pans, and a `[◂ ▸ ▴ ▾]` pan control appears (no drag needed); a Playwright spec at 360×512 and at 320 px shows no horizontal page scroll and every tile reachable

**Given** the map's look
**When** it draws
**Then** it uses the Expansion palette and code-drawn terrain glyphs in the line glyph set (ADR 0042: forest, meadow, mountain, empty, enemy nest, home), never colour alone

**Covers:** FR48 · UX-DR44 · FR43 (terrain glyphs)

### Story 6.5: Expeditions go somewhere and come back with news

As a player planning a check-in,
I want to send a party to a tile and have it come back later with what it found,
So that each check-in starts with results and ends with a plan.

**Acceptance Criteria:**

**Given** a hidden or revealed tile
**When** the player sends an expedition to it (EXPEDITION in the tile's peek, with steppers for scouts and warriors bounded by those held; Barracks caps how many can be recruited)
**Then** it takes real time scaled by the distance from the nearest claimed tile (minutes to hours, `data/balance/territory.ts`), uses one of the three slots, and the MAP primary reads `3 of 3 out · back in 14m` when they are full (UX-DR45)
**And** the expedition stores its target tile and end time (a numbered save migration moves in-flight expeditions from their `destination` string to a tile); catch-up resolves it with the same formula, seeded by the expedition's id, for any step length

**Given** an expedition returns
**When** it resolves
**Then** it reveals its target and the tiles around it (`discoverTiles` reveals real tiles and no longer touches `ownedTiles`), applies its loot on return with no tap (NFR14: whole amounts of its terrain's resource, and the 10% space drops kept, so void crystals, antimatter and dark matter are still first produced in Expansion; never silk, chitin or venom), and may lose scouts or warriors by its risk (Walls and warriors cut it, within a floor and a ceiling)
**And** a result sheet shows success / partial / failure, losses, loot and tiles revealed (UX-DR45); while away, the return summary counts them in one line

**Given** the simulated player
**When** a slot is free and a hidden tile borders the claimed land
**Then** it sends a party through the same intent, and the report prints expeditions per day and tiles revealed; the no-catch-22 test still passes

**Covers:** FR48, FR37 · UX-DR45 · Pillar 2

### Story 6.6: Enemy nests hold the best ground

As a player with an army,
I want to raid the enemy nests on the map,
So that Combat's soldiers have work in Expansion and the best tiles cost a fight.

**Acceptance Criteria:**

**Given** a revealed enemy-nest tile next to a claimed tile
**When** the player raids it with combat soldiers (RAID in its peek; `actions.raidNest(tile)`, `Result`)
**Then** the raid is a battle through the existing battle system against a nest enemy, its type shown before the raid (Story 4's traits), its strength growing with the nests taken (`nestsTaken` in state, a numbered save migration adds 0); losses cost soldiers as in Combat, and a won raid makes the tile claimed, with loot (combat drops and the tile's resource)
**And** a taken nest tile has a higher outpost yield and cap than any plain tile (the best ground), so raiding competes with claiming

**Given** the map's seed
**When** the map is generated
**Then** one enemy nest at the far edge is the rival queen's nest (in state, generated with the map), the strongest fight in Expansion, raidable only once the nests next to it are taken

**Given** the simulated player
**When** a raid's matchup favours its army (`assessMatchup`, as in Combat)
**Then** it raids through the same intent; Story 4.4's army trade-off still holds in Combat

**Covers:** FR48 · Pillar 2 · Pillar 4

### Story 6.7: Expansion has its own buildings

As a player in Expansion,
I want buildings that serve the surface,
So that every check-in has something worth buying that competes for the same stocks.

**Acceptance Criteria:**

**Given** BUILD in Expansion
**When** it renders
**Then** at least four new purchasables open (data in `data/balance/buildings.ts` and `data/content/buildings.ts`): a **Waystation** (raises `outpostCap`), a **Trail Network** (shortens expedition times), a **Watchtower** (cuts expedition and raid risk), and a **Granary** (raises the food limit by tiles owned); levels and costs in the surface's own stocks (wood, stone and food the outposts bring in)

**Given** the depth bar (`tests/unit/depthBar.test.ts`)
**When** it judges Expansion
**Then** its "own currencies" for Expansion are the stocks the outposts bring in (a recorded decision: Expansion's first-produced currencies are only the 10% space drops, so the Colony rule would count nothing); the test changes in this PR; none of the four is strictly dominant, and every price is payable from what Expansion produces before its guard (the no-catch-22 test covers Expansion)

**Given** the critical path (`data/content/criticalPath.ts`)
**When** Expansion's row is rewritten
**Then** it lists the new buildings in an order that serves the goal, and the next-action rule suggests them

**Given** the simulated player
**When** one is affordable
**Then** it buys through the same intent; verdicts before and after in the PR

**Covers:** FR53 (Phase 4 depth), FR7 · Pillar 4

### Story 6.8: Expansion has its own decisions and its story

As a player in the main game,
I want events and beats of Expansion's own,
So that the surface tells a story and asks me things the nest never did.

**Acceptance Criteria:**

**Given** decision events (`data/content/decisions.ts`)
**When** Expansion is open
**Then** at least three new events fire only in Expansion — a **border raid** on an outpost (send soldiers, or lose that outpost's yield for a while), a **migrating herd** (post workers to hunt it for food now, or let it pass), a **rival scouts' trail** (follow it to reveal tiles at risk to scouts, or cover it) — each with a cost on every choice (Pillar 4) and the same timer and offline rules as every event (never queued offline)

**Given** narrative beats
**When** the beat phases (`MVP_PHASES` in `data/content/narrative.ts`, and the depth bar's and reachability's phase lists) widen to Expansion
**Then** Expansion has an entry beat and a near-goal beat (Story 4.9's shape), the phase reveal text matches, and the reachability test's ceiling reads Expansion's target from `pacingTargets`

**Given** the depth bar
**When** it runs for Expansion
**Then** Phase 4 passes: at least 3 unique decision events, at least 4 competing purchasables (Story 6.7), the entry and near-goal beats, and the goal readout (the generic goal meter, from `transitions.ts`)

**Covers:** FR53 (Phase 4 depth), FR19 · Pillar 2

### Story 6.9: Winning the surface is Expansion's goal

As a player deep in the main game,
I want a clear finish: hold the surface and take the rival queen's nest,
So that the five weeks build toward one moment.

**Acceptance Criteria:**

**Given** `EXPANSION_TO_SPACE` (`src/phases/transitions.ts`, the only guard source)
**When** it is rewritten
**Then** its conditions are a share of the map claimed, a worker floor, and the rival queen's nest taken (Story 6.6), values in `transitions.ts`; a test asserts the guard is unmet with any one condition missing; worker targets still rise along the phase order (Story 9.9's property); the reachability test passes for Expansion with no prestige

**Given** the victory (decision #65)
**When** the goal is met and the player taps CONTINUE
**Then** the victory is recorded there (`victoryAchieved` and the `victory` event move from `SPACE_TO_TRANSCENDENCE` to this commit), the ending plays (Story 6.10), and the phase becomes Space; `SPACE_TO_TRANSCENDENCE` no longer sets the victory
**And** the specs and copy that tie the victory to Transcendence migrate in this PR: `tests/e2e/transcendence-victory.spec.ts`, the unit tests `victoryRecord`, `phases`, `Transcendence.test.tsx`, `LogTab`, `phasesCompleted` and `migrations`, `LifetimeStats`' `TRANSCENDED` row (it reads `THE SURFACE WON`), and the v34 migration's phase inference stays as it was for old saves

**Given** a save in Space or later with no victory recorded
**When** it loads
**Then** a numbered migration records the victory (it passed Expansion), with no ending replay; a save that won through Transcendence keeps its victory

**Covers:** FR33 (win), FR51 · decision #65

### Story 6.10: The ending

As a player who just won the surface,
I want an ending that feels like one,
So that the main game closes.

**Acceptance Criteria:**

**Given** the victory commit (Story 6.9)
**When** it lands
**Then** an ending overlay (the overlay layer, ADR 0014; its own kind) plays in at most 5 minutes: the map fills with the colony's colour tile by tile, the scene pulls back, and lines close the story (copy in `data/content/`); it can be skipped at any point after its first line, plays once (`lifetime.endingSeen`, a numbered save migration sets it for saves that already won), and under reduced motion it is a still sequence of its lines

**Given** the ending
**When** it plays
**Then** no sheet or decision opens over it (the overlay hold), the game keeps its state, and it passes axe and the spoken-tree check (Story 1.32)

**Covers:** FR51 · UX-DR53

### Story 6.11: After the victory, prestige or keep playing

As a player who has won,
I want to choose a new queen now or carry on into the endgame,
So that the endgame stays optional.

**Acceptance Criteria:**

**Given** the ending is over
**When** it closes
**Then** a sheet offers **PRESTIGE NOW** (a new queen, with the LP this run earned) and **KEEP PLAYING** (the colony is already in Space, the optional endgame); LOG → LEGACY's lifetime stats show the victory and the day it came

**Given** the prestige rule
**When** a run has passed Expansion (its phase is Space or later this run)
**Then** prestige is available in that run even if the building and lifetime thresholds are not met (a recorded decision; the GDD *Prestige and Reset Mechanics* section is updated in this PR); the victory record itself never unlocks it on a later run (it skips, unlocks or shortcuts nothing, GDD), and `prestigeCondition.test.ts` covers both

**Covers:** FR51, FR28, FR31

### Story 6.12: Expansion looks and sounds like itself

As a player arriving on the surface,
I want Expansion's icons and sounds to feel like a new place,
So that the reveal is a reward (Pillar 2).

**Acceptance Criteria:**

**Given** Epic 8's Phase 4 assets
**When** they are added
**Then** every Expansion resource and building has a line glyph (ADR 0042; code-drawn, no outside asset; the terrain glyphs came in Story 6.4), the map, its peeks and the ending use the Expansion palette (`[data-phase="expansion"]`, ADR 0043), and the glyph count test covers them

**Given** the sounds (ADR 0044)
**When** Expansion's moments happen
**Then** a claim, an expedition's return and a raid's result each have a synthesized cue in the game-feel table, within the rate limits and the mute rules

**Covers:** FR43 (Phase 4), FR42 · Epic 8 (Phase 4)

### Story 6.13: Tune Expansion to weeks 2–6

As the developer,
I want Expansion's values tuned together against the main game's targets,
So that the five weeks pace right and every check-in is worth opening.

**Acceptance Criteria:**

**Given** the Expansion values in `data/balance/` (claim prices, expedition times, outpost caps and yields, raid strength, building costs, event rates) and `EXPANSION_TO_SPACE`'s targets
**When** the agent tunes them against `pnpm sim` (default schedule and length, seeds 1–4)
**Then** Expansion ends on days 29–49 (target 42), with the ending; after day 7 the median check-in is 90–120 s and every check-in offers a decision (gate 3, #507 folded in), and no check-in is idle
**And** gates 1 and 2 and the first-week bounds (Stories 9.16, 9.18, 9.28) still pass

**Given** Expansion's critical moments
**When** the report judges them
**Then** each has a lower and an upper bound in `pacingTargets`: food-critical check-ins in Expansion (at least one, at most a share), and no stretch with every expedition slot idle longer than one check-in
**And** Colony's food-critical check-in (#532) and Colony's end margin past session 1 (#541) are restored if that can be done without breaking a gate, or reported again

**Given** gate 3 can't be met by values alone
**When** the agent tunes
**Then** it may add Expansion purchasables or recurring decision events (decision #31), each listed in the PR with its pillar; if a window still can't be met, it keeps the closest result and files a `needs-triage` issue with the verdicts (never widening a window)

**Given** the changes
**When** CI runs
**Then** the reachability test passes for every phase, no test hard-codes a tuned number, and the story file records the before and after report

**Covers:** FR53, FR65 · #507, #532, #541

**Tuning record (Story 6.13, `pnpm sim` default schedule and length, seeds 1–4):**

| Verdict | Before (main after 6.12) | After |
|---|---|---|
| Gate 1 | 1m 40s PASS on all four | 1m 40s PASS on all four |
| Gate 2 | day 7 PASS on all four | day 7 PASS on all four |
| Gate 3 median | 25s, 20s, 25s, 25s FAIL | 35s, 40s, 30s, 45s FAIL (#570) |
| Expansion ends | day 47, 49, never (seed 3), 46 | day 44, 40, 44, 39 (target 29–49, about 42) |
| Expansion food-critical | n/a | 106/223, 106/202, 83/222, 90/192: PASS |
| Every expedition slot idle, longest stretch | n/a | 2 on every seed: FAIL (#570) |
| Combat critical moments, army trade-off | PASS, holds | PASS, holds |
| Colony food-critical (#532) | 0: FAIL | 0: FAIL, reported again in #570 |
| Pacing defects | 0 | 0 |

The changes:
- Values: expedition base 1 h and +3 h a tile, up from 10 min and +20 min; claim growth 1.28, down from 1.3.
- The simulated player's habits:
  - it claims toward the rival queen's nest, nearest it within each terrain, and straight at it with `simBalance.beelineTiles` tiles left;
  - it trains soldiers in Expansion while a nest stands that its army can't yet beat.
- New bounds: `pacingTargets.expansionMoments` and the report line.

Seed 3 never finished Expansion before: its land never reached the rival's corner.

**Done when (Epic 6):** every Epic 6 story is closed; Phase 4 passes the depth-bar checklist; every map action works on a 360×640 touch viewport; finishing Expansion always records the victory, plays the ending and offers prestige; and the Story 6.13 sim run ends Expansion in weeks 5–7 with every gate passing.

## Epic 7: Endgame: Space and Transcendence

Optional endgame for players who want more: Space fills weeks 7–9 after the victory, Transcendence is reached in weeks 9–11 (target week 10) and is a replayable prestige loop (decisions #64–#66). Epic 8's Phase 5–6 icons, palettes and sounds are folded in (Story 7.11). Covers FR49, FR50, FR51 (Transcendence as a prestige loop), FR52, FR53 (Phase 5), UX-DR45 (star map, entropy meter) and UX-DR46. Planned by the run-all-stories session (decision #67); its decisions are #88–#93 in the GDD decision log.

### Story 7.1: The pacing report measures the endgame

As the developer,
I want `pnpm sim` to play Space and reach Transcendence, and to judge both against their weeks,
So that every later Epic 7 story is measured.

**Acceptance Criteria:**

**Given** the simulated player in Space
**When** it plays
**Then** it launches explorations and probes through the same intents a player uses (a slot free and the ship built), runs the research chain and the converter through the next-action rule, and buys the ship's levels; the report prints explorations per day and the space resources by day

**Given** `pacingTargets` (`src/data/balance/pacing.ts`, Story 6.1's Space row)
**When** the report judges the endgame
**Then** Space ends when Transcendence opens, on days 57–77 (target day 70, week 10: Space fills weeks 7–9 and Transcendence is reached in weeks 9–11, one moment, decision #88), with the post-week check-in target (median 90–120 s, a decision in every one); Transcendence keeps no finish window (it is a loop) and the report counts its prestiges; the targets are binding and never widened

**Given** the report
**When** it runs (seeds 1–4)
**Then** it prints each endgame phase's verdict (ok, SLOW, FAST, or not reached) and its check-ins; gates 1 and 2 still pass (before and after verdicts in the PR)

**Covers:** FR53 (Phase 5), FR65 · decision #88

### Story 7.2: Ships and planets work as one fleet

As a player in Space,
I want ships, probes and explorations that go somewhere and come back,
So that Space has its own loop of plans and results.

**Acceptance Criteria:**

**Given** the colony ship and the legacy fleet (`state.spaceships`, which no UI drives)
**When** they are made one model (decision #89)
**Then** the colony ship's levels are the fleet: scout ship, cruiser, capital ship are its levels' names, costs and capacities in `data/balance/space.ts` (moved out of `SpaceshipSystem.ts`), the legacy fleet's state and missions are removed by a numbered save migration (in-flight missions refunded as their loot), and no code ticks a fleet no UI shows

**Given** an exploration to a planet
**When** it is launched (`actions.explore(planet)`, `Result`; at most 3 out)
**Then** it takes real time by the planet's distance and the ship's level (hours, `data/balance/space.ts`), resolves on its own keyed rolls for any step length, returns whole loot of the planet's resource, and shows a result sheet like an expedition's (UX-DR45); a probe (`actions.launchProbe`) ticks and resolves too and returns its scout (today nothing resolves a probe: fixed here)

**Given** the first ship
**When** a player reaches Space
**Then** it is affordable from what Expansion produced (void crystals from the 10% expedition drops and the converter, FR49's bootstrap), checked by the no-catch-22 test

**Covers:** FR49 · UX-DR45 · Pillar 2

### Story 7.3: FRONT → STARS works one-handed

As a player on a phone,
I want the star map to be planets I tap to look at, with the actions in a sheet,
So that Space plays like the map does.

**Acceptance Criteria:**

**Given** FRONT → STARS in Space
**When** it renders
**Then** it is a Preact view (ADR 0004) reading only `select*` selectors, replacing the vanilla `SpaceshipPanel`, `ExplorationPanel`, `CosmicPanel` and `StarmapPanel` (the arch test's `LEGACY_PANELS` list shrinks to empty, `refusal.ts` moves with them); each planet is a button named by its name, type and state (unknown, discovered, explored), drawn with code-drawn glyphs

**Given** a tap on a planet
**When** it lands
**Then** it selects the planet and opens a peek sheet with its type, yields, risk and the actions available for it, listed from a table like MAP's `TILE_ACTIONS` (EXPLORE and PROBE, Story 7.2's actions), each with its price or reason; a tap never commits; the ship and its next level are one card above the map

**Given** a 360×640 touch viewport and 320 px
**When** the view is checked
**Then** no horizontal page scroll, 44 px targets, every planet reachable, axe and the spoken-tree check pass

**Covers:** FR49 · UX-DR45 (star map, planet peek sheets) · ADR 0004

### Story 7.4: Entropy is a real trade-off

As a player holding dark matter,
I want entropy to cost me something I can see and act on,
So that dark matter is a choice, not a free stock.

**Acceptance Criteria:**

**Given** entropy (0–100, raised by the dark matter held)
**When** it rises
**Then** its unit is per second (FR53: `data/balance/entropy.ts`), and its thresholds erode production through the same rates live and offline (today they are descriptions only): each threshold's cut is data, applied in `computeResourceRates`, never below a floor

**Given** the dampener
**When** BUILD shows it in Space
**Then** it is a card with its price and its effect (`actions.buildDampener`, `Result`), each level slowing entropy's rise

**Given** NEST and the strip in Space
**When** entropy is above 0
**Then** an entropy meter shows it (`selectEntropyMeter`), in `warn` above 75% (UX-DR45), with its effect on the resource sheet's lines; the prestige bonus (entropy at 100) is kept and named on the prestige card

**Covers:** FR50, FR53 (units) · UX-DR45 (entropy meter) · Pillar 4

### Story 7.5: Space has its own buildings

As a player in Space,
I want purchasables that spend the space resources,
So that every Space check-in has a choice worth making.

**Acceptance Criteria:**

**Given** BUILD in Space
**When** it renders
**Then** at least four Space purchasables compete for void crystals, antimatter and dark matter (data in `data/balance/` and `data/content/`): an **Observatory** (shortens explorations), a **Refinery** (raises the converter's runs), a **Shield Array** (cuts exploration risk), a **Cryo Vault** (keeps more of the space resources across prestige, within FR30's carry rule); none strictly dominant

**Given** the depth bar
**When** it judges Space
**Then** Space's own currencies are void crystals, antimatter and dark matter (decision #90: the space drops first appear in Expansion, so the first-produced rule would count none), counted over the purchasables that open in Space; every price is payable from what Space produces before its guard (no-catch-22)

**Given** the critical path and the simulated player
**When** Space's row is rewritten
**Then** the next-action rule suggests them in an order that serves the goal, and the sim buys them through the same intent (verdicts before and after)

**Covers:** FR53 (Phase 5 depth), FR7 · Pillar 4

### Story 7.6: Space has its own decisions and its story

As a player in the endgame,
I want events and beats of Space's own,
So that the stars tell a story too.

**Acceptance Criteria:**

**Given** decision events
**When** Space is open
**Then** at least three new events fire only in Space (a **solar flare** over an exploration, a **derelict signal**, a **rival colony ship**), each with a cost on every choice and the same timer and offline rules as every event; Scout Report stays the Expansion and Space event

**Given** the beat phases (`MVP_PHASES`, the depth bar's and reachability's lists)
**When** they widen to Space
**Then** Space has an entry and a near-goal beat, the phase reveal reads its entry beat, the depth bar passes for Space (3 unique events, 4 purchasables from Story 7.5, both beats, the goal readout) and the reachability test reaches Transcendence from Space without prestige or a stalled day

**Covers:** FR53 (Phase 5 depth), FR19 · Pillar 2

### Story 7.7: Transcendence's goal is on NEST

As a player in Space,
I want to see what Transcendence needs and press for it,
So that the endgame has a clear finish too.

**Acceptance Criteria:**

**Given** `SPACE_TO_TRANSCENDENCE` (`transitions.ts`, the only guard source)
**When** its values are revisited
**Then** its conditions stay the space resources (void crystals, antimatter, dark matter) with values set by Story 7.12, a test asserts the guard is unmet with any one missing, and it records no victory (Story 6.9)

**Given** NEST in Space
**When** the goal is near
**Then** the goal meter is the final goal meter (UX-DR46): one row per condition, and once met the primary reads `> TRANSCEND` (the CONTINUE of this phase), taking the player into Transcendence

**Covers:** FR51 · UX-DR46

### Story 7.8: The Transcendence ending

As a player who reaches Transcendence,
I want a short ending of its own,
So that the endgame closes as the main game did.

**Acceptance Criteria:**

**Given** the commit into Transcendence
**When** it lands
**Then** an overlay of its own kind plays (the overlay layer, ADR 0014): the colony breaks into characters and scatters, then `THE SWARM IS EVERYWHERE NOW.`; it is skippable after its first line, a still frame under reduced motion, holds every sheet and decision, and passes axe and the spoken-tree check; it never replays the Expansion victory and never sets `victoryAchieved`

**Given** the overlay closes
**When** it ends
**Then** LOG → LEGACY opens with prestige offered (decision #66); after a prestige from Transcendence the new run opens on `A QUEEN, AGAIN.` with no cinematic

**Covers:** FR51 · UX-DR46

### Story 7.9: Transcendence is a prestige loop

As a player who keeps coming back,
I want every Transcendence to give the next run something,
So that the endgame is worth replaying.

**Acceptance Criteria:**

**Given** a prestige from Transcendence
**When** it happens
**Then** it gives an endgame reward on top of the LP (decision #91: a `transcendences` count in the prestige record, each adding a share to the LP of every later prestige), shown on the prestige card before the press; a numbered save migration adds the count at 0

**Given** the reward
**When** it applies
**Then** it skips, unlocks or shortcuts nothing (the GDD's prestige rule), it never reads the victory record, and a property test shows the LP awarded never falls as the count rises

**Covers:** FR51 (Transcendence as a prestige loop), FR28 · decision #91

### Story 7.10: The second run is faster

As a player starting again,
I want the Legacy tree to make the next run quicker,
So that prestige feels like progress.

**Acceptance Criteria:**

**Given** the simulated player
**When** it prestiges at the end of a run and spends its LP on the Legacy tree (a prestige policy, through the same intents)
**Then** `pnpm sim` reports each run's time to the first run's furthest phase

**Given** FR52
**When** the Legacy tree's values are balanced (`data/prestigeTree.ts`, costs and effects)
**Then** a second run reaches the first run's furthest phase in at most 50% of the first run's time on seeds 1–4, and gates 1 and 2 for a first run still pass (before and after verdicts in the PR)

**Covers:** FR52 · Pillar 1

### Story 7.11: Space and Transcendence look and sound like themselves

As a player arriving in the stars,
I want their icons, palettes and sounds to feel new,
So that the reveal is a reward (Pillar 2).

**Acceptance Criteria:**

**Given** Epic 8's Phase 5–6 assets
**When** they are added
**Then** every Space building, ship level and planet type has a line glyph (ADR 0042, code-drawn), STARS, its peeks, the entropy meter and the Transcendence ending use their phase palettes (ADR 0043), and the glyph count test covers them

**Given** the sounds (ADR 0044)
**When** the endgame's moments happen
**Then** an exploration's return, a probe's return, entropy crossing 75% and the transcendence each have a synthesized cue in the game-feel table, within the rate limits and the mute rules

**Covers:** FR43 (Phases 5–6), FR42 · Epic 8 (Phases 5–6)

### Story 7.12: Tune the endgame to weeks 7–11

As the developer,
I want the endgame's values tuned together against its weeks,
So that Space and Transcendence pace right and every check-in is worth opening.

**Acceptance Criteria:**

**Given** the Space values in `data/balance/` (ship costs, exploration times, converter rates, entropy, building costs, event rates) and `SPACE_TO_TRANSCENDENCE`'s targets
**When** the agent tunes them against `pnpm sim` (default schedule and length, seeds 1–4)
**Then** Space ends and Transcendence is reached on days 57–77 (target day 70), every check-in in both offers a decision and none is idle, and the median check-in after day 7 is 90–120 s
**And** gates 1 and 2, the first-week bounds and Expansion's days 29–49 still pass

**Given** the endgame's critical moments
**When** the report judges them
**Then** each has a lower and an upper bound in `pacingTargets`: entropy above 75% in at least one Space check-in and at most a share, and no stretch with every exploration slot idle longer than one check-in

**Given** a window that can't be met by values alone
**When** the agent tunes
**Then** it may add Space purchasables or recurring decision events (decision #31), each listed in the PR with its pillar; if a window still can't be met, it keeps the closest result and files a `needs-triage` issue with the verdicts (never widening a window); the story file records the before and after report

**Covers:** FR53, FR65 · #570 (measured)

**Tuning record (Story 7.12, `pnpm sim` default schedule and length, seeds 1–4):**
- **Values:**
  - `SPACE_TO_TRANSCENDENCE` 2,000 / 400 / 200 → 4,000 / 800 / 400 (void crystals / antimatter / dark matter).
  - Entropy's rise 0.00002 → 0.0000001 a dark matter a second.
  - Exploration trips: 1 h + 1 h a step → 3 h + 2 h a step.
  - Near the goal (the near-goal beat's 80 %), the next-action rule no longer suggests a critical-path item that spends a stock the goal counts. The last stretch is a save, so the reachability run never stalls a day.
- **Space ends** before → after: days 61 / 56 / 57 / 52 → **66 / 61 / 66 / 61**. The window is days 57–77; the before seeds 2 and 4 were FAST.
- **Endgame moments**, before → after:
  - entropy above 75 % in 81 / 78 / 61 / 58 of the Space check-ins → **23 / 20 / 18 / 14** (target at least 1 and at most 33 %);
  - longest stretch with no exploration out 1 / 1 / 1 / 2 → **1 / 1 / 1 / 1** (target ≤ 1);
  - the bounds now PASS on every seed.
- **Held:** gates 1 and 2 PASS (1m 40s, day 7), Expansion still ends on days 44 / 40 / 44 / 39, and there are 0 pacing defects.
- **Still missed, closest result kept:**
  - The post-week check-in median: gate 3 is 30 / 35 / 20 / 45 s, and Space's own median is 55 / 50 / 55 / 50 s (#570).
  - The second run is at 60–69 % of the first (#596, FR52).

**Done when (Epic 7):** every Epic 7 story is closed; Phase 5 passes the depth-bar checklist; every STARS action works on a 360×640 touch viewport; reaching Transcendence plays its ending and offers prestige with its reward, never the victory again; a second run reaches the first's furthest phase in at most half the time; and the Story 7.12 sim run reaches Transcendence in weeks 9–11 (target week 10).

## Epic 8: Each phase looks and sounds like itself

Phases 1–3 each have their own palette, glyphs, sounds and a living countable-ant nest. The full nest scene is MVP (owner decision, 2026-11-21).

### Story 8.1: The game ships its own monospace font

As a player on any phone,
I want the terminal grid to line up the same everywhere,
So that meters, boxes and symbols never break.

**Acceptance Criteria:**

**Given** "Swarm Mono", a subset of an OFL monospace font (for example JetBrains Mono or IBM Plex Mono), shipped as WOFF2 in regular and bold with its licence file
**When** a test reads the font files
**Then** both weights cover ASCII, box-drawing, block elements and `· − × ✓ ✗ ▲ ▼ • █ ░ ▒ ▓`, every one of those characters has the same advance width, and the two files total well under 50 KB
**And** system monospace is only the fallback in the font stack

**Given** the 6 type roles (display 24, title 20, value 15, body 14, aside 13, meta 12)
**When** styles are checked
**Then** sizes are in rem, no text is below 12 px, no sentence-case text is below 13 px, and text glow is only applied at 15 px and above

**Covers:** UX-DR2

### Story 8.2: Twenty line glyphs replace every emoji

As a player,
I want small, clear icons that match the terminal,
So that resources are recognizable at a glance in every phase color.

**Acceptance Criteria:**

**Given** `ui/glyphs/` with 20 TSX SVG glyphs (14 resources, 6 buildings) plus a gear, named `Glyph<Name>`
**When** they render
**Then** each uses a 24×24 grid, a 1.6 px round-capped stroke and `currentColor`, and is decorative (`aria-hidden`) next to a text label
**And** VNOM is drawn as a fang or vial, so it can't be mistaken for FOOD

**Given** every file in `src/`
**When** a test scans them
**Then** no emoji code point appears anywhere, placeholders included

**Covers:** FR43 (icons), UX-DR35 · NFR11

### Story 8.3: Every screen uses only the phase palette

As a player entering a new phase,
I want the whole interface to repaint in the new color at once,
So that the reveal is the reward.

**Acceptance Criteria:**

**Given** the Phase 1–3 palettes from Story 1.8
**When** a test renders each tab and sheet in each MVP phase
**Then** every computed color on the page resolves to that phase's tokens (or transparent), with no colors left over from legacy CSS
**And** committing a phase cross-fades the old palette to the new one over 3 s (300 ms under reduced motion), and the Combat reveal is the first time an enemy creature is drawn

**Covers:** FR43 (palettes)

### Story 8.4: CRT effects, off text by default

As a player,
I want the old-monitor glow without losing readability,
So that the look never costs me contrast.

**Acceptance Criteria:**

**Given** the CRT setting
**When** it is SCENE (default)
**Then** scanlines appear only over the vector scene and full-screen overlays, never over text, the strip, the tab bar or sheets; vector line-work gets a 3 px accent glow; accent text of 15 px and above gets a text-shadow of at most 2 px at no more than 35% opacity
**And** FULL adds scanlines everywhere and the setting states that contrast is reduced; OFF removes scanlines and glow

**Given** the OS asking for more contrast or reduced transparency, or a text scale above 130%
**When** the game boots
**Then** CRT effects are OFF; scanlines are drawn in device pixels to avoid moiré

**Covers:** UX-DR36

### Story 8.5: The nest scene shows the colony as countable ants

As a player,
I want to see my colony as real ants in a nest cross-section,
So that every number is an ant I can see.

**Acceptance Criteria:**

**Given** `selectNestView` (updates at most 4 times a second), a pure `nestLayout(view)` and a `NestScene` SVG component in `ui/scenes/`
**When** NEST renders
**Then** the placeholder from Story 1.22 is replaced by soil (accent fill at 7%, grain, strata, pebbles, a grass line), round-capped tunnels, chambers, the queen, workers, eggs and larvae, drawn in the phase's accent
**And** `nestLayout` is deterministic for a given view (unit test), and the scene never reads `gameState` or writes anything (boundary test)

**Given** any colony
**When** the scene renders
**Then** exact integer counts sit in HTML chamber labels from selectors, never from counting drawn ants; the scene root is a group labelled with its counts ("Nest: 37 workers, 5 eggs, 4 larvae"); each chamber is a labelled button that opens a peek sheet with that chamber's counts

**Covers:** FR44, AR14 (selector → layout → SVG), UX-DR34 (scene, labels, chambers) · N1

### Story 8.6: The nest stays smooth with thousands of ants

As a player with a big colony on a cheap phone,
I want the nest to stay smooth,
So that growth never makes the game stutter.

**Acceptance Criteria:**

**Given** a chamber whose drawn ants would cover more than about 15% of its area (threshold in `data/balance/scene.ts`)
**When** it renders
**Then** the extras become one dot-cloud `<path>` (1–1.5 px dots at varying opacity), with 30–50 individual ants still moving on top, and never more than 50 individually animated ants in the whole scene (unit test on `nestLayout`)

**Given** `useSceneClock`, one rAF loop for all scenes
**When** the page is hidden, or reduced motion is on
**Then** the loop stops; otherwise it moves individual ants along tunnel paths without causing re-renders of the rest of the UI

**Given** `pnpm perf` on the reference phone with a colony of several thousand
**When** it measures scene frame times
**Then** it reports p95 frame time; if p95 exceeds 16 ms, the story file records the result and moves the dot cloud to Canvas 2D (measured, not asserted in CI)

**Covers:** AR14 (budget, fallback trigger) · NFR2

### Story 8.7: The nest grows, wanders and starves

> **Changed 2026-11-23:** the camera steps are replaced by a nest that shows only dug rooms (Story 9.6). Wandering and the starving colony stay.

As a player,
I want the nest to change as the colony changes,
So that I can read the colony's health at a glance.

**Acceptance Criteria:**

**Given** the colony size
**When** it crosses about 50 and about 150 workers (thresholds in `data/balance/scene.ts`)
**Then** the camera pulls back from 2× to 1.5× to 1×, easing over 1 s (instant under reduced motion), and an individually drawn worker is never smaller than 12 px

**Given** the game running
**When** time passes
**Then** ants wander gently between check-ins; a hatching egg becomes a larva and a new worker walks into a chamber; a starving colony visibly thins (fewer drawn ants) while the labels keep the exact count; none of this runs under reduced motion

**Covers:** UX-DR34 (camera, wandering, starving)

### Story 8.8: Sound effects, muted until I want them

As a player on a bus,
I want the game silent unless I turn sound on,
So that it never surprises the people around me.

**Acceptance Criteria:**

**Given** an `Audio` platform service wrapping the existing synthesized `AudioSystem`
**When** the game boots
**Then** sound is off by default; when on, it plays synthesized effects for tap (key click), hatch, battle result, phase transition and decision event (two-tone chime), with hatch limited to 1 per second and key clicks to 8 per second
**And** it creates no audio context before the first user gesture, uses Web Audio so the device's silent switch applies where the browser honours it, and is a no-op where audio is unavailable

**Given** any event that plays a sound
**When** sound is off
**Then** the same information is available visually (audio is never the only channel)

**Covers:** FR42, AR12 (audio)

### Story 8.9: Every important moment has its own feel

As a player,
I want taps, hatches, battles and reveals to feel distinct,
So that I notice what matters without reading every line.

**Acceptance Criteria:**

**Given** the game-feel table in EXPERIENCE.md (lay egg, hatch/mature, newly affordable, press/hold buy, battle result, decision event, phase change, camera pull-back)
**When** each trigger fires
**Then** its visual, haptic pattern and sound (when on) play as listed, for example lay egg: an egg appears by the queen, `+1` types in next to EGG, light haptic; battle result: the headline types in, medium haptic on a win and double light on a loss
**And** floating `+N` appears at most 8 times a second, haptics follow the haptics setting and are never the only feedback, and the flash rule (Story 1.11) still holds

**Covers:** UX-DR37 · FR41

### Story 8.10: The title cinematic on first launch

As a first-time player,
I want a short opening that sets the scene,
So that the queen's story starts before the first tap.

**Acceptance Criteria:**

**Given** no save and no intro flag (`the_swarm_intro_seen`, its own key)
**When** the game opens
**Then** a cinematic of about 11 s plays in Phase 1 amber only (the queen lands, tunnels down, the first chamber opens; `ONE EGG.` `ONE QUEEN.` `ONE SWARM.`), and the flag is set when it starts, so backgrounding mid-cinematic never replays it
**And** a tap, Enter, Space or Esc skips it, and it ends on a real `[ TAP TO WAKE THE QUEEN ]` button, then `A QUEEN, ALONE.`, the brood chamber and a coach mark on LAY EGG

**Given** reduced motion
**When** the cinematic would play
**Then** it opens on its final title frame

**Given** settings → replay intro, or E2E tests
**When** used
**Then** replay plays it again without touching the save, and `seedSave(page, state, { introSeen: true })` skips it in tests

**Covers:** UX-DR28

## Epic 9: The first week digs in

From the owner's mobile playtest (2026-11-22, `_bmad-output/playtest-2026-11-22.md`): the owner quit in Colony after a capacity wall of about 5 h, two minutes into play. Issues #436 and #438; brainstorm `_bmad-output/brainstorming-session-2026-11-22.md`; Correct Course `sprint-change-proposal-2026-11-23.md`. Mockups: https://claude.ai/artifact/Rs3RWvuwqrsbx7p5CWEsNp (their two-button row is superseded: DIG is the only main button, FEED is a tap on the brood in the scene).

Batch 1 (the DIG core, Stories 9.1–9.9, and the resource sheet, Stories 9.10–9.12 from #437) shipped on 2026-11-23. Batch 2 (space and food, Stories 9.13–9.18) shipped on 2026-11-24. Batch 3 (flavour, Stories 9.19–9.28) is written below and builds in order (run-all-stories, decision #67).

### Story 9.1: The simulated player plays the first week

As a designer,
I want `pnpm sim` to play the first week the way the GDD's session shape describes,
So that I can see whether the first-week gates pass before tuning anything.

**Acceptance Criteria:**

**Given** a `firstWeekSchedule(days)` in `src/sim/schedule.ts`, its shape read from `data/balance/sim.ts`
**When** it builds a run
**Then** session 1 is one continuous session (45–60 min), days 1–3 hold sessions of 5–15 min about 6 a day, days 4–7 shrink toward the steady state, and after day 7 each check-in is played until the policy has no useful move left (capped by a ceiling in the balance file), so the check-in length is measured, not given
**And** unit tests check the schedule's invariants (real-time order, session 1 continuous, sessions shorter after day 3 than before), never its numbers

**Given** the probes
**When** a run plays
**Then** they record payoffs: a room opened, an item newly affordable, a goal condition newly met, a phase entered; an **idle gap** is a stretch of play with no payoff
**And** they record each check-in's length and the decisions available in it (existing probe)

**Given** `pnpm sim` (default: the first-week schedule, a fresh game, 10 days)
**When** it prints the report
**Then** the report shows the three gates (GDD *Success Metrics*) as pass or fail next to their targets: (1) the longest idle gap in the first 30 min of continuous play, against 2 min; (2) the day Phase 3 ended, against about day 7; (3) after day 7, the median check-in length against 90–120 s and the share of check-ins with at least one decision, against 100%
**And** the phase targets in `data/balance/pacing.ts` follow the new *Difficulty Curve* (Phase 1 in the first minutes of session 1; Colony ends on day 1 in a later session; Combat days 2–7)
**And** the gate verdicts are pure functions over probe data with unit tests on synthetic probes (a gap over the limit fails, one under passes); CI never asserts a gate on a real run

**Covers:** FR54 (schedule), FR65 (report) · AR15

### Story 9.2: DIG digs the next room

As a player in Colony,
I want one big DIG button that digs the next room a chunk at a time,
So that I can make room for my colony now instead of waiting a day.

**Acceptance Criteria:**

**Given** the phase is Colony or later and no goal is latched
**When** NEST renders
**Then** its pinned primary action is `> DIG` (`[data-nest-primary=dig]`), replacing the next-action button NEST shows today (`[data-nest-primary=next]`; BUILD and WRKR keep theirs, and `NestPrimary` tests change to match); Phase 1 keeps `> LAY EGG`, and a latched goal still swaps the slot for `> CONTINUE`; Space presses DIG through the existing primary-action shortcut (Story 1.30)

**Given** a DIG press (a `dig` intent in `actions/`, returning `Result`)
**When** it applies
**Then** it adds one chunk to the current room's progress: a fixed base plus a share for each worker on the DIG role (values in `data/balance/`), and it adds stone for the dirt dug, as an integer
**And** when progress reaches the current room's cost, the room opens: nest capacity rises by the room's size (more than 1), progress carries over, the rooms-dug count rises, and the next room costs more presses than this one (property test: cost strictly increases with the rooms dug)
**And** hold-to-repeat works as on every primary action (UX-DR11)

**Given** diggers and no presses
**When** time passes, live or in catch-up
**Then** diggers dig on their own at a slow rate (Tunnels still speed them up), so a run that never presses DIG still opens rooms (sim test: no presses, at least one digger, a room opens within a generous ceiling); the result is the same for any step length (Story 2.5 property)

**Given** the change to the state
**When** a save from before this story loads
**Then** a numbered migration adds the dig state (rooms dug, progress) and never lowers the nest capacity the save had; resources stay integers

**Given** the simulated player
**When** it plays a check-in in Colony or later
**Then** it presses DIG at `simBalance.tapsPerSec` while a room is needed, through the same action a player uses
**And** the WRKR Dig role text describes the new rule (adds to every press, digs slowly alone), read from the balance, never restated

**Covers:** FR55, FR3 (Dig), FR5 · UX-DR11

### Story 9.3: NEXT ROOM shows how close the next room is

As a player,
I want to see how far the next room is and how long it will take,
So that digging never feels like an invisible timer.

**Acceptance Criteria:**

**Given** a pure selector `selectNextRoom` (progress share, presses left, the next room's size, time left at the diggers' own rate)
**When** NEST renders in Colony or later
**Then** a NEXT ROOM strip sits under the scene: `NEXT ROOM`, `+<size>`, a text meter, `IN <time>` and `· <n> DIGS`; with no diggers the time reads `NO DIGGERS` instead (Story 9.5 adds the auto-dig state to the selector and the strip)
**And** the meter is a `role="progressbar"` with an `aria-valuetext`, and the strip refreshes at most 4 times a second

**Given** the time left
**When** the strip shows it
**Then** it comes from the same rate the dig system uses (unit test: the selector's time matches the simulated time to open the room within one step)

**Given** the nest scene
**When** progress grows
**Then** a crack at the dig face grows in a few visible stages from the same selector (none of it animates under reduced motion)

**Covers:** FR56 · UX-DR47

### Story 9.4: FEED hurries larvae into a free room

As a player who just dug a room,
I want to tap the brood to hurry larvae into it,
So that a new room fills while I watch.

**Acceptance Criteria:**

**Given** the phase is Colony or later, larvae waiting and a free room (workers below capacity)
**When** the player taps the brood in the nest scene (the brood chamber's existing button, relabelled "Feed the brood" from Colony on)
**Then** a `feed` intent speeds the larva pipeline by a fixed amount from `data/balance/`; it costs nothing (owner, 2026-11-23), and it never matures more larvae than there are free rooms (property test)

**Given** no free room, or no larvae
**When** the brood control renders
**Then** it is disabled with its reason (`FEED · NEST FULL`, or no larvae), and DIG remains the move. Amended by Story 12.6: the button shows only its disabled face (`BROOD 3 · 2`), and its reason (`nest full`, `no larvae`) is the brood line's reason line. From Colony on its label is the short form, `FEED 3 · 2`, and at phone widths it sits in the line under the scene (LAY EGG covers the brood chamber's middle).

**Given** the pipelines
**When** FEED applies
**Then** every larva that leaves the larva pipeline becomes a worker (the pipeline rule in CLAUDE.md); resources stay integers; one state write

**Given** the brood chamber's peek sheet (Story 8.5)
**When** the phase is Colony or later
**Then** tapping the brood feeds and no longer opens its peek: the egg and larva counts stay in the chamber label and the brood line (owner, 2026-11-23); the workers chamber keeps its peek, Phase 1 keeps the brood peek, and the `nest-tab` E2E spec is updated to match

**Covers:** FR57, FR2 · UX-DR34 (changed)

### Story 9.5: Auto-dig hands the digging to the diggers

As a player who has dug a few rooms by hand,
I want to buy auto-dig,
So that the diggers carry on without me once I know how it works.

**Acceptance Criteria:**

**Given** the player has opened a few rooms by hand (count in `data/balance/automation.ts`, following FR16's manual-count rule)
**When** BUILD renders
**Then** an auto-dig card appears, paid in stone (owner, 2026-11-23); stone comes from digging, so it is always producible first (Story 3.6 check passes)

**Given** auto-dig bought
**When** the game runs, in the foreground or offline
**Then** the diggers press DIG on their own at a rate from the balance (each press worth the usual chunk), `selectNextRoom` reports it and the NEXT ROOM strip reads `NEXT ROOM · AUTO-DIG ON` with the time at the auto-dig rate, and NEST's primary action becomes `> AUTO-DIG ON` with the hint `tap to boost the dig`; a press still adds a chunk. Amended by Story 12.8: the primary reads `> DIG` with the hint `auto-dig on · tap to boost` (the verb stays the verb); NEXT ROOM keeps `· AUTO-DIG ON`
**And** the result is the same for any step length, and the purchase is saved (numbered migration if it adds a field)

**Given** that this story adds content
**When** the agent prices it
**Then** the price lands auto-dig around the end of day 1 in the Story 9.1 report, and the PR records the price and the reason (Story 9.9 may retune it)

**Covers:** FR58, FR16 (digging)

### Story 9.6: The nest shows only what I've dug

As a player on a phone,
I want the nest to show just the rooms I've dug,
So that a young nest fits my screen and grows as I dig.

**Acceptance Criteria:**

**Given** `selectNestView` with the rooms dug
**When** `nestLayout` lays out the scene
**Then** it draws only the queen's chamber, the brood and the rooms dug so far, surrounded by solid soil, and frames them so the whole dug nest fits the scene area at every phone width from 320 px without cropping a chamber (unit test on `nestLayout` over a range of room counts)
**And** it replaces the camera steps (`sceneBalance.cameraSteps` and the 2× crop) and removes what only served them: the camera pull-back UI event (`ui/nest/cameraPullBack.ts`), its `camera-pull-back` game-feel trigger and `feelBalance.cameraPullBackMs`; the room opening below takes over that moment (Story 9.8 adds its sound and haptic); an individually drawn worker is still never under 12 px, and the dot cloud and the 50-ant cap still apply (Story 8.6)

**Given** a room opens
**When** the scene updates
**Then** a quick, light opening animation plays (dirt falls, the chamber outline appears), at most about 1 s, instant under reduced motion, within the flash rule

**Covers:** FR59, FR44 · UX-DR34 (changed) · AR14

### Story 9.7: The NEST tab fits the digging loop

As a player in Colony on a phone,
I want the NEST tab laid out around digging,
So that the goal, the next room, the brood and DIG fit on one screen.

**Acceptance Criteria:**

**Given** the phase is Colony or later on a 390×844 phone viewport (and the 360×512 minimum)
**When** NEST renders
**Then** from top to bottom it shows: the goal block condensed to at most 4 lines, the scene, the NEXT ROOM strip, the brood control on one line (`BROOD <n> EGGS · <n> LARVAE` with the laying target `KEEP [−] N [+] AUTO`), the event lines, and `> DIG` in the pinned primary zone with a hint line (`chunk +n · n stone · tap the brood to feed when a room is free`)
**And** nothing overlaps or scrolls sideways, the primary action stays in the bottom 40%, and every control is at least 44×44 px (Playwright, seeded with a Colony save that satisfies the real guards)

**Given** the existing `data-*` hooks on NEST
**When** the layout changes
**Then** they are kept, and new parts get hooks (`[data-next-room]`, `[data-brood-feed]`)

**Covers:** UX-DR48, UX-DR5 · NFR7, NFR9

### Story 9.8: Every dig press feels like moving earth

As a player,
I want each DIG press to crunch and each breakthrough to land,
So that twenty presses feel like digging, not like a chore.

**Acceptance Criteria:**

**Given** a DIG press
**When** it lands
**Then** within 100 ms the scene shows a dirt puff at the dig face and a small shake, and a crunch plays when sound is on (rate-limited like key clicks)
**And** under reduced motion there is no shake and no particles; the crack and the strip still move

**Given** a room breaking through
**When** it opens
**Then** a breakthrough sound plays (sound on) and the device vibrates through the `Haptics` service where `navigator.vibrate` works; where it does not (iPhone Safari), the sound and the shake carry it and nothing fails (owner, 2026-11-23)
**And** the flash rule holds during a 2 s DIG hold (the Story 1.11 test extended to DIG)

**Covers:** UX-DR49, UX-DR37, UX-DR38 · FR41

### Story 9.9: Tune the DIG core so session 1 never walls

As a new player,
I want my first half hour to always have something worth doing,
So that I'm still playing at minute 30 instead of quitting at minute 2.

**Acceptance Criteria:**

**Given** the Story 9.1 report
**When** the dig, feed, capacity and Warehouse values in `data/balance/` and the Phase 1–2 worker guards in `transitions.ts` are tuned
**Then** gate 1 passes (no idle gap over 2 min before 30 min of continuous play), Colony ends on day 1 in a session after the first, and the Phase 1–2 guards sit in the GDD's target ranges (about 10–20 and about 150–300 workers plus a guard)
**And** this includes the capacity rebalance from #438: the start capacity, the room size, the room cost growth and the Warehouse cost and rooms, so that a player who doesn't tap still reaches the Colony goal (reachability test)
**And** the worker targets stay in phase order: the Combat → Expansion (60 today) and Expansion → Space (80 today) worker conditions are raised so that each is above the one before it (property test over `transitions.ts`: worker targets strictly increase along the phase order); their final values come with batch 2

**Given** the changes
**When** CI runs
**Then** the reachability test (Story 3.8) passes for every MVP phase, no test hard-codes a tuned number, the E2E seeds still satisfy the real guards, and the story file records the before and after report
**And** the agent tunes autonomously: if a target can't be met by values alone, it gets as close as it can and explains the gap in the PR description

**Covers:** FR64 (Phase 1–2), FR65 (gate 1), FR54 (session 1) · FR5

### Story 9.10: The resource sheet reads on a phone

As a player holding my phone in one hand,
I want each resource on two short lines with only the numbers that mean something,
So that the sheet is readable at 390 px without squinting at five columns.

**Acceptance Criteria:**

**Given** the resource sheet (Story 1.16) on a 390×844 viewport and at the 360×512 minimum
**When** it opens
**Then** each resource takes two lines: glyph, full name and exact amount; then, in `dim`, its rate, its source and a text sparkline of the last 10 minutes (`▁▂▃▅`, from a fixed-size history outside the save)
**And** a cap shows only where one exists, as a fill meter (`████··· 74%`); no row shows `—`
**And** falling or capped resources come first, the rest in the phase's order; past about 8 rows (threshold in `data/balance/`) the rows group by tier (`COLONY`, `BATTLE DROPS`, `SPACE`), collapsed except a group holding a falling or capped resource
**And** nothing overlaps or scrolls sideways, and every row is reachable in the bottom 40% by scrolling (Playwright)

**Given** a rate whose magnitude is under 1 per second
**When** it is shown
**Then** it reads per minute as a whole number (`+36/M`), never `0` while it is not zero (unit test on the formatter: a non-zero rate never formats as zero); rates of 1/s or more read per second as today

**Given** a resource unlocked for the first time
**When** the sheet next opens
**Then** its row is marked `NEW` until the sheet closes, once per resource per run

**Given** a tap on a row
**When** it opens
**Then** a peek shows where the resource comes from and what spends it, read from the same data the systems use

**Covers:** FR66, UX-DR8 (changed), UX-DR4 · NFR7, NFR9

### Story 9.11: The resource sheet tells me if I'm okay

As a player with ten seconds,
I want the sheet to open with one line that says what's worst and how long I have,
So that I know whether to act before I read a single row.

**Acceptance Criteria:**

**Given** a pure `getVerdict(state)` (in `systems/`, no DOM)
**When** the sheet opens
**Then** its first line is the worst current state, first match wins, in an order kept in `data/content/`: food falling (`FOOD LASTS <t>`), nest full with larvae waiting (`NEST FULL · <n> LARVAE WAIT`), otherwise `EVERYTHING IS GROWING`; a falling verdict is `warn`
**And** the runway is computed from the current rates (unit test: the runway equals the time the simulation takes to empty the stock, within one step)

**Given** a tap on the verdict line
**When** it applies
**Then** it opens the screen that fixes it (WRKR with the Gather row highlighted for food; NEST for a full nest), only on that tap; nothing opens or highlights on its own

**Given** the sheet was opened before in this session
**When** it opens again
**Then** a `SINCE <time>` line shows the change in food and in the food net rate since then (`FOOD +1 204 SINCE 14:02 · NET WAS −3/S, NOW +2/S`); the first opening shows none

**Covers:** FR66, UX-DR50 · FR27 (decisions are offered, never pushed)

### Story 9.12: I can see where the food goes

As a player in Colony,
I want to see who brings food in, who eats it and what I spent it on,
So that I can fix a food problem without doing arithmetic.

**Acceptance Criteria:**

**Given** the phase is Colony or later
**When** the sheet opens
**Then** a food block sits under the verdict: `FOOD IN +n/S ← gatherers n · idle n`, `EATEN −n/S → workers n · soldiers n`, `SPENT THIS HOUR: <item> n · …` for one-off spends (Click Power, soldiers, buildings, research), and `ONE GATHERER FEEDS <n>.` derived from the balance, never restated
**And** the parts add up: `IN − EATEN` equals the net shown in WRKR (property test over random states), and Phase 1 shows no food block

**Given** a name in the food block
**When** the player taps it
**Then** it opens that role's row in WRKR, or WAR for soldiers

**Given** a control that adds an eater (a role `[+]` that adds a worker, the soldier train card)
**When** it renders
**Then** it shows what the new eater will eat (`+0.75/S EATEN`), from the balance

**Covers:** FR66, UX-DR51 · FR12 (army cost visible)

### Batch 2: space and food

One system: how many ants the nest and the stores can hold (GDD *Space and Food*). Written 2026-11-23 after batch 1
shipped (`sprint-change-proposal-2026-11-23-batch-2.md`, decisions #54–#63). Build order is space first, then food:
each room job arrives with the system it changes, so no story points at a later one.

Every story here changes balance, so each one names the `pnpm sim` gates it must keep and shows their verdicts
before and after in its PR (CLAUDE.md, retro 2026-11-23). Batch 1 left gate 1 passing; gates 2 and 3 pass in Story 9.18.

### Story 9.13: Crowding slows a nest packed past its rooms

As a player with a full brood and a growing army,
I want work to slow when I pack more ants in than the rooms hold,
So that digging more room matters at a thousand ants, not just at fifty.

**Acceptance Criteria:**

**Given** a pure `getCrowding(state)` in `systems/` (no DOM)
**When** it is computed
**Then** it counts every creature that takes up room: workers (researchers included), combat soldiers, scouts, warriors, eggs and larvae, never the queen; the room space is the effective nest capacity (rooms dug × room size + the starting chambers + the Warehouse)
**And** it returns a work multiplier: exactly 1 while the creatures fit the room space, then falling as the overfill share grows, never below `crowdingBalance.floor` (50% of normal work; values in `data/balance/`)
**And** property tests: the multiplier is in [floor, 1], is 1 at or under full, never rises when a creature is added, and never falls when room space is added

**Given** the multiplier
**When** the colony works, live or in catch-up
**Then** it replaces `workerEfficiency` where it is applied today (food and the Gather, Forage and Dig role yields in `ResourceSystem`, and `GameLoop.getWorkerEfficiency`) and also slows the diggers' own dig points (`systems/Dig.ts`, not slowed today); `workerEfficiency` and `progressionBalance.scalePenalty` are removed, and their tests are rewritten as crowding invariants
**And** a DIG press's own chunk is not slowed (tapping stays a boost, Pillar 3); the diggers' share of a press is
**And** upkeep is not reduced (crowding bites), and the Legacy worker-efficiency node still multiplies work as before
**And** the result is the same for any step length (Story 2.5 property), so macro-step catch-up matches live play

**Given** crowding bites (multiplier below 1)
**When** NEST renders
**Then** the NEXT ROOM strip adds `CROWDED · −<n>% WORK` in `warn` (n a whole percent from the same multiplier, UX-DR47), the scene draws the overfill as ants spilling into the tunnels (`nestLayout`), and WRKR's rates and the resource sheet show the slowed yields
**And** `OVERCROWDING.` (Story 4.5) spawns when crowding bites instead of from its own worker-share rule, so the two never disagree

**Given** the simulated player
**When** the pacing report runs
**Then** it prints the share of check-ins that start crowded, per phase
**And** gate 1 still passes (before and after verdicts in the PR)

**Covers:** FR60, FR6 (replaced) · UX-DR47

### Story 9.14: A new room can take a job

As a player who just opened a room,
I want to give it a job with one tap, or leave it plain,
So that every room I dig is a small choice about what my colony needs.

**Acceptance Criteria:**

**Given** the phase is Colony or later
**When** a room opens from a DIG press
**Then** a one-tap choice appears with the room-opened line: `GALLERY` (holds twice as many ants) or `PLAIN`; dismissing it or doing nothing leaves the room plain, and it never blocks DIG, FEED or CONTINUE (it is a peek in the SheetController's queue, never a modal)
**And** rooms opened by the diggers alone, by auto-dig or while away open plain, and NEST shows `<n> PLAIN ROOMS` with a way to assign them later

**Given** the room jobs
**When** the state stores them
**Then** they are counts by job (`roomJobs`, never more in total than the rooms dug); no ant has a location; a numbered save migration adds them at zero, and prestige resets them with the run
**And** each Gallery room adds the room size again to the nest capacity (and so to the room space crowding reads); property test: capacity never falls when a room gets a job, and a Gallery room adds exactly one more room's worth

**Given** a room with a job (or plain)
**When** the player changes it from NEST
**Then** a `setRoomJob` intent in `actions/` (returning `Result`) changes it for a stone cost from `data/balance/` (none for plain → job on a room never assigned); refusals explain themselves (not enough stone, the change would put workers over capacity)
**And** the job list is data (`data/content/` copy, `data/balance/` effects), so later stories add jobs without changing the choice UI

**Given** the simulated player
**When** a room opens
**Then** it picks a job through the same intent (Gallery when crowded, otherwise plain), and gate 1 still passes (before and after verdicts in the PR)

**Covers:** FR63 (Gallery), FR59

### Story 9.15: The food store has a limit

As a player who leaves gatherers working overnight,
I want the stores to fill up and stop,
So that food is something I manage, not a number that only goes up.

**Acceptance Criteria:**

**Given** a pure `getFoodLimit(state)` in `systems/`
**When** it is computed
**Then** it is a base for the starting chambers, plus a share for every room dug, plus much more for every Larder room (values in `data/balance/`); it never falls as rooms are dug
**And** the room-job choice (Story 9.14) gains `LARDER` (raises the food limit), as data

**Given** food income would take food past the limit
**When** a step applies, live or in catch-up
**Then** food stops at the limit and the rest is lost; the amount lost is counted for the run (`foodLostAtLimit`, a numbered save migration adds it); resources stay integers and the result is the same for any step length
**And** a save loaded with more food than the new limit keeps it: only new income past the limit is lost (no food disappears on load)
**And** no catch-22: every food cost the player can meet in a phase fits under the limit the colony can reach by that phase's guard (property test over the items in `data/balance/` and the limit at each guard)

**Given** the food store is at its limit
**When** the strip, the resource sheet or the return summary renders
**Then** the strip shows FOOD in its capped state, the sheet's runway reads `FULL IN <t>` while food is rising (computed from the current rates, same check as Story 9.11's runway), and the return summary says `FOOD STOPPED AT THE LIMIT <t> AFTER YOU LEFT.`

**Given** the simulated player
**When** the pacing report runs
**Then** it prints the food lost at the limit per day, and gate 1 still passes (before and after verdicts in the PR)

**Given** Story 4.4's army trade-off target
**When** food has a limit
**Then** the target is restated (owner decision 2026-11-24, #478): the max-army colony spends more Combat check-ins food-critical than the default one. While Combat lasts two check-ins in the sim, both colonies are food-critical in both (#478), so `tests/sim/armyTradeOff.test.ts` asserts at least as many (owner decision 2026-11-24, option 1 on #478) in place of "at least one check-in where only the max-army colony is food-critical" (a finite store leaves the default player no buffer from an absence, so the old target held only with an unlimited store); Story 9.18 keeps it as a critical-moment bound

**Covers:** FR62, FR63 (Larder) · FR27 · FR12 (restated)

### Story 9.16: Starvation warns, then shrinks the colony to fit

As a player whose colony eats more than it makes,
I want a warning first, then losses I can see and stop,
So that hunger has stakes without ever wiping my run.

**Acceptance Criteria:**

**Given** food falling toward zero
**When** the sheet's verdict and NEST render
**Then** the warning comes first (`FOOD RUNS OUT IN <t>`, Story 9.11), and once food is at zero and use outruns production it escalates to `STARVING · AN ANT DIES EVERY <t>` in `warn`, with a polite live-region announcement; the first death comes no sooner than `starvationBalance.graceMs` after food reaches zero

**Given** starvation
**When** time passes, live or in catch-up
**Then** one eater dies every `starvationBalance.deathIntervalMs` (tuned between 2 and 10 s; a big deficit never kills faster), chosen at random between workers and soldiers by their counts from a seeded `rng` stream; eggs, larvae and the queen never starve
**And** a dead worker comes off the free pool first, then from the roles in proportion (invariant: workers on roles never exceed workers)
**And** deaths stop as soon as production covers use (shrink to fit): property test over random states, no death happens while the net food rate is zero or better, and the colony never ends a step smaller than the settling size (a pure `getSettlesAt(state)`: the largest colony reached by removing eaters in the death order, free workers first, whose net food rate is zero or better)
**And** the number of deaths is the same for any step length, within one (Story 2.5 property); which eater dies may differ; a numbered save migration adds the starvation clock

**Given** an absence
**When** catch-up runs
**Then** at most 20% of the eaters (workers and soldiers) before the absence can be lost: `OFFLINE_WORKER_FLOOR_SHARE` goes from 0.5 to 0.8 and the floor covers soldiers too (property test)
**And** the return summary says `FOOD RAN OUT <t> AFTER YOU LEFT. <n> WORKERS LOST (NO MORE THAN 20%).`
**And** the warning, the offline cap and the deaths ship in this one story; none of them ships alone

**Given** the room-job choice
**When** a room opens
**Then** it gains `PANTRY` (starvation warns sooner and bites slower: each Pantry room lengthens the grace and the death interval, up to a cap in `data/balance/`; it never stops starvation), as data

**Given** the run
**When** eaters starve
**Then** the run counts them (`starvedWorkers`, `starvedSoldiers`), and the scene thins as today

**Given** the simulated player
**When** the pacing report runs
**Then** it prints deaths per check-in and every starving stretch with its length
**And** the bounds are data in `pacingTargets`, report verdicts: no starvation death in session 1, and no starving stretch in days 2–7 longer than one check-in; gate 1 still passes (before and after verdicts in the PR)

**As built** (#502; owner decision 2026-11-24, #501): only an eater whose death raises the food rate starves (soldiers, workers on a role that brings in no food, and free workers only while an idle worker eats more than it makes), so gatherers and self-feeding free workers never starve and the colony settles instead of dying out; a Pantry stretches the grace and the death interval only (the runway warning does not come sooner). Story 9.17 builds on these.

**Covers:** FR61, FR24, FR4, FR63 (Pantry) · NFR5

### Story 9.17: The resource sheet shows where hunger leads

As a player who is losing ants,
I want the sheet to tell me where the colony will settle and what hunger has cost me,
So that I can decide whether to fix it now or let it shrink.

**Acceptance Criteria:**

**Given** Story 9.16's `getSettlesAt(state)`
**When** the colony is starving or food is falling
**Then** the verdict adds `IF NOTHING CHANGES: SETTLES AT <n> WORKERS.` from it (property test: at n the net food rate is zero or better; with the next eater in the death order added back it is below zero)

**Given** the run has lost ants or food
**When** the sheet's food block renders
**Then** it shows `LOST TO HUNGER: <n> WORKERS · <n> SOLDIERS` (from Story 9.16's counts) and `LOST AT THE LIMIT <n>` (from Story 9.15's), each only once it is above zero
**And** tapping the hunger verdict opens the screen that fixes it (WRKR with Gather highlighted; NEST's room jobs when a Pantry or Larder would help), only on that tap (FR27)

**Given** the sheet's verdict order (Story 9.11, kept in `data/content/`)
**When** starvation and a full store are added
**Then** the order is starving → food falling → food at the limit → nest full with larvae waiting → everything is growing, and a test walks each verdict from a seeded state

**Covers:** FR66 (hunger parts), FR61, FR62 · UX-DR50, UX-DR51

### Story 9.18: Combat fills the first week

As a player on day 4,
I want Combat still to have somewhere to go and something to decide each time I look,
So that the first week ends with the colony I built, not a phase I finished on day 1.

**Acceptance Criteria:**

**Given** the Story 9.16 report
**When** the crowding, room-job, food-limit and starvation values in `data/balance/` and the Combat → Expansion and Expansion → Space guards in `transitions.ts` are tuned
**Then** gate 2 passes (Combat ends on day 6–8) and gate 3 passes (after day 7, the median check-in is 90–120 s and every check-in offers a decision), and gate 1 still passes
**And** the Combat → Expansion guard asks for about 1,000–2,000 workers and a number of battles won that tuning sets, so neither battles alone nor waiting alone clears Combat; Expansion → Space asks for about 5,000 workers or more; worker targets still strictly increase along the phase order (Story 9.9's property test)

**Given** the critical moments (Story 3.11's food- and capacity-critical probes, crowding and starvation)
**When** the report judges them
**Then** each has a lower and an upper bound in `pacingTargets`: Combat has at least one food-critical and one crowded check-in, no crowded stretch holds work at the floor for more than one check-in, and Story 9.16's starvation bounds hold
**And** Story 4.4's restated trade-off holds (Story 9.15): the max-army colony spends more Combat check-ins food-critical than the default one; `tests/sim/armyTradeOff.test.ts` tightens Story 9.15's "at least as many" to strictly more

**Given** the pacing findings of batch 2 (owner triage 2026-11-24: #497, #499)
**When** the agent tunes
**Then** gate 1 passes with a margin (not at the window edge: after Stories 9.13–9.16 it stood at 1m 55s against 2m), using the room size (`digBalance.roomSize`, halved to 3 by Story 9.14), room costs and the crowding slope (`crowdingBalance.perOverfill`) among its values
**And** it decides, and states in the PR, whether crowding should bite in Egg Laying (it does today, where no DIG or NEXT ROOM strip can show or fix it) and how often OVERCROWDING. may spawn in Colony (crowding bites almost all of Colony, so the event is nearly always eligible)
**And** saves from before Story 9.14 keep the capacity of the rooms they already dug (6 a room); this is accepted, not migrated

**Given** gate 3 can't be met by values alone
**When** the agent tunes
**Then** it may add Combat purchasables or decision events that recur in late Combat (owner decision #31), each listed in the PR with the pillar it serves and why no choice is strictly dominated; no new mechanic
**And** if a target still can't be met, it gets as close as it can and explains the gap in the PR (and files it, per `run-all-stories.md`)

**Given** the changes
**When** CI runs
**Then** the reachability test (Story 3.8) passes for every MVP phase, no test hard-codes a tuned number, the E2E seeds still satisfy the real guards, and the story file records the before and after report

**Covers:** FR64 (Phase 3+), FR65 (gates 2–3), FR54

**Tuning record (built 2026-11-24, `pnpm sim`, seed 1, first-week schedule, 10 days):**

| | Before (main, c016d4b) | After |
|---|---|---|
| Gate 1, longest idle gap in the first 30 min | 1m 55s PASS (window edge) | 1m 40s PASS |
| Gate 2, day Combat ended | day 1 FAIL | day 7 PASS (seeds 1–4: day 7) |
| Gate 3, check-ins after day 7 | median 20s FAIL | median 10s FAIL (see the PR and its issue) |
| Egg Laying / Colony | 3m 25s ok / 46m 45s ok | 3m 15s ok / 46m 50s ok |
| Combat food-critical, crowded, longest stretch at the floor | not judged | 21 of 35 (≥ 1, ≤ 80%) / 35 (≥ 1) / 0 (≤ 1): PASS |
| Starvation bounds | PASS / PASS | PASS / PASS |
| Army trade-off, Combat check-ins food-critical (default / max-army; both replay Combat from its entry, so the default count differs from the main run's) | 2 / 2 | 24 / 32 (strict) |
| Pacing defects | 0 | 0 |

Values: Combat → Expansion 1,500 workers and 40 battles won; Expansion → Space 5,000 workers; room cost gains a squared term from room 40 to room 260 (`digBalance.roomGrowthSquared` 0.015, `steepFromRoom` 40, `steepToRoom` 260; past 260 rooms grow linearly again, so Expansion is no wall: Space on day 31 in a 60-day run, never within 60 days without the cap); first room 3,100 → 2,800 points; crowding slope 0.02 → 0.015; Click Power 10 → 5 food. Crowding stays in Egg Laying (switching it off there moved gate 1 to 2m 20s). OVERCROWDING. spawns only once crowding costs at least 40 % of the work (`decisionBalance.overcrowdingMinWorkPercent`): Colony's crowding runs at 18–50 % of the work, so the event was always eligible; at 40 % it is eligible on about a third of Colony's looks. Saves from before Story 9.14 keep 6 capacity per room (accepted, not migrated).

### Batch 3: flavour

Written by the run-all-stories session (decision #67, 2026-11-28) after batch 2 shipped. Batch 3 adds texture to the first week: two stone sinks for the DIG loop, things the nest turns up and lets in, who starves first, a tutorial told through the event lines, two milestones, and the nest close-up that gathers them in one place. **The binding rule:** every story keeps every first-week gate as it stands on main (gate 1 and gate 2 pass, Story 9.18's critical-moment bounds and Story 9.16's starvation bounds pass) and leaves gate 3 no worse; gate 3 itself (#507) is fixed by Epic 6's first tuning story. Every story that changes balance asks for the `pnpm sim` verdicts before and after in its PR. Order: stone sinks first (9.19–9.21), then what the nest turns up and lets in (9.22–9.24), then the words and moments (9.25–9.26), then the close-up that shows them all (9.27), then the tuning story (9.28).

### Story 9.19: Sharper mandibles make every press dig more

As a player with stone piling up in Colony,
I want to buy bigger DIG presses with it,
So that stone has a use early and digging by hand stays worth it as rooms grow.

**Acceptance Criteria:**

**Given** the phase is Colony or later and the player has dug at least `mandibleBalance.offerAfterRooms` rooms by hand (FR16's manual-count rule, counted in rooms)
**When** NEST renders its upgrades
**Then** a `SHARPER MANDIBLES` card offers the next level for stone (`floor(baseCost × costMultiplier^level)`, values in `data/balance/`), with its effect stated as `+<n> PER PRESS`, up to a `maxLevel`
**And** buying it goes through a `buyMandibles` intent in `actions/` that returns `Result`; refusals explain themselves (not enough stone, max level)

**Given** a mandible level
**When** a DIG press lands
**Then** the player's own press grows by `perLevel` points a level (a separate term from `pressChunk`, which auto-dig's presses keep using unchanged); the diggers' share, the diggers' own digging and auto-dig are unchanged (Pillar 3: a press is a boost, never a requirement); the extra points bring stone like the rest of the press (`pointsPerStone`)
**And** property tests: a press never digs fewer points after a purchase than before; with or without auto-dig, a player who never taps gets exactly the rooms they got before (mandibles change only the player's own presses)

**Given** the state
**When** a save from before this story loads
**Then** a numbered migration adds the level at 0; prestige resets it with the run

**Given** the simulated player
**When** it has stone and the card is offered
**Then** it buys mandibles through the same intent when the next room is more than one check-in of presses away (its policy, in `src/sim/policy.ts`)
**And** gates 1 and 2 still pass and gate 3 is no worse (before and after verdicts in the PR)

**Covers:** FR67 · FR16 · NFR14

### Story 9.20: Digging in rhythm digs a little faster

As a player who likes to dig by hand,
I want a steady rhythm of presses to dig a little more than mashing or pausing,
So that the first sessions have a small skill to them without ever needing it.

**Acceptance Criteria:**

**Given** DIG presses (the rhythm is kept in a session store in `ui/`, and the press passes it to the intent as `dig(deps, { rhythmStep })`; the system clamps it to `maxSteps`, so the state never holds it)
**When** each press lands within `rhythmBalance.windowMs` (a min and a max gap since the last press, in `data/balance/`)
**Then** the rhythm rises one step, up to `rhythmBalance.maxSteps`; each step adds `percentPerStep` % to the press's own chunk (mandibles included, the diggers' share never); a gap shorter than the min (mashing) or longer than the max (a pause) drops it to zero
**And** the bonus is floored to whole points, and the strongest rhythm adds no more than `rhythmBalance.maxSteps × percentPerStep` % (property test: the bonus never exceeds that cap for any press timing)

**Given** the rhythm is above zero
**When** the DIG button renders
**Then** its hint line shows `RHYTHM ×<n>` in accent (reduced motion: no pulse), and the press feel (Story 9.8) plays a slightly higher crunch per step within the sound rate limits

**Given** the rhythm
**When** the game is hidden or reloaded
**Then** it is session-only (not saved, no migration), keyed to foreground time, and drops to zero on resume

**Given** auto-dig is on
**When** the diggers press
**Then** auto-dig presses never build a rhythm (only the player's own presses do)

**Given** the simulated player
**When** it presses DIG at its usual cadence
**Then** the sim's dig move gains a `rhythm: 'off' | 'cap'` option, and gates 1 and 2 still pass with the rhythm off and with it held at its cap, so no gate depends on tapping (Pillar 3; verdicts for both in the PR)

**Covers:** FR67 · Pillar 3 · NFR14

### Story 9.21: Reinforced rooms hold more before they crowd

As a player whose nest is crowded,
I want to spend stone to shore up the rooms I have,
So that I can choose between more capacity (Gallery), faster digging (mandibles) and less crowding.

**Acceptance Criteria:**

**Given** the phase is Colony or later and the nest has been crowded at least once this run (a `crowdedThisRun` flag the tick sets when crowding first bites, in the same migration as the level; prestige resets it)
**When** NEST renders its upgrades
**Then** a `REINFORCED ROOMS` card offers the next level for stone (values in `data/balance/`), stated as `+<n>% ROOM SPACE`, up to a `maxLevel`; a `reinforceRooms` intent in `actions/` returns `Result`

**Given** a reinforcement level
**When** crowding is computed (`systems/Crowding.ts`)
**Then** room space (`roomSpace()` in `systems/Crowding.ts`, today the nest capacity plus the Warehouse) adds `floor(roomsDug × roomSize × perLevel × level / 100)`; nest capacity, the hard cap on workers, does not change (only Gallery and the Warehouse raise it), so the checks that cap workers (the room-job `at_capacity` refusal in `systems/RoomJobs.ts` and the hatch cap in `systems/Brood.ts`) switch from room space to plain capacity
**And** property test: crowding never rises after a purchase; capacity is the same before and after

**Given** the state
**When** a save from before this story loads
**Then** a numbered migration adds the level at 0; prestige resets it

**Given** the three stone sinks (mandibles, reinforcement, a room job change)
**When** their prices and effects are set
**Then** none is strictly dominant: mandibles and reinforcement join `listItems`/`itemEffects` (`systems/NextAction.ts`) and the dominance checks (`tests/unit/helpers/choices.ts`, `tests/unit/depthBar.test.ts`, `tests/unit/data/phase2Choices.test.ts`) run in a seeded state where both cards are open

**Given** the simulated player
**When** it is crowded for a whole check-in
**Then** it buys reinforcement through the same intent; gates 1 and 2 still pass, both of Story 9.18's crowding bounds hold (at least `crowded.min` crowded Combat check-ins, and no stretch at the floor longer than `maxFloorStretchCheckIns`) and gate 3 is no worse (before and after verdicts in the PR)

**Covers:** FR67, FR60 · Pillar 4

### Story 9.22: Digging turns up finds

As a player opening a new room,
I want the dirt sometimes to give something back,
So that every room is a small surprise.

**Acceptance Criteria:**

**Given** a room opens (by a press, the diggers, auto-dig or in catch-up)
**When** a find is rolled inside `addDigPoints` (`systems/Dig.ts`, one roll per room opened, since one call can open several; never in a listener, AR18) from a keyed `rng` stream (`STREAM_KEYS`, keyed by the seed, the prestige count and the room's number, so any step length gives the same finds)
**Then** with `findBalance.chancePercent` it turns up one find from a table in `data/content/` (copy) and `data/balance/` (weights and amounts): at least a seed cache (food), a stone seam (stone), a nectar pocket (nectar) and an old root (wood); never a combat drop (silk, chitin and venom stay battle-only, GDD *Level Progression*); amounts scale with the room's number and are whole
**And** the find is added at once (no claim button, NFR14) and food from a find respects the food limit (Story 9.15: the excess is lost and counted)

**Given** a find
**When** it lands live
**Then** the `room_opened` event carries the finds, and an event line says what it was (`THE DIGGERS FOUND A SEED CACHE. +<n> FOOD.`), a small glyph sits in that room in the scene until the next room opens, and a short sound plays within the rate limits
**And** in catch-up the return summary lists finds as one line (`<n> FINDS WHILE YOU WERE AWAY`)

**Given** the run
**When** finds land
**Then** the run counts them by kind (`finds`, a numbered save migration adds it at zero; prestige resets it)
**And** no find is ever needed: the reachability test (`tests/sim/reachability.test.ts`, Story 3.8) also runs with `chancePercent` at zero through a balance override, and every phase guard stays reachable

**Given** the simulated player
**When** the pacing report runs
**Then** it prints the finds per day, and gates 1 and 2 still pass and gate 3 is no worse (before and after verdicts in the PR)

**Covers:** FR68 · Pillar 2 · NFR14

### Story 9.23: Intruders slip into the nest, and guards drive them out

As a player in Colony and Combat,
I want something to come into the nest now and then,
So that guards matter before Combat and the nest feels alive.

**Acceptance Criteria:**

**Given** the phase is Colony or later and the game is open
**When** the intruder clock runs (session foreground time only, like decision events; none spawn or queue offline)
**Then** an intruder arrives at a time drawn from a seeded stream between `intruderBalance.spawnMinMs` and `spawnMaxMs`; its kind comes from a table in `data/content/` and `data/balance/` with at least three kinds that take different things (a beetle eats food, a centipede takes larvae from the brood, a rival scout slows digging); at most one intruder is in the nest at a time
**And** it is in state (`intruder: { kind, msLeft, carry } | null`, `carry` holding the fraction of harm not yet whole so any step length does the same harm (ADR 0028), plus `nextIntruderSessionMs: number | null`, reset on every launch like `decision.nextSpawnSessionMs`; a numbered save migration adds both as null; ADR 0019's shape)

**Given** an intruder in the nest
**When** time passes
**Then** it does its harm at its rate until it leaves; each worker on Guard shortens its stay by `perGuardPercent` % (down to a floor) and every guard cuts its rate the same way; with no guards it still leaves on its own after `maxStayMs` (Pillar 4: a setback costs time, never the run)
**And** property tests: harm is whole and never takes a resource below zero; larvae taken never exceed the larvae there; more guards never mean more harm; the queen and eggs are never taken

**Given** an intruder arrives or leaves
**When** it happens live
**Then** an event line names it and what it does (`A BEETLE IS IN THE STORES. GUARDS DRIVE IT OUT.`), the scene draws it as a code-drawn glyph in the room it is raiding, and a polite live-region line announces it; a tap on it opens a peek (what it takes, how long it stays, how many guards it faces) that never blocks DIG
**And** when it leaves, a line says what it cost (`THE BEETLE ATE <n> FOOD.`)

**Given** the game is hidden or reloaded
**When** an intruder was in the nest
**Then** catch-up finishes its stay with the same formula (it was already in state), then no new one comes until the game is open again

**Given** the simulated player
**When** the pacing report runs
**Then** it prints intruders per day and their harm, and gates 1 and 2 still pass, Story 9.16's starvation bounds still hold and gate 3 is no worse (before and after verdicts in the PR)

**Covers:** FR68 · Pillar 4 · FR27

### Story 9.24: The mess hall sets who starves first

As a player in Combat whose army eats more than the colony makes,
I want to choose whether workers or soldiers go hungry first,
So that starvation is something I steer, not only something that happens.

**Acceptance Criteria:**

**Given** the phase is Combat or later
**When** BUILD renders
**Then** a `MESS HALL` building is offered (one level, wood and stone, values in `data/balance/buildings.ts`, its copy in `data/content/buildings.ts`), with a glyph in the line glyph set (ADR 0042); it joins the `BuildingType` union and `BUILDING_MAX_LEVEL` (`systems/BuildingSystem.ts`), `ui/build/buildCatalog.ts` and `listItems`, and `buildings.mess_hall: { level }` comes in the same numbered migration as the order
**And** it passes the Combat depth-bar dominance check (`tests/unit/depthBar.test.ts`): no other Combat item costs no more of every stock and gives at least as much (the starve order counts as an effect in `itemEffects`)

**Given** a built mess hall
**When** the player opens it (a row in NEST's food block or the BUILD card)
**Then** a three-way choice sets the starvation order: `AS THEY COME` (today's order by counts), `SOLDIERS FIRST`, `WORKERS FIRST`; a `setStarveOrder` intent in `actions/` returns `Result`
**And** the order is in state (`starvation.order`, a numbered save migration adds `'as_they_come'`; prestige resets it with the building)

**Given** a starve order other than `AS THEY COME`
**When** an eater starves (`systems/Starvation.ts`)
**Then** an eater from the chosen group whose death helps dies first; when none in that group would help, the other group's helpful eater dies; Story 9.16's rule stands (only an eater whose death raises the food rate starves)
**And** `getSettlesAt(state)` follows the chosen order, and Story 9.17's `SETTLES AT` line reads it (property test: at the settling size the net food rate is zero or better, for every order)
**And** the number of deaths is the same for any step length, within one, for every order (Story 9.16's property)

**Given** the simulated player
**When** the pacing report runs
**Then** it keeps the default order; gates 1 and 2 still pass and Story 9.16's starvation bounds hold (verdicts in the PR)

**Covers:** FR69, FR61 · Pillar 4

### Story 9.25: The first time something happens, a line explains it

As a new player,
I want each new thing explained once, in the event lines, when it first happens,
So that I learn the game by playing it, without a tutorial screen.

**Acceptance Criteria:**

**Given** a table of first-time lines in `data/content/` (one per trigger: at least first room dug, first find, nest full with larvae waiting, first crowded nest, food falling, food at the limit, first starvation death, first intruder, first battle won, first battle lost, first room job chosen, auto-dig offered)
**When** a trigger first happens in a save
**Then** its line is written to the chronicle (and so NEST's event lines) once, prefixed `TIP · `, with a jump to the screen that acts on it where one exists (`LineJump`); it never opens a sheet or a modal and never blocks input
**And** triggers are conditions of the state (checked again after a reload, so a tip queued but not written comes back), and a tip is marked seen only when written, through an action (`markTipSeen`, like `markRevealSeen`; a listener never writes the state, AR18) into `lifetime.tipsSeen`; prestige keeps it, so a second run is not taught again
**And** the numbered save migration that adds `lifetime.tipsSeen` marks as seen every tip the save has already passed (from its counts: rooms dug, battles won, phases completed), so a current player is not taught what they already know

**Given** several triggers at once (a catch-up, a busy tick)
**When** they fire
**Then** at most `tipBalance.perMinute` tips are written a minute, the rest wait in order (a session-only queue), and none fires during the phase reveal or title cinematic

**Given** the settings
**When** the player turns `TIPS` off (LOG → settings, the settings store, ADR 0007)
**Then** no tip is written and none is marked seen; turning it back on writes, at the rate limit, the tips whose condition holds and that are not yet seen

**Given** a test that walks every trigger from a seeded state
**When** each trigger fires twice
**Then** its tip is written exactly once

**Covers:** FR70 · Pillar 2 · NFR15

### Story 9.26: The nest pulls back at 1,000 and 10,000 ants

As a player whose colony just passed a thousand ants,
I want a moment that shows me how big it has grown,
So that the "how did it get this big?" feeling lands.

**Acceptance Criteria:**

**Given** the milestones in `data/balance/` (1,000 and 10,000 ants: workers plus soldiers)
**When** the colony first passes one in a run, live
**Then** the nest scene pulls back over about 2 s to show every dug room at once, holds, then returns (ADR 0047's scene clock; under reduced motion no movement: the scene shows the whole nest for the hold and returns), and an event line marks it (`ONE THOUSAND ANTS.` / `TEN THOUSAND ANTS.`), with a short sound within the rate limits
**And** it never blocks input: DIG, FEED and the tabs stay live; it never fires during the phase reveal or the title cinematic (it waits for them)

**Given** a milestone passed in catch-up
**When** the player returns
**Then** the pull-back plays once after the return summary closes; a milestone never plays twice in a run: it is recorded in the chronicle's `milestones` (`state/chronicle.ts`, already once per run and reset on prestige), so no GameState field or migration is added

**Given** a colony that falls back below a milestone (starvation, battles)
**When** it passes it again
**Then** nothing replays

**Covers:** FR70 · FR44 · Pillar 1

### Story 9.27: The nest close-up shows everything in the nest

As a player who wants to see the whole nest,
I want a full-screen view of it where every chamber, room and visitor can be tapped,
So that the nest itself is where I look things up and change them.

**Acceptance Criteria:**

**Given** the nest scene in NEST
**When** the player taps it anywhere but the brood (which is FEED from Colony on, decision #50) or taps a `VIEW NEST` control
**Then** the nest close-up opens full screen (an overlay in the overlay layer, ADR 0014), drawing the same scene larger, scrollable when it is taller than the screen, with a `CLOSE` control in the thumb zone; Escape closes it through the close shortcut (ADR 0021)
**And** it never opens while a modal sheet (a decision event) is up; an open peek closes when it opens; other sheets wait while it is open (ADR 0014's hold)

**Given** the close-up
**When** the player taps a part of it
**Then** each part shows its facts in a panel at the bottom of the close-up: the queen (eggs a minute), the brood (eggs, larvae, keep target), the workers chamber (workers by role: it takes over the workers chamber peek, which goes away), each room group by job (`<n> GALLERY · <n> LARDER · <n> PANTRY · <n> PLAIN`, with Story 9.14's job change done in the close-up's own panel, through `setRoomJob`, since sheets wait while an overlay is up), the current intruder (Story 9.23's peek moves here) and the run's finds (Story 9.22, by kind)
**And** every part is a button with a label (keyboard and screen readers reach every part in order, UX-DR40), hit targets at least 44×44 px

**Given** the close-up is open
**When** the game runs
**Then** it keeps simulating as usual, and the panel's numbers come from the `select*` selectors (ADR 0001), never from a copy of the state
**And** a phase reveal or decision event that becomes due waits until it closes (the reveal) or opens once it is closed (the decision), never on top of it

**Given** a 360×512 viewport and the 320 px reflow floor
**When** the close-up opens
**Then** nothing scrolls horizontally and the panel never covers `CLOSE` (Playwright spec)

**Covers:** FR71 · UX-DR52 · FR44

### Story 9.28: Tune batch 3 so the first week keeps its gates

As the developer,
I want batch 3's values tuned together,
So that the flavour adds to the first week without moving its walls.

**Acceptance Criteria:**

**Given** the batch 3 values in `data/balance/` (mandibles, rhythm, reinforcement, finds, intruders, tips, milestones)
**When** the agent tunes them against `pnpm sim` (first-week schedule, seeds 1–4)
**Then** gate 1 passes with at least 15 s of margin, gate 2 passes, Story 9.18's critical-moment bounds and Story 9.16's starvation bounds pass, and gate 3 is no worse than on main before Story 9.19 (all before and after verdicts in the PR and the story file)
**And** the report shows at least one find and one intruder in each of days 1–3, and no intruder causes a starvation death in session 1 (new bounds in `pacingTargets`, each a lower and an upper bound: intruders a day `min`–`max`, finds a day `min`–`max`)

**Given** the three stone sinks
**When** the simulated player plays the first week
**Then** by day 7 it buys at least one level of mandibles and of reinforcement and makes at least one room-job change paid in stone, and the report prints the stone spent on each (none strictly dominant)

**Given** the changes
**When** CI runs
**Then** the reachability test passes for every phase, no test hard-codes a tuned number, and the E2E seeds still satisfy the real guards

**Covers:** FR65 (gates 1–2 kept), FR67, FR68

**Tuning record (built 2026-11-28, `pnpm sim`, first-week schedule, 10 days, seeds 1–4):**

| | Before batch 3 (main, ca29b1c) | After (Story 9.28) |
|---|---|---|
| Gate 1, longest idle gap in the first 30 min | 1m 55s PASS (seeds 1–4) | 1m 40s PASS (seeds 1–4: 20 s margin) |
| Gate 2, day Combat ended | day 7 PASS | day 7 PASS |
| Gate 3, check-ins after day 7 | median 10s FAIL | median 10s FAIL (no worse; #507, Epic 6) |
| Story 9.18 Combat bounds; Story 9.16 starvation bounds | PASS; PASS | PASS; PASS (no death in session 1, so none from an intruder) |
| Finds a day, days 1–3 (1–40) | — | PASS (seed 1: 23, 16, 7) |
| Intruders a day, days 1–3 (1–15) | — | PASS (seed 1: 9, 6, 6) |
| Stone sinks bought by day 7 | — | PASS: mandibles 5 levels (9,664 stone), reinforcement 5 levels (22,464), room-job changes paid in stone 19–24 (38,000–48,000), all from day 1 |
| Colony food-critical / capacity-critical (Story 3.11) | 1 / 1 | **0** / 1 (carried to Epic 6, #532) |

Values: no balance value changed in this story; the batch's stories set them (mandibles offered after 4 rooms by hand, `floor(150 × 2.5^level)` stone, +2 a level; DIG rhythm 4% a step to 5 steps; reinforcement `floor(400 × 2.4^level)`, +10% room space a level; finds 25% a room, +2% a room; intruders 5–10 min apart, 60 s at most). The sim gains paid room-job play: a new room becomes a Larder (its free first job) while the food store is full, and a Larder becomes a Gallery for stone once the nest is crowded and the store under half full, so a job change paid in stone happens every day. None of the three stone sinks is strictly dominant: each buys a different effect (bigger presses, room space, a room's job), so no profile covers another (the dominance tests of Stories 9.19 and 9.21 check it), and the sim spends on all three. Colony's single food-critical check-in (main stood exactly at the bound) does not come back: buying either stone sink in Colony removes it, and the one value that restored it (worker upkeep 0.5 → 0.6) broke Story 9.16's starvation bound, so it is left for Epic 6's first tuning story with #532. A perfect DIG rhythm held for the whole of session 1 still ends Colony inside it (Story 9.20's note), filed for Epic 6 too (#541).

**Done when (batch 3):** every batch 3 story is closed, and the Story 9.28 sim run passes gates 1 and 2 and every critical-moment, starvation, intruder and find bound, with gate 3 no worse than before batch 3.

## Epic 10: Every check-in lands, and the second run is faster

After week 1, every check-in in Expansion, Space and Transcendence has about 1.5–2 minutes of play that lands and then stops. A run after a prestige reaches the first run's furthest phase in at most half the time (FR52). From #570 and #596, planned by the run-all-stories session (owner, 2026-11-29, decision #94). The design comes from the `bmad-party-mode` roundtable recorded in `sprint-change-proposal-2026-11-29-epic-10.md` §3, and its decisions are #95–#99 in the GDD decision log.

**The binding rule:** the GDD *Difficulty Curve* timings. Every story keeps:
- gates 1 and 2;
- Story 9.18's Combat bounds and Story 9.16's starvation bounds;
- batch 3's flavour bounds;
- Expansion ending on days 29–49;
- Transcendence reached on days 57–77;
- Story 7.12's endgame bounds.

Every story that changes balance asks for the `pnpm sim` verdicts before and after in its PR (default schedule and length, seeds 1–4). Order: measure (10.1), forays (10.2–10.4), Legacy nodes (10.5), tuning (10.6).

### Story 10.1: The report shows how check-ins end and where a second run spends its days

As the developer,
I want `pnpm sim` to show whether a post-week check-in stops, and which phase holds a second run back,
So that every Epic 10 story is measured against the two misses it must fix.

**Acceptance Criteria:**

**Given** `pacingTargets` (`src/data/balance/pacing.ts`)
**When** the check-in target gains an upper bound
**Then** each post-week `checkIns` target (Expansion and Space) also carries a p90 bound: at most 3 min. The report prints each phase's p90 beside its median and fails the phase when the p90 is over the bound. A median inside 90–120 s with a p90 over the bound still fails, so a wall can't pass as a long check-in. No number is restated in a test.

**Given** the second run (Story 7.10)
**When** the report runs to its default length
**Then** the second-run line also prints the days each run spent in each phase it passed through (onboarding = Phases 1–3, Expansion, Space).
**And** it prints the second run's Legacy Points left unspent when it reached the first run's furthest phase.

**Given** the report today
**When** this story lands
**Then** its PR prints the current verdicts on seeds 1–4 as the epic's baseline. Nothing is tuned here.

**Covers:** FR65 (gate 3), FR52 (measured) · #570, #596 (measured)

### Story 10.2: Forays: short trips from the land

As a player checking in during Expansion,
I want to send small parties on short trips from my land, with my choice of where to send them,
So that every check-in has a minute or two of decisions that land, and then a reason to close the app.

**Acceptance Criteria:**

**Given** the foray pool (a new primitive: recorded as an ADR in `docs/decisions/` before it is built)
**When** time passes in any phase from Expansion on, through the one resume path
**Then** the pool gains a foray charge for every `forayBalance.refillMs` elapsed, up to `forayBalance.maxCharges`.
**And** its refill clock is in state, so any step length gives the same count.
**And** charges are integers that never exceed the cap.
**And** a step with the pool full adds nothing.

**Given** a charge and no foray out
**When** the player sends a foray from a claimed tile with a party of `n` workers (`actions.sendForay`), `n` within the tile's limits
**Then** one charge is spent, and the party leaves its outpost for the trip. The trip lasts `forayBalance.tripMs`, a few seconds.
**And** the trip comes back with loot of the tile's resource that grows with `n`, plus a chance of losing part of the party that also grows with `n`. A bigger party is a trade-off, never strictly better.
**And** one spread-based state write per step.
**And** the refusals are typed: no charge, one already out, not claimed, no worker to send.

**Given** a save from before this story
**When** it loads
**Then** a numbered migration step adds the pool: full, none out.

**Given** the simulated player
**When** it has a charge and no foray out, from Expansion on
**Then** it sends a foray to the claimed tile whose resource the next claim lacks most (`sendForay` through the actions).
**And** a measured check-in does not end on a look that lands nothing while a foray it sent this check-in is due back within `simBalance.waitForReturnMs` (at most 30 s). Expedition and exploration trips (hours) are never waited for.
**And** the report prints the forays sent per post-week check-in (median) and the share of check-ins that start with the pool full (target: at least 1 % and at most 100 %, so a pool never refilled or never spent shows).

**Given** the GDD
**When** this story lands
**Then** *Primary Mechanics* describes forays.
**And** the PR prints gate 3 and the Expansion check-in median and p90 before and after.
**And** gates 1 and 2, Expansion's days 29–49 and Story 6.13's Expansion bounds (food-critical at least 1 and at most 80 %, idle-slot stretch at most 1) are no worse than the 10.1 baseline.

**Covers:** FR48 (a new Expansion verb), FR65 (gate 3) · #570

### Story 10.3: FORAY on FRONT → MAP, one-handed

As a player holding my phone in one hand,
I want to send a foray from a tile's peek and see it come back,
So that the new verb fits the map I already use.

**Acceptance Criteria:**

**Given** FRONT → MAP (`src/ui/front/MapView.tsx`) on a 360×640 touch viewport
**When** the player taps a claimed tile
**Then** its peek offers FORAY through `TILE_ACTIONS` (`src/ui/front/tileActions.tsx`), never on the grid itself. FORAY shows the party size with a `[−] N [+]` stepper, the loot and risk it would bring, and the charges left. While it is disabled, its reason is shown (no charge, one already out, nothing to send).

**Given** a foray out
**When** the player looks at the map
**Then** the tile shows the trip's progress, and its return writes one terse line to the event log with the loot and any losses.
**And** the pool's charges are visible on MAP, with the time to the next charge.

**Given** the Playwright suite
**When** a seeded Expansion save opens MAP
**Then** an E2E test sends a foray from a peek on 360×640 and sees the charge count fall and the return line appear, with time driven by `page.clock`.
**And** the existing MAP specs still pass.

**Covers:** FR48 (UI), UX-DR45 (one-handed) · #570

### Story 10.4: Forays reach near space

As a player in Space,
I want the same foray pool to reach near space,
So that a Space check-in has the same minute or two of decisions, gathering what the Space goal needs.

**Acceptance Criteria:**

**Given** the foray pool from Story 10.2
**When** the colony is in Space or Transcendence and its ship is built
**Then** a foray can also go to near space, chosen from STARS's planet peek (Story 7.3's peek actions). It spends the same pool, takes `forayBalance.spaceTripMs` and brings back loot in a space resource (void crystals, antimatter or dark matter, by the planet's type). The party-size trade-off is the same as on the surface.
**And** there is still one foray out at a time across the surface and space (one pool, decision #96).

**Given** the simulated player in Space
**When** it has a charge and no foray out
**Then** it sends the foray to the planet whose resource the Space goal lacks most (as `planetToExplore`).
**And** the report's foray lines cover Space too.

**Given** a 360×640 touch viewport
**When** a seeded Space save opens STARS
**Then** an E2E test sends a foray to near space from a planet's peek and sees its return line.

**Given** the PR
**When** it lands
**Then** it prints Space's check-in median and p90 and gate 3 before and after.
**And** Transcendence is still reached on days 57–77, and Story 7.12's endgame bounds (entropy above 75 % in at least 1 and at most 33 % of Space check-ins, idle-exploration stretch at most 1) still pass.

**Covers:** FR49, FR53 (Phase 5), FR65 (gate 3) · #570

### Story 10.5: Legacy nodes act on the limits of a second run

As a player who has prestiged,
I want the Legacy tree to loosen what held my last run back,
So that the next run is clearly faster without skipping the main game.

**Acceptance Criteria:**

**Given** `data/prestigeTree.ts`
**When** the one-off limit nodes are added
**Then** the tree has four limit nodes:
- **Deep Stores**, which raises the food limit (`getFoodLimit`) by a share;
- **Old Borders**, which lowers the claim cost's growth (`getClaimCost`'s `growth`) in every run while it is owned;
- **Star Charts**, which raises the loot of explorations and space forays;
- **Old Tunnels** (added while building, decision #100: with claims cheap, the second run waited on workers, which rooms dug cap), which speeds the diggers and auto-dig.

Each node acts on its one limit only, and none skips, claims or unlocks anything. They show in the Legacy panel like the other nodes, and their costs and effects are in `data/balance/`. Tests assert the direction of each effect, never its size.

**Given** the simulated player's claim reserve (`tileToClaim`)
**When** twice a claim's cost is more than the food limit can hold
**Then** the reserve is capped at what the store can hold. A player claims once the store has the price and the reserve that fits, and never waits for a reserve it could never store.
**And** the prestige player buys the limit nodes as soon as it can (`LEGACY_ORDER`), and their prices let one first run's LP buy them on seeds 1–4.

**Given** the PR
**When** it lands
**Then** it prints, before and after, on seeds 1–4: the second run's share of the first run's time and its per-phase days (Story 10.1), gates 1 and 2, and the first run's Expansion end day.
**And** the first run's Expansion still ends on days 29–49. The reserve change moves it, so the claim values may be re-centred here.

**Covers:** FR52 · #596

### Story 10.6: Tune check-ins and the second run together

As the developer,
I want Epic 10's values tuned together against every gate,
So that every post-week check-in lasts 90–120 s and then stops, and a second run takes at most half the first's time.

**Acceptance Criteria:**

**Given** the foray values (`forayBalance`: refill, cap, trip times, loot, risk), the Legacy nodes' costs and effects, and the values they interact with
**When** the agent tunes them against `pnpm sim` (default schedule and length, seeds 1–4)
**Then** each seed has:
- a gate 3 median of 90–120 s;
- Expansion's and Space's own check-in medians of 90–120 s, each p90 within its bound (at most 3 min), every check-in offering a decision and none idle;
- a second run at most 50 % of the first run's time.

**And** gates 1 and 2 pass, along with the first-week bounds (Combat 9.18, starvation 9.16, flavour 9.28), Expansion ending on days 29–49 and Transcendence reached on days 57–77. All are before and after verdicts in the PR and the story file.

**Given** the critical moments
**When** the report judges them
**Then** each keeps a lower and an upper bound in `pacingTargets`:
- Expansion food-critical in at least 1 and at most 80 % of its check-ins;
- no stretch with every expedition slot idle while a tile is hidden longer than 1 check-in (#570);
- entropy above 75 % in at least 1 and at most 33 % of Space check-ins;
- the foray pool full at the start of at least 1 % and at most 100 % of post-week check-ins.

**Given** a window that values can't meet
**When** the agent tunes
**Then** it prefers new decisions and purchasables over slower timers. If a window still can't be met, it keeps the closest result and files a `needs-triage` issue with the verdicts, never widening a window. The story file records the before and after report.

**Covers:** FR52, FR65 · #570, #596 (both close with this story)

**Tuning record (Story 10.6, `pnpm sim` default schedule and length, seeds 1–4):**
- **Values:**
  - Foray pool: a charge every 30 min → **20 min**, cap 6 → **7**. A check-in after a day gap now finds the pool full and plays 7 trips.
  - `SPACE_TO_TRANSCENDENCE` void crystals: 7,000 → **7,500**, to keep Space off its window's low edge.
- **Gate 3** (median after day 7): 75 s → **1m 45s on every seed, PASS** (it was 20–45 s before Epic 10).
- **Expansion** median / p90: 75 s / 90 s → **1m 45s / 1m 50s, PASS**.
- **Space** median / p90: 75 s / 1m 35s–1m 55s → **1m 45s / 1m 50s–2m 30s, PASS**.
- **Second run:** 34 / 34 / 33 / 35 % → **32 / 35 / 35 / 36 %, PASS** (was 63–69 % before Epic 10).
- **Held on every seed:**
  - gates 1 and 2 (1m 40s, day 7);
  - Expansion ends on days 38 / 38 / 36 / 36 and Space on days 61 / 60 / 58 / 59;
  - the Combat, starvation, flavour and endgame bounds (entropy above 75 % in 19–24 % of Space check-ins);
  - Expansion food-critical in 19–30 % of its check-ins;
  - 0 pacing defects.
- **Was still missed after #615, fixed in #614's PR:** the longest stretch of check-ins that start with every expedition slot idle while a tile is hidden. It is now **1 on every seed, PASS** (target ≤ 1). The fix was in the simulated player, not the values:
  - **One long trip out:** with parties out and none still due back after `simBalance.longTripMs` (about a night), the next party goes to the farthest hidden tile, so the slots aren't all empty after a night.
  - **No idle slots for want of a free worker:** when every worker has a job, it takes one off a role to recruit a scout.
  - **Explorations:** the same long-trip rule applies, so Space's idle-exploration stretch is 0 on every seed.

After #614, on seeds 1–4: every gate, bound and phase window passes. Gate 3 is 1m 45s, the second run takes 34–36 %, Expansion ends on days 36–38 and Space on days 59–60.

**Done when (Epic 10):** every Epic 10 story is closed, and the Story 10.6 sim run on seeds 1–4 passes:
- gate 3 and both post-week phases' check-in medians and p90 bounds;
- a second run at most half the first run's time;
- every gate, bound and phase window that held before Epic 10.

## Epic 11: Scouting lasts into Expansion's later weeks

The fog on FRONT → MAP lasts into Expansion's weeks 4–6. Every expedition slot keeps a destination worth sending to, and the last hidden tile falls late in the main game, not in its first days. From #561, plus what main still lacks of #436 and #437 (triage, 2026-11-29), planned by the run-all-stories session (owner, 2026-11-29, decision #103). The design comes from the `bmad-party-mode` roundtable recorded in `sprint-change-proposal-2026-11-29-epic-11.md` §3, and its decisions are #104–#106 in the GDD decision log.

**The binding rule:** the GDD *Difficulty Curve* timings. Every story keeps every gate that passes on main at 9a08fdd (seeds 1–4):
- gates 1, 2 and 3 (gate 3: a median of 90–120 s after day 7, every check-in with a decision);
- Story 9.18's Combat bounds, Story 9.16's starvation bounds and batch 3's flavour bounds;
- Expansion ending on days 29–49, with its post-week median of 90–120 s and a p90 of at most 3 min;
- Story 6.13's Expansion bounds: food-critical in at least 1 and at most 80 % of its check-ins, and no stretch longer than 1 check-in with every expedition slot idle while a tile is hidden;
- Space ending (Transcendence reached) on days 57–77, with Story 7.12's endgame bounds;
- the foray pool full at the start of at least 1 % and at most 100 % of post-week check-ins (Story 10.2);
- a second run at most 50 % of the first run's time (FR52).

Every story that changes balance asks for the `pnpm sim` verdicts on seeds 1–4 before and after in its PR (default schedule and length). Trip timers (`territoryBalance.expedition.baseMs`, `perTileMs`) are not the lever. Order: measure (11.1), survey depth (11.2), show it on MAP (11.3), #437's leftovers on the resource sheet (11.4), #436's leftover intruder chase (11.5), tuning (11.6).

### Story 11.1: The report shows when the fog lifts

As the developer,
I want `pnpm sim` to show the day the last hidden tile is revealed, with a gate,
So that every Epic 11 story is measured against #561.

**Acceptance Criteria:**

**Given** `pacingTargets` (`src/data/balance/pacing.ts`)
**When** it gains `lastReveal`
**Then** the target has a lower bound (`minDay`: 22, the start of week 4) and an upper bound (`maxDay`: 42, the end of week 6).
**And** the report judges the first run only (a prestige draws a new map). The reveal day is the day of the first check-in that starts with no hidden tile (`CheckInRecord.hiddenAtStart === 0`): the sim samples at check-ins, and expeditions resolve in the gaps between them. Amended (decision #110): a check-in that *ends* with every tile seen also counts, dated by its start day, so a reveal in play is not pushed to the next morning.
**And** the gate passes only when the reveal day is at least `minDay`, at most `maxDay`, and no later than the day Expansion ended. The same day counts as within. Revealing the last tile in Space fails the gate, because scouting is Expansion's.
**And** a run whose map is never fully revealed fails the gate, saying so. So does a run whose Expansion never ends within the sim's days. A run that never reaches Expansion has no verdict (`n/a`).
**And** tests of the report's logic import the bounds from `pacingTargets`. No test asserts a balance outcome (`pacing.ts`: "tests never assert them").

**Given** the report
**When** it prints the Expansion lines
**Then** it also prints the day the rival queen's nest was first seen, and the tiles still hidden at the end of each week from week 2 on.
**And** the probes record a new per-check-in field, `rivalSeen`: `s.rivalNest !== null && s.mapTiles[s.rivalNest].discovered`.

**Given** main today
**When** this story lands
**Then** its PR prints the verdicts on seeds 1–4 as the epic's baseline. The new gate is expected to FAIL until Story 11.6 (the last tile falls on about day 10). Nothing is tuned here, and no other verdict moves.

**Covers:** FR48 (measured), FR65 · #561 (measured)

### Story 11.2: Far ground takes more than one trip to scout

As a player in Expansion,
I want the far ground to take several good trips to scout, each one visible progress,
So that the map keeps its secrets through the main game and every expedition still counts.

**Acceptance Criteria:**

**Given** a hidden tile
**When** an expedition to it comes back as a success or a partial return
**Then** the tile gains one survey point (`Tile.surveyed`, a whole number, at most its depth).
**And** the tile is revealed once its points reach its depth. Until then it stays hidden, and its type is never given away.
**And** a lost party adds nothing.
**And** an expedition no longer reveals the tiles around its target: `ExpeditionOutcome.revealed` holds at most the target. `around()` is deleted, since claims use their own `neighbours()`. Claims still reveal their ring (Story 6.2), and decision events that reveal tiles (`reveal_tiles`, `decisions.ts`) still do.

**Given** `territoryBalance.survey`
**When** a tile's depth is asked for (`surveyDepth(s, index)`, pure)
**Then** it grows with the tile's distance from home (8-directional steps). It is never below 1, and a farther ring is never shallower than a nearer one.
**And** the rival queen's nest takes one point less than its ring, never below 1 (its foragers wear a trail).
**And** a tile already seen, or revealed another way, needs nothing more.

**Given** the outcome
**When** it resolves, at any step length and in any order through the one resume path
**Then** it is the same for the same seed (Story 3.1's keyed stream).
**And** one spread-based state write per step.

**Given** a save from before this story
**When** it loads
**Then** a numbered migration step (the next `SAVE_VERSION`) gives every tile `surveyed: 0`.
**And** a hidden tile stays hidden.

**Given** the simulated player (`tilesToExplore`, `expeditionMoves`, `src/sim/policy.ts`)
**When** it picks a hidden tile
**Then** among the nearest, it prefers the one with the most survey points, so points aren't spread thin. #614's long-trip rule still sends one party to the farthest hidden tile.
**And** this is player behaviour, not balance (it ships here, so this story is measured with a player that can survey).

**Given** the GDD
**When** this story lands
**Then** *Primary Mechanics* (expeditions) describes survey depth.
**And** the PR prints, on seeds 1–4, the 11.1 gate and every gate in the epic's binding rule, before and after.
**And** the starting depths keep every gate in the binding rule passing, including:
- Expansion's days 29–49;
- the every-slot-idle stretch ≤ 1.

Only the 11.1 last-reveal gate may still fail until Story 11.6 tunes it.

**Covers:** FR48 · #561

### Story 11.3: The tile peek shows how far a survey got, one-handed

As a player on a phone,
I want a hidden tile's peek and the expedition's result to show how far its survey got,
So that I can see a trip paid off even when the fog stays.

**Acceptance Criteria:**

**Given** FRONT → MAP (`src/ui/front/MapView.tsx`) at 360×640
**When** the player taps a hidden tile with survey points
**Then** its peek shows `SURVEYED n OF m` (copy in `MAP_COPY`), reachable with one thumb. Amended (#621, decision #110): `m` is the depth of the tile's ring, never the rival nest's shallower trail, so the line never gives the nest away; the nest comes out of the fog a trip early. A hidden tile with no points shows no line.
**And** the peek's EXPEDITION action (`TILE_ACTIONS`) is unchanged.

**Given** an expedition that comes back
**When** its result is shown (UX-DR45's result sheet and the log line)
**Then** a trip that added a point without revealing the tile says so with the same copy as the peek (`SURVEYED 2 OF 3`, one `MAP_COPY` entry). A trip that revealed it names the terrain.
**And** a lost party's result says nothing about the survey.

**Given** the selectors
**When** the map renders
**Then** the survey count is read from `select*` slices (`src/state/selectors.ts`), and existing `data-*` / `id` selectors are kept.
**And** a Playwright spec seeds a hidden tile with points (a well-formed save, Expansion guards met) and asserts the line is visible at 360×640.

**Covers:** FR48, UX-DR45 · #561

### Story 11.4: The sheet warns before trouble lands (#437)

As a player reading the resource sheet on a phone,
I want hunger and a full nest called out before they bite, and the food cost shown where I add eaters,
So that I can fix a problem while it is still a choice.

**Acceptance Criteria:**

**Given** the verdict line (`getVerdict`, `src/systems/Verdict.ts`)
**When** food falls
**Then** it reads in three steps, worst first as today:
- `FOOD FALLING · LASTS <t>` while the runway is longer than `verdictBalance.runsOutWithinMs`. Both are new: `src/data/balance/verdict.ts`. This step renames today's `FOOD LASTS <t>`, so the tests and specs that assert that copy change with it;
- `FOOD RUNS OUT IN <t>` once the runway is within it;
- `STARVING · …` as today.

**And** the bound is imported in tests, never restated. A longer runway never shows a worse step.

**Given** free rooms and a brood that will fill them at the current rates
**When** the nest is not yet full
**Then** a new verdict kind, `nestSoon`, reads `NEST FULL IN <t>`. It sits in `VERDICT_ORDER` after `nest` and before `growing` (`['starving', 'food', 'limit', 'nest', 'nestSoon', 'growing']`), and its tap opens the same fix as `NEST FULL`.
**And** it never shows while the nest is already full, or when the brood would not fill it.

**Given** the controls that add eaters
**When** the player looks at a role's `[+]` on WRKR and at the maturing larvae (the brood line)
**Then** each shows its food price, per minute under 1/s, through `formatSheetRate`:
- **The maturing larvae** show the food they will eat as workers (`+x/M EATEN`, from the same `perWorkerEats` the sheet uses, `ResourceSystem.ts`), counting only the larvae the free rooms can take.
- **A role's `[+]`** moves a worker who already eats, so it shows the net food change of that move (`FOOD +x/M` for GATHER, `FOOD −x/M` in warn for a role that stops the worker bringing in idle food). Amended while building, decision #107: `+x/M EATEN` would claim an eater that isn't added.

The soldier card's tag (Story 9.12) is unchanged.

**Given** the sheet
**When** these lines render at 360×640
**Then** the copy is in `src/data/content/verdicts.ts`, the slices come from `select*` selectors, and existing `data-*` / `id` selectors are kept.
**And** a Playwright spec seeds a falling colony and asserts the `RUNS OUT IN` step and a role price tag are visible.

**Given** balance
**When** this story lands
**Then** no value that the sim reads changes. The PR prints gates 1–3 on seeds 1–4 before and after, as a check that nothing moved.

**Covers:** UX-DR8 · #437 (asks 1, 4 and 5, the parts main still lacked)

### Story 11.5: Chase an intruder out by hand (#436)

As a player whose nest has an intruder in it,
I want to tap it to chase it out, with a small reward when I drive it off,
So that an intruder is a moment to act on, not only a peek.

**Acceptance Criteria:**

**Given** an intruder in the nest (Story 9.23)
**When** the player taps it in the scene or the close-up (`actions.chaseIntruder`)
**Then** each tap cuts its stay by `Math.floor(intruderBalance.chaseCutMs / guardFactor(s))`. Amended (decision #110): capped at `maxStayMs / chaseMinTaps`, so a fresh intruder always takes at least two taps however many guards. `guardFactor` shrinks as guards are added, so more guards never cut less (an invariant test).
**And** a short cooldown (`chaseCooldownMs`, kept in state) stops the chase being spammed.
**And** the peek stays reachable through its own control.
**And** when the taps drive it out before its stay runs out, the colony gets a reward of whole amounts (`intruderBalance.chaseReward`; amended, decision #110: never past the food limit, so a full store gets less, down to none), drawn from a keyed stream on the intruder's arrival count (`keyedStream(seed, prestige.count, STREAM_KEYS.chase, s.intrusions.arrived)` with a new `STREAM_KEYS.chase`, Story 3.1; the intruder has no id). The same save gives the same reward at any step length.
**And** an intruder that leaves on its own gives nothing, as today.
**And** one spread-based state write per action. Refusals are typed (no intruder, cooling down).

**Given** a save from before this story
**When** it loads
**Then** a numbered migration step (the next `SAVE_VERSION` after Story 11.2's) adds the chase cooldown, ready.

**Given** feel (Story 9.8)
**When** a tap lands
**Then** a new `FEEL_TRIGGERS` row (`src/platform/gameFeel.ts`) plays a chase puff and sound, and the drive-out plays the breakthrough hook. Its hooks exist in `src/ui`, as `tests/unit/platform/gameFeel.test.ts` checks for every row.
**And** a 360×640 Playwright spec seeds an intruder, taps it out and asserts the reward line in the log.

**Given** balance
**When** this story lands
**Then** the simulated player does not chase (tapping stays optional, Pillar 3).
**And** the PR prints, on seeds 1–4, before and after:
- gate 1;
- the flavour bounds: intruders 1–15 a day on days 1–3 and finds 1–40 a day;
- gates 2 and 3.

**Covers:** FR68 · #436 (ask 8's chase and reward, the part main still lacked)

### Story 11.6: Tune the survey depths against every gate

As the developer,
I want the survey depths tuned against every gate,
So that the last tile falls in Expansion's later weeks and nothing else moves.

**Acceptance Criteria:**

**Given** `territoryBalance.survey` (the depths and the rival nest's trail), and the values they interact with (scout cost, risk)
**When** the agent tunes them against `pnpm sim` (default schedule and length, seeds 1–4)
**Then** each seed reveals its last hidden tile on day 22–42 and no later than the day Expansion ended (11.1's gate).
**And** every gate in the epic's binding rule passes, with before and after verdicts on seeds 1–4 in the PR and in this story file. These include:
- gates 1–3 (gate 3 at 90–120 s);
- Expansion's days 29–49;
- the second run ≤ 50 %.
**And** trip timers are not changed. Amended while tuning (decision #108): the base timers (`baseMs`, `perTileMs`) are unchanged, but deep hidden ground adds `survey.perDepthMs` per depth step. Without it, every trip was home before morning once the land had grown, and the every-slot-idle stretch reached 3–14.

**Given** the critical moments
**When** the report judges them
**Then** each keeps a lower and an upper bound in `pacingTargets`:
- Expansion food-critical in at least 1 and at most 80 % of its check-ins;
- no stretch with every expedition slot idle while a tile is hidden longer than 1 check-in;
- the last reveal on days 22–42 and within Expansion.

**Given** a window the values can't meet
**When** the agent tunes
**Then** it keeps the closest result and files a `needs-triage` issue with the verdicts. It never widens a window.

**Covers:** FR48, FR65 · #561 (closes with this story)

**Tuning record (Story 11.6, `pnpm sim` default schedule and length, seeds 1–4, before = main 7ddabc8):**
- **What the measurements found:** claims, not expeditions, cleared the fog. A claim revealed its whole ring: on seed 2, 15 claims on day 7 showed 43 tiles at once. Deeper survey tables alone left seeds 2 and 3 at days 18–21. Once the land had grown, every trip was also home before morning.
- **Values (decision #108), in `territoryBalance.survey`:**
  - `depthByRing`: [1, 1, 1, 2, 3] → **[1, 1, 2, 3, 5]**;
  - `rivalTrail` stays 1;
  - new **`claimRevealsUpTo: 3`**: a claim reveals ring tiles up to depth 3 and adds a survey point to deeper ones;
  - new **`perDepthMs: 150 min`**: deep hidden ground takes longer, by its ring's depth.

  The base trip timers and the risk are unchanged.
- ~~**The simulated player (decision #109, behaviour):** a building paid in a goal stock (Space's space resources) waits until twice its price is held.~~ Withdrawn by decision #111: the stall check now counts a day that earns, so spending the goal stock is no longer a stall and the reserve is not needed. Re-measured without it on seeds 1–4: every gate still passes (16 of 16), the last reveal days are unchanged, and the first run reaches Transcendence a few hours to half a day sooner (days 57–58).
- **Last reveal:** day 10 / 8 / 9 / 10 → **day 32 / 26 / 26 / 31, PASS.** Each is within Expansion, which ends on days 37 / 37 / 36 / 36.
- **Held on every seed:**
  - gate 1 at 1m 40s, gate 2 on day 7, gate 3 at 1m 45s;
  - Expansion food-critical in 18–31 % of its check-ins;
  - the every-slot-idle stretch at **1**;
  - Space ending on days 60 / 60 / 58 / 59;
  - the post-week medians and p90s (Expansion 1m 50s, Space 1m 50s–1m 55s);
  - entropy above 75 % in 19–24 % of Space check-ins;
  - the second run at 33–36 %;
  - 0 pacing defects;
  - **0 FAIL lines and no FAST or SLOW phase.**

**Done when (Epic 11):** every Epic 11 story is closed, #436 and #437's leftovers are built (Stories 11.4–11.5), and the Story 11.6 sim run on seeds 1–4 passes:
- the last-reveal gate (days 22–42, within Expansion);
- every gate, bound and phase window that held before Epic 11.

## Epic 12: The game fits a phone, at any text size

Every screen of every phase reads and plays one-handed on a phone from 320 to 412 px, at 100 % and 200 % text. The information moves to where a phone has room, instead of being squeezed in.
- **Origin:** planned by the run-all-stories session for the owner's mobile UX pass (owner, 2026-12-01, decision #112). It folds in #489, #491 and #493.
- **Sources:** the audit is `ux-audit-2026-12-01.md`. The design comes from the `bmad-party-mode` roundtable in `sprint-change-proposal-2026-12-01-epic-12.md` §3. The decisions are #112–#115 in the GDD decision log. The readiness fixes are in §6 of that proposal.

**The binding rule:** the GDD *Difficulty Curve* timings. Epic 12 changes no balance value and no save field, so no `pnpm sim` gate moves, and no story runs or reports `pnpm sim`.

**Rules for every story:**
- **Hooks:** every existing `data-*` / `id` hook stays, or moves with its name kept. Where a story moves one (a reason from `[data-cost]` to `[data-reason]`), it says so, and the specs that read it move with it. Rewording an existing test to match new copy is not weakening it.
- **Actions:** every action keeps its `ActionResult` and its events.
- **Docs:** each story amends the DESIGN.md / EXPERIENCE.md section it changes, in the same PR, and names any earlier story's AC it amends.
- **Audit counts:** each story runs `pnpm ux:audit` (Story 12.1) before and after, and puts both theme counts in its PR. Its own theme goes down, and no other theme goes up.
- **Story 1.31's invariants hold throughout:**
  - no horizontal scroll at 320 px;
  - nothing clipped;
  - every tap target at least 44 × 44 px;
  - no text below 12 px;
  - the viewport never disables zoom.

**The seedable sheets** (one list shared by Stories 12.1, 12.4 and 12.10):

| Phase | Sheets |
|---|---|
| Phase 1 | the brood peek |
| Colony | the room choice (DIG one press from a room), the room jobs sheet, a timed decision, the nest close-up, the intruder close-up part |
| Combat | the battle summary |
| Expansion | the tile peek (a claimed tile with an outpost) |
| Space | the planet peek |
| Any phase | the resource sheet, Settings, and Story 12.5's rule sheet |

These are out of scope (not seeded): the offline summary, the phase reveal, the endings, the victory choice, expedition and exploration results, the failure sheets, the title cinematic and the pause overlay.

**Order:**
1. measure (12.1);
2. rows stack (12.2);
3. the wrap rule and reasons (12.3);
4. sheets (12.4);
5. automation rules (12.5);
6. scene labels (12.6);
7. the chrome (12.7);
8. the late-game screens (12.8);
9. one visual language (12.9);
10. CI invariants (12.10).

### Story 12.1: The layout audit runs from the repo

As the developer,
I want `pnpm ux:audit` to capture and check every screen of every phase on phone sizes,
So that every Epic 12 story is measured against the same audit.

**Acceptance Criteria:**

**Given** the repo
**When** `pnpm ux:audit` runs (a new `package.json` script)
**Then** it runs Playwright with its own config, `playwright.audit.config.ts`, over `tests/audit/`, outside `tests/e2e/`, so CI never runs it.
**And** it reuses the E2E `webServer` (bundle build + preview).
**And** it seeds one save per phase from Egg Laying to Transcendence:
- each seed is built from `createInitialState()` overrides, at `SaveManager.SAVE_VERSION`;
- each satisfies the real guards in `transitions.ts` (`tests/e2e/helpers/guards.ts`);
- each is "mid-phase rich", as in `ux-audit-2026-12-01.md` § Method.

**And** it opens every tab and FRONT view and every seedable sheet (the epic's list).
**And** it runs at 320×568, 360×640 and 412×915, each at 100 % and 200 % text (root 32 px, as in `text-reflow.spec.ts`), in a touch context (`hasTouch`, `isMobile`), with game time frozen (`page.clock`).
**And** it writes its screenshots and a report (counts per theme, then each finding with phase, view, width, text size, hook and text) to `ux-audit-output/`, which is git-ignored.

**Given** the checks
**When** they are written
**Then** they live in one module, `tests/layout/checks.ts`, shared with Story 12.10. Each is a pure function over measured boxes and text, fed by one in-page measuring function. The checks are:
1. **Horizontal overflow.**
2. **A word broken across lines:** a word or number laid out across two line boxes, a finding only when its unbroken width fits its line box.
3. **Clipped text.**
4. **A small tap target:** under 44 × 44 px.
5. **An overlap:** a label or control overlapping another that is not its ancestor.
6. **A tall control row:** a controls part matched by a listed selector (`.stepper__row`, `.automation-row__line`, `[data-sheet-actions]`, `.room-jobs__row`, Settings option rows, and Story 12.2's controls part once it exists) taller than 2 line boxes plus 44 px.
7. **A sheet button outside the viewport,** when scrolling the sheet's own content can't bring it in.
8. **Too little content height:** under 50 % of the viewport between the shell bands, on WRKR, BUILD, LOG and FRONT.

**And** a finding under a fixed band (content scrolled under the tab bar or the primary zone) is not reported.
**And** findings map to the audit's themes by a selector table in the audit config:

| Finding | Theme |
|---|---|
| A finding inside `[data-automation]` | 4 |
| The `[data-cost]` / `[data-reason]` of a disabled control | 3 |
| An overlap inside the nest scene | 5 |
| A sheet button outside the viewport | 2 |
| A finding at 200 % only | 1 |
| A small tap target | 7 |
| Text under 12 px | 8 |
| Anything else | 6 |

**Given** the checks
**When** the unit tests run (Vitest, jsdom, no layout)
**Then** each check has a box fixture that must trigger it and one that must not.
**And** one Playwright harness page (`tests/e2e/harness/layout-checks.html`, run by an E2E) proves the in-page measuring function feeds each check: one element per check that must be reported.
**And** the PR records the baseline theme counts on main.

### Story 12.2: Rows stack when they don't fit

As a player on a narrow phone or with large text,
I want a row's label and its controls to stack instead of squeezing each other,
So that I can read the label and reach the controls at any text size.

**Acceptance Criteria:**

**Given** a row with an info part and a controls part
**When** the character grid is `narrow` (< 28 columns, `charGrid.ts`), or the controls don't fit beside the info at their minimum width
**Then** the controls move onto their own line under the info, at full width. DESIGN.md's "below 28 columns, aligned rows become label-over-value stacks", built at last (new UX-DR54).
**And** the rows are:
- the WRKR role rows;
- the BUILD cards;
- the WAR mutation rows;
- the FRONT recruit rows;
- the room-job rows;
- the Settings option rows;
- the tile peek's outpost row;
- NEST's room-jobs line, where `ROOMS` becomes a `Button` (it is a bare text button today).

**And** the info part is never narrower than its longest word. At 200 % text no role name reads one letter per line (the audit's `G/A/T/H/E/R`).
**And** one shared layout does it, with parts carrying `[data-row-info]` and `[data-row-controls]`. If it is a primitive (`ui/primitives/Row.tsx`), it is recorded as ADR 0054.

**Given** WRKR at 320×568 and 360×640 at 200 % text, in Colony, Combat and Transcendence
**When** the role rows render
**Then** no role name or value has a word broken across lines (Story 12.1's check), the `[−]` / `[+]` stay at least 44 × 44 px, and the role bar never runs under a control.
**And** the value column lines up across rows at every width.
**And** `text-reflow.spec.ts` still passes, with no assertion weakened.

### Story 12.3: Words never break, and a disabled row control says why on its row

As a player,
I want to read why a control is disabled, in whole words, in one place,
So that a greyed-out button tells me what to do next (#489).

**Acceptance Criteria:**

**Given** the wrap rules
**When** this story lands
**Then** `overflow-wrap: anywhere` becomes `overflow-wrap: break-word` in `reflow.css`, `Button.css`, `log.css`, `NestCloseUp.css`, `entropy.css`, `stars.css`, `SettingsSheet.css` and `Toast.css`.
**And** numbers with their unit (`60.0K`, `+0.5/S`) and multipliers (`×MAX`) are kept whole (no break inside them).
**And** `.meter__cells` keeps `word-break: break-all`, because it holds only cell glyphs.
**And** the title cinematic, finale, phase reveal and `debug.css` are out of scope.
**And** a word longer than its whole line may still break rather than overflow. Story 12.1's check doesn't count it.

**Given** a disabled control inside a row (Story 12.2's layout: a stepper's `[−]` / `[+]`, a BUILD buy, a mutation, a recruit, a room job)
**When** it renders
**Then** the control shows only its face (dashed border, dim), with no reason text inside it.
**And** the row shows one reason line under it, full width, in whole words, hooked `[data-reason]`. It holds the reason of the row's main control (the `[+]` on a stepper, the buy on a card), and is absent when that control is enabled (new UX-DR55).
**And** the reason stays each disabled control's accessible description (`aria-describedby`).
**And** a `Button` outside a row (primaries, sheet choices, the battle summary's `> CHANGE`) keeps its reason on its cost line, `[data-cost]`, as Story 1.11 says. This amends Story 1.11 for row controls only.
**And** specs and tests that read a row control's reason from `[data-cost]` move to `[data-reason]`: `button-primitive.spec.ts`, `front-war.spec.ts`, `Button.test.tsx`, and any others the PR finds.

**Given** a disabled control
**When** the player taps it
**Then** its reason is announced (the polite live region). In a row, the reason line shows that control's reason and flashes once, with no flash under reduced motion.
**And** the tap fires no action (Story 1.11).

**Given** the reason copy
**When** this story lands
**Then** `src/data/content/refusals.ts` replaces `src/ui/front/refusalText.ts`. It has one function per `RefusalReason`, taking `{ missing?: { resource, amount }[], what?: string }`. The UI computes `missing` from the price and the current selectors, and `ActionResult` is unchanged. The copy:

| Reason | Copy |
|---|---|
| `cannot_afford` | `needs <n> more <resource>`, joined with ` · ` |
| `no_free_workers` | `no free workers` |
| `none_assigned` | `no one assigned` |
| `at_capacity` | `at capacity` |
| `slots_full` | `no free slots` |
| `locked` | `needs <prerequisite> first` |
| `max_level` | `at the top level` |
| `already_owned` | `no more to buy` |
| `already_running` | `at work already` |
| `not_running` | `no run to stop` |
| `too_few_researchers` | `needs <n> more researchers` |
| `no_soldiers` | `no soldiers` |
| `not_ready` | `needs more time` |
| `not_adjacent` | `needs a tile next to yours` |
| `hidden` | `needs scouting first` |
| `unknown_id` | `no such thing` |
| `unavailable` | `no use right now` |
| `starving` | `no food: the colony is starving` |

**And** the UI-only reasons follow the same rule:
- `BUILT` and `MAX LEVEL` become `at the top level`;
- `NOT YET` becomes `needs <prerequisite>`;
- `train soldiers first` becomes `needs soldiers`;
- `3 of 3 out · back in 14m` becomes `no free slot · back in 14m`;
- the automation stepper's `at the most` and `at none` stay;
- `ROOM_JOB_REFUSALS` follows the same rule.

**And** EXPERIENCE.md's State Patterns table is amended to match.
**And** a unit test checks that every `REFUSAL_REASONS` entry has copy, and that every reason the UI shows starts with `needs`, `no` or `at`. `NOT ENOUGH RESOURCES` is gone from `src/` (a grep test).

**Given** WRKR at 320, 360 and 412 px at 100 % and 200 % text, in Colony with a full nest and every worker assigned (#489's state)
**When** the role rows render
**Then** no word of any `[data-reason]` is broken across lines (an E2E).
**And** #489 closes with this story.

### Story 12.4: Sheets and peeks show their actions

As a player,
I want every action of a sheet in view when it opens, and the game's own controls still reachable under a peek,
So that a choice is never off screen, and a peek never blocks play.

**Acceptance Criteria:**

**Given** a peek (`PeekSheet`: the brood peek, the room choice, the room jobs sheet, the tile peek, the planet peek, the intruder part)
**When** it opens
**Then** it sizes to its content up to half the viewport height (`50dvh`), replacing the 160 px cap (new UX-DR58).
**And** it sits above the primary zone and the tab bar, which stay visible and tappable while it is open.
**And** when it was opened from a tile, a planet or a scene part, the thing tapped stays visible: the map or star view scrolls it clear, or the peek leaves it uncovered.
**And** this amends DESIGN.md's peek (at most 160 px, at most two actions).

**Given** a modal sheet (a decision, a battle summary, the victory choice, the resource sheet, Settings, expedition and exploration results)
**When** it opens
**Then** it keeps its height rules. Amended in the build: on phones the resource sheet's cap rises from 55vh to `min(85vh, max(55vh, 20rem))`. At 200 % text a resource's row of buttons is taller than a 55vh pane, so the row could never be scrolled fully into view.

**Given** any sheet
**When** it lays out
**Then** its footer is its `[data-sheet-actions]`: the sheet's own choices and `[CLOSE]`. The footer is always in view, and the content scrolls above it.
**And** per-item actions (the tile, planet and room-job rows) are content and scroll above the footer.
**And** a footer never takes more than a third of the viewport.
**And** a timed decision's choices are all in view from the moment it opens, at every width and text size. Amended in the build: a sheet that can't be closed (a timed decision) may take the full height, and its footer takes what its choices need. At 320 px with 200 % text, two choices need 318 px against a third of 189 px, and a choice off screen while its timer runs is a trap, so the choices win over the third.

**Given** the room choice (Story 9.14)
**When** a DIG press opens a room
**Then** its picks (one per `ROOM_JOBS` entry, plus PLAIN) are name-only buttons in its footer, two to a row (`GALLERY PANTRY` / `LARDER PLAIN`). The footer is at most 3 rows of controls at 320×568 at 200 %.
**And** each pick's hint is its accessible description, and is listed in the content above (`GALLERY · HOLDS TWICE AS MANY ANTS`), wrapping at spaces.
**And** `[data-room-job-pick]` stays.
**And** `> DIG` stays visible and tappable while the choice is open: Story 9.14's "never blocks DIG" holds.

**Given** every seedable sheet (the epic's list) at 320, 360 and 412 px at 100 % and 200 % text
**When** it opens
**Then** every one of its buttons is in the viewport, or brought into it by scrolling the sheet's own content, never the page and never the footer (an E2E).

**Given** the nest close-up (`NestCloseUp.tsx`) at 320×568 at 200 % text
**When** it opens
**Then** its part tabs are one row (short forms, as Story 12.7's tab bar), and its panel scrolls inside the overlay and never clips. Amended in the build: one row can't hold six 44 px tabs at 320 px with 200 % text (304 px against 288), and a sideways-scrolling row breaks Story 1.31 (no sideways scroll). So the tabs wrap into rows, in whole words, every tab on screen, at most two rows at 100 % text.
**And** `CLOSE` stays in view (Story 9.27).

### Story 12.5: An automation rule reads as one line and opens to edit

As a player,
I want each automation to read as a sentence I can check at a glance, and to edit it in a sheet,
So that the rule stops being a three-line control panel (#493).

Depends on Story 12.4 (peeks size to their content, with a footer).

**Acceptance Criteria:**

**Given** an automation row (every user of `AutomationRow`: the Phase 1 lay row, the brood line's lay row, train, scout and warrior)
**When** it renders
**Then** it is the rule as a sentence button, `KEEP 20 IN THE BROOD ▸` (the verb's `keep` words from its definition), plus the `[AUTO]` toggle at the row's end (new UX-DR56). The toggle already says AUTO.
**And** while AUTO is on, the status line shows dim under it, as today. It keeps today's text (`holding at n`, `n of m`, `· <block>`) and `[data-automation-status]`.
**And** at 360 and 412 px at 100 % text, with any target up to the maximum, the row is one line plus the status line (an E2E).
**And** at 320 px, and at 200 % text, the sentence wraps at spaces only. `[AUTO]` stays at the end of the row's first line and never sits between the sentence's words. The row is at most 3 lines, including the status line. Amended in the build: at 200 % text a line holds 14 to 20 characters, `[AUTO]` takes about 7 of the first, and a block reason (`holding at 85 · no free workers`) needs two lines on its own. So at 200 % text the sentence is bounded alone: at most 3 lines, and 2 from 412 px. At 320 px and 100 % text the row stays at most 3 lines with its status line.
**And** the `[AUTO]` toggle keeps `button[data-action="toggle-automation"][aria-pressed]`, and turning it on or off takes one tap, as today.
**And** the compact row becomes the same sentence. On the brood line it sits on its own line under `BROOD n EGGS · n LARVAE`. This amends Story 9.7's one-line brood control and #493's triage note to keep the compact row as it is (decision #112 delegates this).

**Given** the sentence button
**When** the player taps it
**Then** a rule sheet opens (a peek) with the target stepper (`[−] N [+]`, ×1 / ×10 / ×MAX, hold-to-repeat), the `[AUTO]` toggle and a `DONE` that closes it.
**And** the stepper keeps `[data-automation-target]` and `[data-step]`, and each step applies at once through `actions.setAutomationTarget`, as today.
**And** the sheet never stacks on another sheet (Story 1.14).
**And** it moves focus to its header when it opens and returns focus to the sentence button when it closes. `PeekSheet` gains an opt-in `focus` prop, which amends DESIGN.md's peek for this sheet.

**Given** Phase 1 at 360 px at 100 % text (#493's state)
**When** NEST renders
**Then** the brood automation row is one 44 px line plus its status line.
**And** #493 closes with this story.

### Story 12.6: Scene labels never cover a control

As a player,
I want the nest scene's labels to sit inside their chambers and never on a button,
So that I can read the scene and tap LAY EGG and the intruder (#491).

**Acceptance Criteria:**

**Given** the nest scene (`NestScene.tsx`)
**When** it places the chamber labels (`button[data-chamber="brood|workers"]`), the queen's control (`[data-queen-tap]`) and the intruder (`[data-intruder]`)
**Then** a pure function places them: a new `ui/scenes/labelPlacer.ts`, recorded as an ADR in `docs/decisions/` (new UX-DR57). Rooms stay unlabelled.
**And** the function takes the chambers' boxes, the controls' boxes and each label's measured size. It returns a position for each label where:
- the label's visible plate (`.nest-chamber__plate`) is inside its chamber;
- its hit area may extend past the chamber, but never overlaps another control's hit area.

**And** when a label can't fit in its long form, it uses its short form. When the short form can't fit, it moves to the text line under the scene. A label is never dropped (unit-tested over random chamber and label sizes).

**Given** the brood button in the scene (from Colony on it is the FEED button, `NestSceneArea.tsx`)
**When** it renders
**Then** it shows a short form: `FEED 3·2` while FEED can act, `BROOD 3·2` otherwise (#509's rule kept: the prompt and the blocked state never show together). Blocked, it shows only its disabled face.
**And** FEED's reason (`nest full`, `no larvae`) moves to NEST's brood line (`BroodLine.tsx`) as that row's reason line (`[data-reason]`, Story 12.3), keeping `[data-feed-reason]` on it.
**And** the button's accessible name stays `Brood: n eggs, n larvae. Feed: <reason>` / `Feed the brood: …`.
**And** the full counts stay in the brood line from Colony on, and in the brood peek in Phase 1.
**And** this amends Story 9.4, DESIGN.md's brood control and EXPERIENCE.md's FEED line. `tests/unit/ui/nest/NestSceneArea.test.tsx` moves to the new copy and keeps its invariant that the prompt and the reason never show together.

**Given** the character grid is `narrow` (< 28 columns)
**When** the scene renders
**Then** the chamber buttons move into the text line under the scene (`BROOD 3·2 · WORKERS 100`), wrapping at spaces. The scene shows only the drawing.
**And** the chamber buttons keep `button[data-chamber]`, their accessible names and their 44 px targets, and the FEED tap still works from there.

**Given** every phase from Egg Laying to Transcendence at 320, 360 and 412 px at 100 % and 200 % text
**When** NEST renders with a full nest, larvae waiting and an intruder (from Colony on)
**Then** no chamber label overlaps `button#click-egg`, `[data-intruder]` or another chamber label (an E2E over bounding boxes).
**And** above 28 columns every placed label is inside the scene's box.
**And** #491 closes with this story.

### Story 12.7: The chrome fits any text size

As a player with large text,
I want the strip, the tab bar and the primary zone to leave the screen to the game,
So that I still see what I'm playing at 200 % text.

**Acceptance Criteria:**

**Given** the tab bar
**When** it renders at any width and text size
**Then** it is one row and never wraps.
**And** each `TabDef` gains a `glyph` from the line glyph set (new glyphs in `src/ui/glyphs/`, added to DESIGN.md).
**And** when the labels don't fit on one row, each tab shows its glyph, and only the active tab adds its 4-letter form (`NEST WRKR BLDG FRNT LOG`), inverse (new UX-DR59).
**And** every tab keeps `[data-tab]`, `role="tab"`, its accessible name and its 44 px target.

**Given** the primary zone
**When** a tab has a primary action
**Then** the primary is full width on every tab (NEST, WRKR, BUILD, FRONT) and one line.
**And** the verb is never cut. When the full target doesn't fit, the primary shows the item's short name (`short` in `src/data/content/`, at most 16 characters), and a target is never cut inside a word.
**And** this amends Story 1.31's narrow-grid rule for the primary zone (`reflow.css`). `text-reflow.spec.ts`'s designed-truncation exception is updated for the primary zone, weakening no other assertion.

**Given** a tab with no primary action (LOG, MAP, STARS, or WRKR with no suggestion)
**When** it renders
**Then** the primary zone takes no height. The content uses it, and the scroll areas' bottom padding follows.

**Given** the strip (`[data-shell-strip]`: the top bar and the resource cells)
**When** it renders below 28 columns
**Then** the top bar and the cells share one row. The title is hidden visually but kept as the page's heading, and pause stays a 44 px target.
**And** the cells are the resources the phase leads with (the strip's order), and the rest sit behind its `+N ▸`, which opens the resource sheet as today. Nothing in it is clipped.
**And** the condensed goal line (`[data-goal-line]`) is one line.

**Given** BUILD, WRKR, LOG and FRONT at 320×568 at 200 % text, in every phase that shows them
**When** the screen renders
**Then** the content area between the chrome bands is at least half the viewport height (Story 12.1's check; the audit measured 24 %).

Amended in the build:
- **Short names** are one table, `data/content/shortNames.ts`, keyed by the item's name; a test holds every buyable item's short form to 16 characters at `LV.99`. A primary tries its full target, then its short name, then whole words of it, and shows only its verb when not even the first word fits. No ellipsis, as the Epic 12 proposal (B.10) says. A shortened face is drawn and the full target is read.
- **On the narrow grid an enabled primary's cost line gives way**: the content needs its line to reach half of 320 × 568 at 200 % text (FIGHT's `60 SOLDIERS`). It is still the button's description, and a disabled primary keeps its line, which says why.
- **Below 28 columns each strip cell is its glyph over its value.** At 200 % text a cell is about 4 characters wide, so the label and the rate stacked the strip four rows deep (28 % of the screen). The label and the rate are still read, and a falling value turns `warn` with ▼. The resource sheet, one tap away, shows both.

### Story 12.8: The late-game screens fit too

As a player in Expansion, Space and Transcendence,
I want the goal, the build list and the endgame panels to fit a phone,
So that the late game reads as well as the first week.

**Acceptance Criteria:**

**Given** the goal meter (`GoalMeter.tsx`) in any phase
**When** it renders
**Then** it takes one line of progress plus one line, `2 OF 3 MET ▸`. A tap opens the conditions as a peek, each with its value and target.
**And** the conditions keep `ul[data-goal-conditions] > li[data-condition]` inside the peek, and dipped rows keep `[data-dipped]`. `goal-meter.spec.ts` and `continue.spec.ts` open the peek first.
**And** the goal-met state (`[data-goal-met]`, latched) keeps its accent and its live-region announcement.
**And** at 320×568 at 100 % and 200 % text, the top of the nest scene is on the first screen in every phase.

**Given** BUILD in Space and Transcendence
**When** it lists its items
**Then** they are grouped by what they are for, with the group names in `src/data/content/`.
**And** each group is a collapsible section. The open/closed state is kept in the settings store (`Settings`, a new `buildGroupsOpen` field with a default and a validator), not in game state or the save.
**And** the group holding the next suggested item opens by itself.
**And** the primary uses the item's short name (Story 12.7).

**Given** NEST in Transcendence
**When** it renders
**Then** the Transcendence panel sits under the goal meter, not at the bottom of the page, and entropy shows once.

**Given** NEST's primary once auto-dig is bought
**When** it renders
**Then** it reads `> DIG` with the hint `auto-dig on · tap to boost`, and `[data-auto-dig]` stays.
**And** this amends Story 9.5's primary wording. NEXT ROOM's `· AUTO-DIG ON` stays, and `NestPrimary.test.tsx` and `nest-tab.spec.ts` move to the new copy.

**Given** a segment row with a single segment (a lone `WAR`)
**When** it renders
**Then** it renders as a heading, not as a full-width inverse bar.

Amended in the build:
- **Transcendence has no next goal**, so its panel sits under the phase line and its entropy meter. To keep the nest scene on the first screen at 320 × 568 with 200 % text, the panel is one line, `TRANSCENDENCE ▸`, and its words and legacy stats open below it. On the narrow grid the phase line's box, the phase name and NEST's entropy meter are tighter (the entropy meter is one line, with a production cut on a second).
- **"Entropy shows once"** is NEST's meter: the strip's `ENTROPY n%` line steps aside while NEST is open.
- **BUILD's groups** are `ROOMS & FOOD`, `WAR`, `TERRITORY`, `THE STARS`, `RESEARCH` and `CONVERSION` (`data/content/buildGroups.ts`). A group is open until the player closes it, so nothing BUILD offers (CONVERT, the dampener, a running research) is hidden by default; a closed group opens by itself when a new suggestion lands in it, which is how "the group holding the next suggested item opens by itself" holds. Click Power and the offline research stay at the top, outside the groups. Before Space the list keeps its order.
- **The goal peek takes focus** (to its header, back to the button) and closes itself if no goal is left (CONTINUE into Transcendence while it is open).


### Story 12.9: One visual language

As a player,
I want every screen to look like the same terminal,
So that the late-game panels don't look like another app.

**Acceptance Criteria:**

**Given** LOG → LEGACY, the prestige tree, the Transcendence panel, the resource sheet rows and WRKR's `Stock:` lines
**When** they render
**Then** they use the shell's register:
- upper-case interface copy;
- sentence-case cost lines;
- the `Button` primitive (no rounded `Purchase` buttons);
- the `line` / `edge` tokens.

A test greps those components for a raw `<button>` that bypasses the primitive and for mixed-case labels. Amended in the build: a raw `<button>` that is a disclosure (`aria-expanded`: a resource row opening its peek, the Transcendence heading) is not an action and stays. The resource row moved to `ui/sheets/ResourceRow.tsx`, so the check reads it alone.
**And** the resource sheet shows no placeholder sparkline (`__`); a row with no history shows nothing.

**Given** `#automation-panel .auto-toggle` (Transcendence WRKR)
**When** it renders
**Then** it is a 44 × 44 px toggle button with `aria-pressed`, not a native checkbox.

**Given** PRESTIGE's hold (`HoldToConfirm`)
**When** it is held
**Then** its progress is a meter at least 12 px tall, readable as text (`HOLD · 60 %`), and announced at its start and end. Amended in the build: the meter has no words at rest (an empty bar). A resting `HOLD` beside `PRESTIGE` made the face read `PRESTIGE HOLD` against its name `Hold to PRESTIGE`, which fails WCAG 2.5.3 (label in name). "Done" is said only when the action is accepted; a disabled hold shows no meter.

**Given** Settings on a device with no fine pointer and no hover (`(hover: none) and (pointer: coarse)`)
**When** it renders
**Then** the keyboard shortcut rows are hidden, and the stored key bindings are kept.
**And** a selected option differs from an unselected one by inverse video, not by outline brightness alone.
**And** every option row is one line at 360 px at 100 % text. Amended in the build: the options take the Button primitive's type size (`aside`) and 0.5rem a side; at body size HOLD TIME's five options didn't fit beside their title.

**Given** the tile peek
**When** it shows a yield
**Then** it reads `+0.5/S WOOD · PER WORKER`, and its header names the tile the way `MapView` does.

### Story 12.10: The layout invariants guard CI

As the developer,
I want the audit's checks to run in CI,
So that no later change brings the mobile problems back.

**Acceptance Criteria:**

**Given** the checks of Story 12.1 (`tests/layout/checks.ts`)
**When** a new spec, `tests/e2e/layout-invariants.spec.ts`, runs
**Then** it seeds every phase, opens every tab, FRONT view and seedable sheet (the epic's list), and runs every check at 320×568 @200 %, 360×640 @100 % and 412×915 @100 %, checks only (no screenshots).
**And** it sets `test.use({ hasTouch: true, isMobile: true })` at file level. It is not added to the `mobile` project's `testMatch`, so it runs once. It has one test per phase × setup, so `--shard` splits it.
**And** every check passes on every capture, with no allow-list. Amended in the build: the tall-row check reads each visual line of a sheet's footer (`[data-sheet-actions]`) as one control row, not the footer as one row. A footer is a block of rows (the room choice's picks two to a row, a decision's stacked choices), and its own size keeps its guards in `sheets-fit.spec.ts` (a third of the screen, the room choice's 3 rows). The harness page holds a footer line that must fail and a stacked footer that must not. To pass, a locked mutation drops its `REQUIRES` line (its reason line says it), a decision on the narrow grid lists its choices' effects in its content with name-only buttons, the nest close-up's panes contain their out-of-flow labels, and a STARS destination never breaks at its hyphen.
**And** a failing check names the phase, view, setup, hook and text.

**Given** the playwright CI job
**When** the spec is added
**Then** it runs in the existing `playwright` matrix job. The job keys, `playwright-gate` and the required checks are unchanged.
**And** it adds at most 4 minutes to the slower shard (the PR reports the time before and after). Over that, it is split, not cut.
**And** each check keeps its unit test with a fixture that must fail, so a broken check can't pass silently.

**Given** DESIGN.md and EXPERIENCE.md
**When** this story lands
**Then** a read-through confirms every Epic 12 change is in the spec (UX-DR54–UX-DR59). The PR fixes any section still describing the old layout and lists the sections it fixed.

**Done when (Epic 12):**
- every Epic 12 story is closed;
- #489, #491 and #493 are closed;
- `layout-invariants.spec.ts` passes in CI;
- `pnpm ux:audit` reports zero findings in themes 1–8 at every width and text size.

Theme 9 #12, the dense late-game number lines, is deferred, as the audit notes.
