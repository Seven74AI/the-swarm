# Sprint Change Proposal: Epic 11 (scouting lasts into Expansion's later weeks)

**Date:** 2026-11-29 · **Mode:** batch, unattended (run-all-stories, decision #103) · **Scope:** moderate (a new epic, no replan)

## 1. Issue summary

**#561, the map is scouted in Expansion's first days.** Expansion is the main game and fills weeks 2–6 (GDD *Difficulty Curve*, decisions #64–#66). `pnpm sim --seed 1` on main (9a08fdd) prints `Expeditions sent, and tiles seen, by day: day 7 6 (36 seen), day 8 6 (47 seen), day 9 9 (59 seen), day 10 3 (64 seen)`. All 64 tiles are seen by day 10, and Expansion ends on day 36 (days 36–38 on seeds 1–4). From then on the MAP's fog is gone and an expedition has nowhere new to go.

Story 6.13 already stretched the trips: they take `1 h + 3 h × distance` (`territoryBalance.expedition`). That is the timer lever, and it was not enough.

What reveals tiles today (source code):
- A successful expedition reveals its target and the 8 tiles around it (`expeditionOutcome`, `ExpeditionSystem.ts`). A partial return reveals the target only.
- A claim reveals its own ring (`claimAt`, `TerritorySystem.ts`).
- Two decision events reveal the hidden tiles nearest the map's centre (`reveal_tiles`, `DecisionSystem.ts`).
- The rival queen's nest is drawn at the map's far edge, 4 steps from home (`placeRivalNest`, `MapSystem.ts`). A raid needs it seen (`Raids.ts`). The victory needs it taken, plus 24 tiles and 5,000 workers (`EXPANSION_TO_SPACE`, `transitions.ts`).
- There are 3 slots. Expansion's every-slot-idle stretch is ≤ 1 check-in on seeds 1–4 only since #614.

**#436–#438, triaged against main (b9c1377).** Decision #103 asks this epic to take whatever these three design issues still lack.
- **#438 is met.** Its gates pass on seeds 1–4 (gate 1 at 1m 40s, gate 2 on day 7, gate 3 at 1m 45s). The capacity rebalance, crowding, starvation, the food limit, room jobs and the Mess Hall are all in the code, so it is closed with that evidence.
- **#436** lacks one thing: a tap on an intruder only opens its peek (`IntruderPeekSheet.tsx`). The player can't chase it out, and nothing rewards driving it off.
- **#437** lacks three things:
  - The nest has no `FULL IN <t>` runway. Only food has one (`Verdict.ts`).
  - Hunger has two verdict steps, not three: there is no "falling" step before `RUNS OUT IN`.
  - Only the soldier card shows the food a new eater will cost. The role `[+]` and the maturing larvae show nothing.
- **#436's** one-digger room time is met by Story 9.2's press-and-points dig: a player who never taps still gets rooms, just more slowly.

These leftovers are UI and flavour, not pacing. They become Stories 11.4 and 11.5, and #436 and #437 are closed with links to them.

The owner gave this session the epic (decision #103), with the same binding rule as #67 and #94: the GDD *Difficulty Curve*'s phase timings.

## 2. Impact analysis (change-navigation checklist)

| Checklist item | Status | Finding |
|---|---|---|
| Trigger understood | [x] | #561, filed by Story 6.5. Story 6.13 stretched the timers and left it open. Plus the #436 and #437 leftovers above. |
| Current epic affected | [N/A] | Every Epic 6, 7 and 10 story is closed. |
| Future epics affected | [N/A] | Epic 11 is the last planned epic. |
| GDD conflict | [x] | None. *Difficulty Curve* puts Expansion in weeks 2–6. Survey depth adds a rule to *Primary Mechanics* (expeditions); Story 11.2 updates that section in its PR. |
| Architecture conflict | [x] | None. A survey count is one more optional integer on `Tile`, like `posted` (Story 6.3). It gets a numbered save migration. No new primitive, so no ADR: it is a per-tile counter, not a new clock or system. |
| UX conflict | [x] | None. The tile peek gains one line (`SURVEYED 1 OF 3`), and the expedition result sheet says how far the survey got. Both stay one-handed at 360×640 (UX-DR45). The sheet's new verdict steps and price tags follow #437's owner-approved brainstorm (UX-DR8). |
| Sim model | [!] | The simulated player sends a party to the nearest hidden tile (`tilesToExplore`). With survey depth it should finish a survey it has started rather than spread points thinly. That is player behaviour, not balance. It ships with Story 11.2, so that story is measured with a player that can survey. |
| Path forward | [x] | Direct adjustment: a new epic of six stories (§3). No rollback. |

## 3. Recommended approach: the roundtable

The session ran `bmad-party-mode` in session mode with the Game Designer, the Game Architect and the Game Developer, and gave them the facts in §1. The exchange is recorded here as it ran, lightly trimmed. The session follows their joint recommendation (decision #103) without asking the owner.

> 🎲 **Samus Shepard:** Day ten. The whole map, *day ten*. Expansion is supposed to be a five-week campaign and we hand the player the full atlas in week two. Fog is a promise: there's something out there. Right now we break that promise before the first weekend.
>
> 🕹️ **Link Freeman:** And the owner already said it: don't just turn the timers up. Story 6.13 went from minutes to hours. Look what it bought: three days.
>
> 🏛️ **Cloud Dragonborn:** Because the trip time is not the real number. The real number is tiles revealed per success. A success uncovers up to nine tiles. With a 64-tile map, seven good trips and a few claims are the whole thing. You can't stretch that ratio with a stopwatch.
>
> 🎲 **Samus Shepard:** So, lever one: a success reveals the target, *not* its ring. You learn what's at the place you went to. That's honest.
>
> 🕹️ **Link Freeman:** Ran it in my head. Three slots, trips of four to thirteen hours, a hidden tile's risk of 0.5 minus warriors, so call it five good returns a day. Claims keep revealing rings. Target-only gets you to about day fourteen. Better, not there.
>
> 🎲 **Samus Shepard:** Then lever two, and this is the one I actually want: **the far ground is harder to scout.** The near tiles give themselves up in one trip. The outer ring takes two. The map's edge takes three. Each good return adds one *survey point* to the tile it went to, and the tile lifts out of the fog when its points reach its depth. The peek says `SURVEYED 1 OF 3`. Now a trip is never wasted. It's progress you can see.
>
> 🏛️ **Cloud Dragonborn:** I like that it is integers and lives on the tile. `surveyed?: number`, next to `posted`. A pure function of the tile's ring decides the depth. No clock, no system, one migration. Does a partial return count?
>
> 🎲 **Samus Shepard:** Yes. They *got there*. They ran home bleeding with half the loot, but they saw it. One point. A party that's lost brings nothing.
>
> 🕹️ **Link Freeman:** Count the edge, though. Home is at 3,3 on an 8×8 map. Ring 4 is the whole row and column at 7: fifteen tiles at depth three is forty-five good returns. Ring 3 is twenty-four tiles, and claims eat into those. That's a couple of weeks of five-a-day. It lands the last reveal in week four or five. That's the window.
>
> 🏛️ **Cloud Dragonborn:** Now the dangerous part. The rival nest sits at the far edge, by construction. If the edge is depth three and the nest is the last tile the sim gets to, you have chained the victory to the slowest survey on the map. Expansion must end in days 29–49. I do not want the epic's gate to hold the victory hostage.
>
> 🎲 **Samus Shepard:** But that's *drama*! The rival queen hiding at the edge of the known world, and you have to push the fog back to find her—
>
> 🏛️ **Cloud Dragonborn:** —and on an unlucky seed, find her on day fifty. The drama is the raid, not the search.
>
> 🕹️ **Link Freeman:** Split it. The nest's tile has a scent: the rival's foragers wear a trail. It takes one survey point less than its ring. It's still out on the edge, it still takes more than one trip, and it's not the last thing on the map. And the report prints the day the nest was seen, so the tuning story can see it.
>
> 🎲 **Samus Shepard:** ...Fine. A scent trail is good flavour anyway. The nest gets found in week three or four, *then* you fight for it, and the last corners of the map fall after that. I'll take it.
>
> 🏛️ **Cloud Dragonborn:** What about the other options? A frontier: only tiles within two steps of claimed land can be scouted.
>
> 🕹️ **Link Freeman:** That ties scouting to claims, and claims are rationed by cost growth. Between claims the frontier runs dry and all three slots sit idle. The every-slot-idle gate is ≤ 1. A frontier fails it by design.
>
> 🎲 **Samus Shepard:** And a bigger map breaks the 24-of-64 victory and the 360×640 grid. Not touching that.
>
> 🏛️ **Cloud Dragonborn:** Agreed on both. Survey depth also keeps the slots *wanted*: the fog lasts weeks, so a free slot always has somewhere to go. That is what "keep every slot busy" asks.
>
> 🕹️ **Link Freeman:** Gate. "Later weeks of Expansion" is weeks 4–6. Lower bound day 22, the start of week four. Upper bound: no later than the day Expansion ends, and never past day 42, the end of week six. If the map is finished in Space, scouting wasn't part of the main game.
>
> 🎲 **Samus Shepard:** And the decision events that reveal tiles stay. Keep them. It's a lucky break, not the system.
>
> 🏛️ **Cloud Dragonborn:** One more thing for the sim: the simulated player sends to the nearest hidden tile. With depth, it should finish a survey it has started (most points first, among the nearest), or it spreads one point over twenty tiles and reveals nothing for a week. That is behaviour, like #614, not balance.
>
> 🕹️ **Link Freeman:** Order: measure, survey depth, show it on MAP, then sim and tuning together. Four save points. The depths are the tuning story's lever. The timers stay put.

**Joint recommendation (all three agree; Samus Shepard records "the rival nest as the last tile" as a rejected option):**

1. **Measure first (11.1).** `pnpm sim` prints the day the last hidden tile is revealed and the day the rival nest is seen. A new gate, `pacingTargets.lastReveal`, needs the last reveal no earlier than day 22 and no later than both the day Expansion ends and day 42. It is expected to FAIL on main (day 10) until Story 11.6.
2. **Survey depth (11.2).** A successful or partial expedition adds one survey point to its target only. It no longer reveals the ring. A hidden tile is revealed when its points reach its depth, which grows with its distance from home (`territoryBalance.survey`). The rival nest's tile takes one point less than its ring (at least 1). Claims still reveal their ring, and the decision events that reveal tiles stay. The count is a whole number on `Tile` (`surveyed`), with a numbered save migration.
3. **Show it (11.3).** The hidden tile's peek on MAP shows `SURVEYED n OF m`, and the expedition result says how far the survey got, one-handed at 360×640.
4. **The leftovers (11.4, 11.5).** These were decided by the session from #437's and #436's owner brainstorms, not by the roundtable, which covered #561.
   - 11.4: the sheet reads food in three steps (`FOOD FALLING · LASTS`, `FOOD RUNS OUT IN`, `STARVING`) and adds a `NEST FULL IN` runway. Food price tags go on the role `[+]` and on the maturing larvae.
   - 11.5: an intruder can be chased out by hand, with guards helping. Driving it off gives a small seeded reward. The simulated player does not chase.
5. **Tuning (11.6), built last so its verdicts include every story.** (The simulated player's survey preference, which the roundtable put here, moved into 11.2 after the readiness check, so 11.2 never lands with a player that can't survey.) The depths are tuned until the last-reveal gate passes on seeds 1–4, along with every gate that passes on main. No window is widened (decision #67), and trip timers are not the lever.

**Why this over the alternatives:**
- Survey depth attacks the measured cause, tiles revealed per success, not trip time. It is the brief's "later tiles are harder to scout".
- It keeps a destination for every free slot through weeks 2–5, so the every-slot-idle gate holds by construction.
- It makes every return visible progress (Pillar 3: decisions, not chores).
- **Rejected:**
  - A claim frontier: it idles the slots between claims.
  - A bigger map: it breaks the 24-of-64 victory and the 360×640 grid.
  - Longer timers: already tried in Story 6.13.
  - Target-only on its own: day ~14.
  - The rival nest as the deepest tile: it would chain the victory to the slowest survey.

**Effort:** six story PRs. **Risks:**
- A deeper map costs more scouts, and scouts cost food and workers, so Expansion could slow. The tuning story re-checks Expansion's days 29–49 and the food-critical bound.
- The rival nest found later could push the victory. It gets a shallower depth (the scent), and the report prints its day.
- Fewer tiles seen early could thin the claims a player can make in week 2. Claims still reveal rings, and the near rings stay at depth 1.

## 4. Detailed change proposals

**Stories (`epics.md`):**
- The Epic List gains *Epic 11: Scouting lasts into Expansion's later weeks*, and its order line ends `→ Epic 11`.
- The new section `## Epic 11` holds Stories 11.1–11.6 and *Done when (Epic 11)*.
- The coverage map's FR65 line adds `Epic 11 - the last-reveal gate (Stories 11.1, 11.6)`.

**GDD:**
- `epics.md` gains *E11* (post-MVP).
- `decision-log.md` gains #103 (owner) and #104–#106 (this plan).
- `gdd.md` *Difficulty Curve* notes decision #103.
- *Primary Mechanics* is left to Story 11.2, which builds the rule.

**Architecture:** none (no new primitive; see §2).

**UX:** the peek line and the result-sheet line in Story 11.3. The verdict steps, the nest runway and the price tags in Story 11.4.

**Project docs:** CLAUDE.md's *Planning with BMAD* exception and `docs/agents/run-all-stories.md` name decision #103.

## 5. Implementation handoff

Moderate. After this PR merges, the run-all-stories session files Stories 11.1–11.6 as `ready-for-agent` issues, in build order. It builds them through the issue → PR → CI flow. #561 is folded into Story 11.6 and closes with it. #436 and #437 are closed with links to Stories 11.5 and 11.4.

**Success:** every Epic 11 issue is closed, and the Story 11.6 run on seeds 1–4 has:
- the last tile revealed in days 22–42, and no later than Expansion's end;
- every gate that passes on main still passing, including:
  - gates 1–3;
  - Expansion's days 29–49;
  - Expansion food-critical ≥ 1 and ≤ 80 %;
  - the every-slot-idle stretch ≤ 1;
  - post-week medians of 90–120 s with p90 ≤ 3 min;
  - the second run ≤ 50 %.

## 6. Readiness check (2026-11-29)

I ran `gds-check-implementation-readiness` on Epic 11 against the code. The first pass said **NEEDS WORK** and gave nine findings, all fixed in `epics.md` before this PR:
- **11.5:**
  - the intruder has no id, so the reward stream is keyed on `intrusions.arrived`;
  - `guardFactor` shrinks with guards, so the cut is `chaseCutMs / guardFactor`, with a "more guards never cut less" invariant;
  - the chase cooldown is in state, with its own migration step;
  - it gets a new `FEEL_TRIGGERS` row.
- **11.4:**
  - `verdictBalance.runsOutWithinMs` is new, in `src/data/balance/verdict.ts`;
  - `FOOD LASTS` is renamed;
  - `nestSoon` is placed in `VERDICT_ORDER`.
- **11.2:**
  - the simulated player's survey preference moves here from 11.6, removing a forward dependency, and 11.2 must keep every binding gate except the last-reveal one;
  - `revealed` holds at most the target;
  - `around()` is deleted.
- **11.1:**
  - the reveal day is the first check-in with no hidden tile, in the first run only;
  - an Expansion that never ends fails the gate;
  - the same day counts as within;
  - a `rivalSeen` probe field is added;
  - tests import the bounds but assert no balance outcome.
- **11.3:** one copy entry, `SURVEYED n OF m`, for the peek and the result.

Verdict after the fixes: **READY**.

**Alignment.**
- Every story names the FRs and issues it covers.
- The UI stories name the 360×640 viewport and a Playwright spec: 11.3, 11.4 and 11.5.
- Every balance story names the `pnpm sim` gates it keeps and asks for before and after verdicts on seeds 1–4: 11.2, 11.5 and 11.6. 11.4 changes no sim value but still prints gates 1–3.
- Each critical moment has a lower and an upper bound:
  - Expansion food-critical: at least 1 and at most 80 %.
  - The idle-slot stretch: ≤ 1.
  - The last reveal: days 22–42 and within Expansion.

**Checked against the code.**
- `expeditionOutcome` reveals `around(target)` on a success. That is the ring 11.2 removes, and `Tile` already carries one optional integer (`posted`), so `surveyed` follows the same shape.
- `placeRivalNest` puts the nest at the farthest tile from home, which is why 11.2 gives it a trail.
- `CheckInRecord.tilesSeen` and `hiddenAtStart` are already recorded per check-in, so 11.1 reads the last-reveal day from data the probes have. Only `rivalSeen` is new.
- `SaveManager.SAVE_VERSION` is 58, so 11.2's step is 59.
- `getVerdict` walks `VERDICT_ORDER`, so 11.4's two kinds are new entries in it.
- `guardFactor` and the keyed streams already exist for 11.5.

**Dependencies.**
- 11.3 needs 11.2's field.
- 11.6 needs all the others, and is last so its verdicts include them. No story depends on a later one.
- 11.4 and 11.5 are independent of the survey work.

