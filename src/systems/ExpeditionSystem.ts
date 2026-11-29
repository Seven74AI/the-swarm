import { TileType, type Expedition, type GameState, type Tile } from '../state/GameState';
import { territoryBalance } from '../data/balance/territory';
import { TERRAIN_NAMES } from '../data/content/territory';
import { MAP_COPY } from '../data/content/territory';
import type { RefusalReason } from '../actions/result';
import { clamp } from '../utils/math';
import { MS_PER_SEC } from '../data/constants';
import { MapSystem } from './MapSystem';
import { getEffects } from './BuildingSystem';
import { STREAM_KEYS, chance, hashString, keyedStream, type RngStream } from '../utils/rng';

/**
 * Expeditions (Story 6.5, FR48, FR37): a party of scouts and warriors goes to
 * a tile of the map and comes back later with what it found. Pure; no DOM.
 * Every number is in `territoryBalance.expedition`.
 */

const E = territoryBalance.expedition;
const GRID = MapSystem.GRID_SIZE;

/** Keys an expedition's outcome stream apart from the other keyed streams. */
const EXPEDITION_KEY = STREAM_KEYS.expedition;

/**
 * The rolls of one expedition (Story 3.1): fixed by the game's seed, the run
 * (prestige count) and the expedition's id, so an expedition comes home the
 * same whatever the step length or the order it resolves in.
 */
export function expeditionRolls(state: GameState, expedition: Expedition): RngStream {
  return keyedStream(state.seed, state.prestige.count, EXPEDITION_KEY, hashString(expedition.id));
}

/** At most this many expeditions are out at once (UX-DR45's `3 of 3 out`). */
export const MAX_ACTIVE_EXPEDITIONS = E.slots;

/** A tile's name as the log and the result sheet say it: `FOREST 5,4`, or `UNKNOWN 1,2` while hidden. */
export function tileLabel(t: Tile): string {
  return `${t.discovered ? TERRAIN_NAMES[t.type] : MAP_COPY.hiddenName} ${t.x + 1},${t.y + 1}`;
}

/** The fewest steps (8-directional) from the nearest claimed tile, at least 1; from home while nothing is claimed. */
export function distanceToLand(s: GameState, index: number): number {
  const t = s.mapTiles[index];
  const claimed = s.mapTiles.filter((c) => c.claimed);
  const from = claimed.length > 0 ? claimed : [{ x: territoryBalance.home.x, y: territoryBalance.home.y }];
  const d = Math.min(...from.map((c) => Math.max(Math.abs(c.x - t.x), Math.abs(c.y - t.y))));
  return Math.max(1, d);
}

/** How long an expedition to the tile takes, real time. */
export function expeditionDurationMs(s: GameState, index: number): number {
  // The Trail Network (Story 6.7) cuts every trip's time by a share.
  const cut = getEffects('trail_network', s.buildings.trail_network?.level ?? 0).expeditionTimeCut ?? 0;
  // Story 11.6: deep hidden ground takes longer, by its ring's depth (never the rival trail's).
  const t = s.mapTiles[index];
  const deep = t && !t.discovered ? territoryBalance.survey.perDepthMs * (shownDepth(s, index) - 1) : 0;
  return Math.floor((E.baseMs + E.perTileMs * distanceToLand(s, index) + deep) * (1 - cut));
}

/** The chance the party is lost: the terrain's (hidden: its own), cut by warriors and Walls, within the floor and the ceiling. */
export function expeditionRisk(s: GameState, index: number, warriors: number): number {
  const t = s.mapTiles[index];
  const base = t.discovered ? E.risk[t.type] : E.risk.hidden;
  // The Watchtower (Story 6.7) cuts it by a share, like the Walls.
  const watch = getEffects('watchtower', s.buildings.watchtower?.level ?? 0).expeditionRiskCut ?? 0;
  const risk = base * (1 - E.warriorCut * warriors) * (1 - E.wallsCut * s.buildings.walls.level) * (1 - watch);
  return clamp(risk, E.riskFloor, E.riskCeiling);
}

export type ExpeditionRefusal = Extract<RefusalReason, 'locked' | 'already_owned' | 'slots_full' | 'no_soldiers' | 'unavailable'>;

/** Why this party can't go to the tile now, or null. Only an unclaimed tile is a destination. */
export function expeditionRefusal(s: GameState, index: number, scouts: number, warriors: number): ExpeditionRefusal | null {
  if (!Number.isInteger(index) || index < 0 || index >= s.mapTiles.length) return 'locked';
  if (s.mapTiles[index].claimed) return 'already_owned';
  if (!Number.isInteger(scouts) || !Number.isInteger(warriors)) return 'unavailable';
  if (s.expeditions.length >= MAX_ACTIVE_EXPEDITIONS) return 'slots_full';
  if (scouts < 0 || warriors < 0 || scouts + warriors === 0) return 'no_soldiers';
  if (s.soldiers.scouts < scouts || s.soldiers.warriors < warriors) return 'no_soldiers';
  return null;
}

