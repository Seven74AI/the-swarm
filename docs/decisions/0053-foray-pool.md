# 0053: Forays draw on one pool of charges, refilled by a clock in state

Status: accepted (Story 10.2, 2026-11-29; decisions #95–#97)

## Context

After week 1 a check-in had nothing left to do once the expedition slots were full, so the sim measured them at 10–55 s against 90–120 s (#570). The fix needs something that is there when the player opens the app, lasts about 1.5–2 minutes of play, and then stops. It must give the same result for any step length (Story 2.5), work through the one resume path, and stay inside the integer rule.

## Decision

- `state.forays` is a pool: whole `charges`, `refillMs` toward the next one, and at most one foray `out` (`{ id, target, party, remainingMs, durationMs }`). `nextIds.foray` numbers them.
- From Expansion on, every step adds its elapsed ms of simulated time to the clock (catch-up applies the offline efficiency and cap, as it does to every clock) and turns each `forayBalance.refillMs` into a charge, up to `maxCharges`. A full pool holds its clock at zero. So one long step and many short ones give the same charges, and a long night can't pile up a backlog beyond the cap.
- A foray takes its party off a claimed tile's outpost (`posted`) for `tripMs`, a few seconds. It comes back to the same outpost with the tile's resource, or short (members lost, part of the loot) on a roll from `keyedStream(seed, prestige count, STREAM_KEYS.foray, hash(id))`, so the outcome doesn't depend on step length.
- `systems/Forays.ts` runs inside `processTick` after expeditions and emits `foray_launch` (from the action) and `foray_return`.
- One pool serves every phase from Expansion on. Story 10.4's near-space forays spend the same charges, and one foray is out at a time across the surface and space (decision #96).
- The sim (`SimRunner`) waits for a foray it sent this check-in when it is due back within `simBalance.waitForReturnMs`. Nothing else is waited for (decision #97).

## Consequences

- A check-in after a gap of `maxCharges × refillMs` or more lasts about `maxCharges × tripMs` of trips. The cap bounds it from above, and a full pool sets its length.
- While a party is out it still counts as posted (`postedWorkers`), so no role or other outpost can take it. On its return the survivors are posted back only up to the outpost's cap and the workers the colony still has; any others come home free. So `posted` never exceeds the workers.
- A save from before (v57) migrates to a full pool with none out (v58).
