# Sprint Change Proposal: Epic 10 (every check-in lands, and the second run is faster)

**Date:** 2026-11-29 · **Mode:** batch, unattended (run-all-stories, decision #94) · **Scope:** moderate (a new epic, no replan)

## 1. Issue summary

Every Epic 6 and Epic 7 story is built. Two pacing misses are left open, and no value change could fix them:

- **#570, check-ins after week 1.** `pnpm sim` (default schedule and length, seed 1, main at 50c6c49) gives a gate 3 median of 30 s against 90–120 s. Expansion's own median is 10 s and Space's is 55 s. Every check-in offers a decision, but once the slots are full nothing is left that lands. The sim also finds a stretch of 2 check-ins with every expedition slot idle while a tile is hidden (target ≤ 1). Seeds 1–4 give 25–55 s overall.
- **#596, the second run (FR52).** A second run gets back to Transcendence in 63 % of the first run's time on seed 1 (54–69 % on seeds 1–4 after Story 7.12) against ≤ 50 %. A phase-by-phase probe on seed 1 shows where the time goes:

| | Onboarding (Phases 1–3) | Expansion | Space | Total |
|---|---|---|---|---|
| First run | 6.0 d | 37.1 d | 22.4 d | 65.5 d |
| Second run | 4.0 d | 20.7 d | 16.3 d | 41.0 d |

The second run has to lose at least 8.3 more days. It starts with 221 LP, buys the whole Legacy tree (79 LP) and still has **142 LP it can spend on nothing**. Story 7.10 found the limits that hold Expansion back: the claim cost grows ×1.28 a tile, food is capped by the food limit, and the simulated player keeps a reserve of twice the claim's cost before it claims. Space barely speeds up (22.4 → 16.3 d) because nothing on the tree touches it.

The owner gave this session the epic (decision #94), with the same binding rule as #67: the GDD *Difficulty Curve*'s phase timings.

## 2. Impact analysis (change-navigation checklist)

| Checklist item | Status | Finding |
|---|---|---|
| Trigger understood | [x] | #570 and #596, both filed by the tuning stories (6.13, 7.10, 7.12) that could not close them with values. |
| Current epic affected | [x] | None open. Epics 6 and 7 are closed. Their *Done when* lines that these misses fail (gate 3, FR52) move to Epic 10's *Done when*. |
| Future epics affected | [N/A] | Epic 10 is the last planned epic. |
| GDD conflict | [x] | None. *Difficulty Curve* already asks for 90–120 s check-ins in Phases 4–6 (#64–#66). Forays add a verb to *Primary Mechanics*, and the Legacy nodes add to *Meta-Progression*. These are additions, not changes. The GDD `epics.md` gains E10. |
| Architecture conflict | [!] | Forays are a new primitive: a pool of charges that refills with elapsed time, plus one short trip out at a time. Story 10.2 records it as an ADR before it is built (CLAUDE.md, *Domain docs*). Everything else follows existing patterns: the map's verbs go in `TILE_ACTIONS` (Story 6.4), STARS uses the same peek (Story 7.3), the tree is `data/prestigeTree.ts`, and new save fields get numbered migrations. |
| UX conflict | [x] | None. FORAY is one more peek action on a claimed tile (MAP) and on a planet's peek (STARS), so the 360×640 one-handed rule holds (UX-DR45). |
| Sim model | [!] | A measured check-in ends at the first 5 s look that lands nothing (`SimRunner.checkIn`, `untilIdle`). A trip of a few seconds that the player watches come back is invisible to that rule. Story 10.2 adds a narrow wait: a look that lands nothing doesn't end the check-in while a trip the player sent comes back within `simBalance.waitForReturnMs`. Expedition and exploration trips take hours, so today's verdicts don't move. |
| Path forward | [x] | Direct adjustment: a new epic of six stories (§3). No rollback and no MVP change. |

## 3. Recommended approach: the roundtable

The session ran `bmad-party-mode` in session mode with the Game Designer, the Game Architect and the Game Developer, and gave them the facts in §1. The exchange is recorded here as it ran, lightly trimmed. The session follows their joint recommendation (decision #94) without asking the owner.

> 🎲 **Samus Shepard:** Okay, the 10 s Expansion check-in. That's not a balance bug, it's a *nothing-to-do* bug! The player opens the app, the slots are full, the claim is three days away, so they close it. More timer won't help. We need something that's *there* when they open it, that they can play for a minute and a half, and then it's *done*. A good reason to close the app, not a dead end.
>
> 🕹️ **Link Freeman:** And it has to land every five seconds, or the sim calls the check-in over. That's the boss fight. The runner ends a check-in at the first look that lands nothing. Fill one look with ten moves and you get one 5 s look, not 90 s.
>
> 🏛️ **Cloud Dragonborn:** Then let us be honest about what we are measuring. A real player does not leave while something they sent is about to come back. If a trip is ten seconds long, they watch it come home. The rule should know that: a look that lands nothing does not end the check-in while something you sent this check-in is due back soon. Hours-long trips stay outside it, so no verdict built on them moves.
>
> 🕹️ **Link Freeman:** Narrow it, though. "Due back within 30 s, sent this check-in." Otherwise an exploration landing in 29 minutes keeps the player staring at the screen.
>
> 🎲 **Samus Shepard:** So what do they *send*? Three things were on the table. One: recurring decision events. Two: outpost harvests you collect by hand. Three: forays.
>
> 🏛️ **Cloud Dragonborn:** Decision events never fire in the harness. They ride the live clock, and resume runs the offline rules. Bringing them into resume is a large wall to move, and three of them answered in one look are still one look.
>
> 🎲 **Samus Shepard:** And hand-collected harvests are a chore, not a choice. Tap, tap, tap. Pillar 3 says allocation beats clicking. A COLLECT button breaks that pillar. I'll fight that one.
>
> 🕹️ **Link Freeman:** Forays, then. Spec it.
>
> 🎲 **Samus Shepard:** The colony builds up *foray charges* while you're away. One every so often, capped at about six, so a long night doesn't pile up a backlog. In a check-in you send a small party from a claimed tile on a short trip, about fifteen seconds. Each foray is a decision: *where* sets what comes back (a meadow brings food, a forest wood, a mountain stone, a hidden tile's edge brings a glimpse), and *how many* trades loot for risk, since the party is off its outpost for the trip and can come back short. Six charges at about fifteen seconds is about a minute and a half. Then the charges are spent and the check-in is *done*. Let's GOOO, that's the shape #570 asked for!
>
> 🏛️ **Cloud Dragonborn:** One pool, one trip out at a time, the charges and their refill clock in state, integers only, advanced by resume like every other clock. That is a new primitive, so it gets an ADR before it is built. In Space, the same pool sends the party to near space for void crystals, antimatter and dark matter. Do not build a second clock that does the same work.
>
> 🕹️ **Link Freeman:** Space at 55 s already gets halfway there from its slots. If forays reach orbit in Space, both phases are covered by one system. Transcendence's check-ins count toward gate 3 too, and they get the pool for free.
>
> 🎲 **Samus Shepard:** Wait, the loot. If forays bring food, they speed up claims. Expansion is pinned to days 29–49, so a strong foray drags the victory into week 4.
>
> 🏛️ **Cloud Dragonborn:** That is what the tuning story is for. Size the loot, then let the sim judge it. The loot is a lever, not a constant.
>
> 🕹️ **Link Freeman:** And the "then stops" part needs a number, or a wall could pass as a long check-in. The report gets each phase's longest typical check-in, its p90, with an upper bound. I'd say three minutes. A median of 100 s with a p90 of five minutes is a slog, not a session.
>
> 🎲 **Samus Shepard:** Fine, but the second run. This is the part I care about! 142 LP and nothing to buy. That's a player who prestiged and got told "thanks, nothing to buy". Prestige has to *feel* like power.
>
> 🏛️ **Cloud Dragonborn:** The probe shows where the days go. The second run's Expansion is 20.7 days and Space is 16.3. Production is already ×34, so more production changes nothing. The walls are the claim cost's growth, the food limit and Space, which the tree does not touch at all.
>
> 🎲 **Samus Shepard:** So three nodes, one per wall. **Deep Stores** raises the food limit. **Old Borders** makes the claim cost grow more slowly in a run after a prestige. **Star Charts** gives explorations and forays to near space more loot. Each one acts on a single limit and none is a skip.
>
> 🕹️ **Link Freeman:** Why not just start the second run with the land already claimed? That's a guaranteed win on the split.
>
> 🎲 **Samus Shepard:** Because it deletes the main game! Expansion is the game. A head start that hands over the map kills the run's first week of decisions. Make the claims cheaper and keep the claiming.
>
> 🏛️ **Cloud Dragonborn:** I side with the designer. Phase Skip already exists as the one skip, and a second skip is a second exception to reason about. Cheaper growth keeps the same code path for both runs, and only the factor changes.
>
> 🕹️ **Link Freeman:** Then the reserve. The sim waits for twice the claim's cost. If twice the cost is more than the store can hold, it waits for the limit to grow, and no Legacy node fixes that. That's a bug in the simulated player, not balance. A real player claims when they can afford it, not when they can afford it twice over and the store can't even hold that.
>
> 🎲 **Samus Shepard:** Agreed. Cap the reserve at what the store can hold. But that moves the *first* run too, so its verdicts go in the same PR.
>
> 🏛️ **Cloud Dragonborn:** And price the nodes so that one first run's LP buys them on every seed. Otherwise the target depends on luck. One-off nodes, like the rest of the tree, not levelled ones. The tree's shape is load-bearing for the Legacy panel.
>
> 🎲 **Samus Shepard:** I wanted levels to soak up the spare LP. Fine, one-offs now, and the leftover LP is a finding for later. Not a hill today.
>
> 🕹️ **Link Freeman:** Order of the splits: measure, forays core, forays on MAP, forays to orbit, Legacy nodes, tune. Six save points.

**Joint recommendation (all three agree; Samus Shepard records the levelled-node idea as a later option):**

1. **Measure first (10.1).** The report prints each post-week phase's check-in p90 against an upper bound (the "then stops" bound), and the second run's days in each phase.
2. **Forays (10.2–10.4).** A pool of charges refills while the player is away, capped. Each foray is a short trip from claimed land (in Space and later, also to near space). It is a decision: where sets the loot, and how many sets loot against risk. One foray is out at a time. A full pool lasts about 1.5–2 minutes of play, then it is spent and the check-in ends. The sim waits only for a trip it sent that is due back within 30 s.
3. **Legacy nodes, one per limit (10.5).** Deep Stores (the food limit), Old Borders (slower claim-cost growth) and Star Charts (Space loot). They are one-off nodes, priced so that one first run's LP buys them on seeds 1–4. The simulated player's reserve is capped at what the store can hold.
4. **Tune last (10.6).** Every gate is judged together. No window is widened (decision #67).

**Why this over the alternatives:** it is the only option that both lasts about 90 s and then stops. A pool cap bounds the check-in from above, and a full pool bounds it from below. Every move is a decision, which serves Pillar 3, and no move is a chore. One system covers Expansion, Space and Transcendence (the Architect's one-clock rule). For #596, the nodes act on the measured limits rather than on production, which is already ×34. A head start was rejected because it would delete Expansion's decisions (Pillar 2).

**Effort:** six story PRs. **Risks:**
- Foray loot can pull Expansion out of days 29–49. The tuning story owns the loot.
- The reserve fix moves the first run. Stories 10.5 and 10.6 re-check gates 1 and 2 and Expansion's days.
- The sim wait rule can mask a real idle check-in. It is narrowed to trips the player sent this check-in, and the p90 bound catches a slog.

## 4. Detailed change proposals

**Stories (`epics.md`):**
- The Epic List gains *Epic 10: Every check-in lands, and the second run is faster*, and its order line ends `→ Epic 10`.
- The new section `## Epic 10` holds Stories 10.1–10.6 and *Done when (Epic 10)*.
- The coverage map adds `FR52: … Epic 10 (Story 10.5)` and `FR65: … Epic 10 (gate 3, Story 10.6)`.

**GDD:**
- `epics.md` gains *E10* (post-MVP).
- `decision-log.md` gains #94 (owner) and #95–#99 (this plan).
- `gdd.md` *Difficulty Curve* notes decision #94.
- *Primary Mechanics* and *Meta-Progression* are left to the stories that build them (10.2 and 10.5 update those sections in their PRs), so the GDD never describes a mechanic that isn't in the code yet.

**Architecture:** an ADR for the foray pool, written by Story 10.2.

**UX:** none beyond the stories. FORAY is a peek action (`TILE_ACTIONS`, and STARS's peek).

**Project docs:**
- CLAUDE.md's *Planning with BMAD* exception and `docs/agents/run-all-stories.md` name decision #94.

## 5. Implementation handoff

Moderate. After this PR merges, the run-all-stories session files Stories 10.1–10.6 as `ready-for-agent` issues, in build order. It builds them through the issue → PR → CI flow. #570 and #596 are folded into Story 10.6 and close with it.

**Success:** every Epic 10 issue is closed, and the Story 10.6 run on seeds 1–4 has:
- a gate 3 median of 90–120 s;
- Expansion and Space each with a median of 90–120 s and a p90 within the bound;
- a second run at ≤ 50 %;
- every first-week gate and phase window still passing.

## 6. Readiness check (2026-11-29)

`gds-check-implementation-readiness` on Epic 10, run against the code: **READY**.

**Alignment.**
- Every story names the FRs and issues it covers.
- The one-handed stories (10.3, 10.4) name the 360×640 viewport.
- Every balance story (10.2, 10.4, 10.5, 10.6) names the `pnpm sim` gates it keeps and asks for before and after verdicts.
- Each critical moment has a lower and an upper bound: Expansion food-critical, the idle-slot stretch, entropy, the check-in p90, and the foray pool full on arrival.

**Checked against the code.**
- `SimRunner.checkIn` ends a measured check-in on the first look that lands nothing. This is why 10.2 needs its narrow wait.
- `tileToClaim` keeps a reserve of `2 × getClaimCost` with no regard to `getFoodLimit`. This is the reserve bug 10.5 fixes.
- `getClaimCost` is `floor(base × growth^(owned − 1))`, so Old Borders changes `growth` only.
- `getFoodLimit` is a pure sum, so Deep Stores is one more term.
- `PRESTIGE_UPGRADES` is a flat list with prerequisites, and `legacyToBuy` buys in `LEGACY_ORDER`, so 10.5 adds three entries and orders them.
- The second run's probe (§1) is reproducible from `runSecondRun`.

**Dependencies.**
- 10.3 and 10.4 need 10.2's system.
- 10.6 needs all the others.
- 10.5 is independent of the forays, but it is built after them so that its verdicts include their loot.