/** Send the party to the tile: the soldiers leave, the expedition starts its clock. One spread write; unchanged when refused. */
export function launchExpedition(state: GameState, scouts: number, warriors: number, target: number): GameState {
  if (expeditionRefusal(state, target, scouts, warriors) !== null) return state;
  const durationMs = expeditionDurationMs(state, target);
  const expedition: Expedition = {
    id: `exp_${state.nextIds.expedition}`,
    status: 'running',
    scouts,
    warriors,
    target,
    destination: tileLabel(state.mapTiles[target]),
    remainingMs: durationMs,
    durationMs,
    risk: expeditionRisk(state, target, warriors),
  };
  return {
    ...state,
    nextIds: { ...state.nextIds, expedition: state.nextIds.expedition + 1 },
    soldiers: { ...state.soldiers, scouts: state.soldiers.scouts - scouts, warriors: state.soldiers.warriors - warriors },
    expeditions: [...state.expeditions, expedition],
  };
}

/** Count every running expedition down by the tick's game time. */
export function tickExpeditions(state: GameState, dtSec: number): GameState {
  if (state.expeditions.length === 0) return state;
  const dtMs = Math.round(dtSec * MS_PER_SEC);
  return { ...state, expeditions: state.expeditions.map((exp) => ({ ...exp, remainingMs: exp.remainingMs - dtMs })) };
}

export type LootResource = 'food' | 'wood' | 'stone' | 'voidCrystals' | 'antimatter' | 'darkMatter';

/** What an expedition comes back with (UX-DR45's result sheet). Whole amounts only. */
export interface ExpeditionOutcome {
  readonly result: 'success' | 'partial' | 'failure';
  readonly scoutsLost: number;
  readonly warriorsLost: number;
  readonly loot: Readonly<Partial<Record<LootResource, number>>>;
  /** Map indices this expedition revealed (none already seen): at most its target (Story 11.2). */
  readonly revealed: readonly number[];
  /** The target's survey after the trip (Story 11.2): points and depth; null when nothing was surveyed (lost, or already seen). */
  readonly survey: { readonly points: number; readonly depth: number } | null;
}

/**
 * The good trips a hidden tile takes to come out of the fog (Story 11.2): by
 * its ring from home, never shallower farther out; the rival nest's trail
 * makes it `rivalTrail` shallower, never below 1. Pure.
 */
export function surveyDepth(s: GameState, index: number): number {
  const byRing = shownDepth(s, index);
  return Math.max(1, index === s.rivalNest ? byRing - territoryBalance.survey.rivalTrail : byRing);
}

/**
 * The depth a hidden tile's survey is shown against (Story 11.3): its ring's,
 * never the rival nest's shallower trail, so `SURVEYED n OF m` never gives the
 * nest away; the nest just comes out of the fog a trip early (#621). Pure.
 */
export function shownDepth(s: GameState, index: number): number {
  const S = territoryBalance.survey;
  const t = s.mapTiles[index];
  const x = t ? t.x : index % GRID;
  const y = t ? t.y : Math.floor(index / GRID);
  const ring = Math.max(Math.abs(x - territoryBalance.home.x), Math.abs(y - territoryBalance.home.y));
  return Math.max(1, S.depthByRing[Math.min(ring, S.depthByRing.length - 1)]);
}

/**
 * What a return did to its target (Story 11.3), read from the tile before and
 * after the outcome was applied, so it can't disagree with `applyOutcome`:
 * `found` with the terrain for the trip that brought it out of the fog,
 * `survey` for a good trip that added a point and left it hidden (against
 * `shownDepth`), nothing otherwise (a lost party, a tile already seen). Pure.
 */
export function returnNote(
  before: GameState,
  after: GameState,
  exp: Expedition,
  o: ExpeditionOutcome,
): { readonly survey?: { readonly points: number; readonly of: number }; readonly found?: TileType } {
  const target = targetOf(exp);
  const was = before.mapTiles[target];
  const now = after.mapTiles[target];
  if (o.result === 'failure' || !was || !now || was.discovered) return {};
  if (now.discovered) return { found: now.type };
  const points = now.surveyed ?? 0;
  if (points <= (was.surveyed ?? 0)) return {};
  const of = shownDepth(after, target);
  return { survey: { points: Math.min(points, of), of } };
}

