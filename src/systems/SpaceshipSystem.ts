import type { GameState } from '../state/GameState';
import { spaceBalance, type SpaceCost } from '../data/balance/space';

/**
 * The colony ship (`state.spaceship`) is the whole fleet (Story 7.2, decision
 * #89): its levels are the scout ship, the cruiser and the capital ship, with
 * their names and prices in `data/balance/space.ts`. The legacy fleet
 * (`state.spaceships`, which no UI drove) is gone; the v53 → v54 migration
 * refunded its missions in flight.
 */
export type Cost = SpaceCost;

const LEVELS = spaceBalance.ship.levels;

/** Highest colony ship level. */
export const MAX_SHIP_LEVEL = LEVELS.length;

/** The name of a ship level (1 = the scout ship); level 0 is the ship not yet built. */
export function shipName(level: number): string {
  const row = LEVELS[Math.min(Math.max(level, 1), MAX_SHIP_LEVEL) - 1];
  return row.name;
}

/** Cost of the colony ship's next step from `level` (0 = build it). */
export function getShipCost(level: number): Cost {
  return LEVELS[Math.min(Math.max(level, 0), MAX_SHIP_LEVEL - 1)].cost;
}

/** Whether `state` holds at least `cost`. */
export function canAffordShipCost(state: GameState, cost: Cost): boolean {
  const r = state.resources;
  return (Object.keys(cost) as (keyof Cost)[]).every((k) => r[k] >= cost[k]);
}

function payShipCost(state: GameState, cost: Cost): GameState['resources'] {
  const r = { ...state.resources };
  for (const k of Object.keys(cost) as (keyof Cost)[]) r[k] = r[k] - cost[k];
  return r;
}

function fuelFor(level: number): number {
  return spaceBalance.ship.fuel + (level - 1) * spaceBalance.ship.fuelPerLevel;
}

/** Build the colony ship (level 0 → 1). Same state when built or unaffordable. */
export function buildShip(state: GameState): GameState {
  if (state.spaceship.level > 0) return state;
  const cost = getShipCost(0);
  if (!canAffordShipCost(state, cost)) return state;
  return {
    ...state,
    resources: payShipCost(state, cost),
    spaceship: { level: 1, fuel: fuelFor(1), maxFuel: fuelFor(1) },
  };
}

/** Upgrade the colony ship one level. Same state when not built, maxed or unaffordable. */
export function upgradeShip(state: GameState): GameState {
  const ship = state.spaceship;
  if (ship.level <= 0 || ship.level >= MAX_SHIP_LEVEL) return state;
  const cost = getShipCost(ship.level);
  if (!canAffordShipCost(state, cost)) return state;
  const level = ship.level + 1;
  return {
    ...state,
    resources: payShipCost(state, cost),
    spaceship: { level, fuel: ship.fuel, maxFuel: fuelFor(level) },
  };
}