/** The expedition's target tile (a save from before Story 6.5 that lost its target goes nowhere: home). */
function targetOf(exp: Expedition): number {
  return exp.target ?? territoryBalance.home.y * GRID + territoryBalance.home.x;
}

/**
 * What the expedition finds, from its own rolls: lost (under its risk), back
 * with losses and half the loot (within the partial band), or all back with
 * the full loot. A good trip (success or partial) adds a survey point to a
 * hidden target and reveals it at its depth (Story 11.2); a target still
 * hidden brings no terrain loot. Pure; the same for any step length.
 */
export function expeditionOutcome(state: GameState, exp: Expedition, rng: RngStream = expeditionRolls(state, exp)): ExpeditionOutcome {
  const roll = rng.float();
  const target = targetOf(exp);
  const tile = state.mapTiles[target];
  const sent = exp.scouts + exp.warriors;
  if (roll < exp.risk) return { result: 'failure', scoutsLost: exp.scouts, warriorsLost: exp.warriors, loot: {}, revealed: [], survey: null };
  const partial = roll < exp.risk + E.partialBand;
  let scoutsLost = 0;
  let warriorsLost = 0;
  if (partial) {
    const killed = Math.max(1, Math.floor(sent * exp.risk));
    scoutsLost = Math.min(exp.scouts, Math.ceil((killed * exp.scouts) / sent));
    warriorsLost = Math.min(exp.warriors, killed - scoutsLost);
  }
  const loot: Partial<Record<LootResource, number>> = {};
  // Story 11.2: a good trip adds one survey point to a hidden target only; the tile comes out of the fog at its depth.
  const hidden = tile !== undefined && !tile.discovered;
  const depth = hidden ? surveyDepth(state, target) : 0;
  const points = hidden ? Math.min(depth, (tile.surveyed ?? 0) + 1) : 0;
  const stillHidden = hidden && points < depth;
  // A nest's stores are taken by a raid (Story 6.6), never by scouts; a tile still hidden brings no terrain loot (its type stays secret).
  const y = tile && tile.type !== TileType.ENEMY_NEST && !stillHidden ? territoryBalance.yields[tile.type] : undefined;
  const share = partial ? E.partialLoot : 1;
  if (y) {
    const amount = Math.floor(E.lootPerMember * sent * share);
    if (amount > 0) loot[y.resource] = amount;
  }
  // Rare space drops (the first void crystals, antimatter and dark matter come from here, in Expansion).
  for (const r of ['voidCrystals', 'antimatter', 'darkMatter'] as const) if (chance(rng, E.spaceDropChance)) loot[r] = 1;
  const revealed = hidden && !stillHidden ? [target] : [];
  return { result: partial ? 'partial' : 'success', scoutsLost, warriorsLost, loot, revealed, survey: hidden ? { points, depth } : null };
}

/** Apply an outcome: the survivors come home, the loot is added, the tiles revealed, the expedition removed. One spread write. */
export function applyOutcome(state: GameState, exp: Expedition, o: ExpeditionOutcome): GameState {
  if (!state.expeditions.some((e) => e.id === exp.id)) return state;
  const r = { ...state.resources };
  for (const [k, v] of Object.entries(o.loot) as [LootResource, number][]) r[k] = r[k] + v;
  const target = targetOf(exp);
  // The point is added to the tile as it is now, so two returns scored against the same state each count (Story 11.2).
  const t = state.mapTiles[target];
  const surveyed = o.survey && t && !t.discovered ? Math.min(o.survey.depth, (t.surveyed ?? 0) + 1) : undefined;
  const reveal = new Set(surveyed !== undefined && o.survey && surveyed >= o.survey.depth ? [...o.revealed, target] : o.revealed);
  return {
    ...state,
    resources: r,
    soldiers: {
      ...state.soldiers,
      scouts: state.soldiers.scouts + exp.scouts - o.scoutsLost,
      warriors: state.soldiers.warriors + exp.warriors - o.warriorsLost,
      totalKilled: state.soldiers.totalKilled + o.scoutsLost + o.warriorsLost,
    },
    mapTiles:
      reveal.size === 0 && surveyed === undefined
        ? state.mapTiles
        : state.mapTiles.map((t, i) => {
            const marked = i === target && surveyed !== undefined ? { ...t, surveyed } : t;
            return reveal.has(i) ? { ...marked, discovered: true } : marked;
          }),
    expeditions: state.expeditions.filter((e) => e.id !== exp.id),
  };
}

/** Resolve a returned expedition: its outcome, applied. */
export function resolveExpedition(state: GameState, expedition: Expedition, rng: RngStream = expeditionRolls(state, expedition)): GameState {
  if (!state.expeditions.some((e) => e.id === expedition.id)) return state;
  return applyOutcome(state, expedition, expeditionOutcome(state, expedition, rng));
}
