import { surveyDepth } from './ExpeditionSystem';
import { TileType, type GameState } from '../state/GameState';
import { territoryBalance } from '../data/balance/territory';
import { ENEMY_TYPES, type EnemyType } from '../data/content/enemies';
import type { RefusalReason } from '../actions/result';
import { hashString } from '../utils/rng';
import { claimAt } from './TerritorySystem';
import { MapSystem } from './MapSystem';
import { getEffects } from './BuildingSystem';

/**
 * Raids on enemy nests (Story 6.6, FR48): the enemy nests hold the best
 * ground, and Combat's soldiers take them. A raid is a battle through the
 * battle system against the nest's enemy; a won raid claims the tile. Pure.
 */

const R = territoryBalance.raid;
const GRID = MapSystem.GRID_SIZE;

/** The 8 tiles around a map index, inside the map. */
function ring(index: number): number[] {
  const x = index % GRID;
  const y = Math.floor(index / GRID);
  const out: number[] = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx;
      const ny = y + dy;
      if ((dx !== 0 || dy !== 0) && nx >= 0 && nx < GRID && ny >= 0 && ny < GRID) out.push(ny * GRID + nx);
    }
  }
  return out;
}

/** The enemy holding a nest (shown before the raid, with its trait) and the level it fights at. */
export interface NestEnemy {
  readonly type: EnemyType;
  /** The level `scaleEnemy` reads: it grows with the nests taken; the rival's adds its bonus. */
  readonly level: number;
  readonly rival: boolean;
}

/** The nest's enemy: fixed by the seed and the tile (the rival queen's is always `raid.rivalType`). */
export function nestEnemy(s: GameState, index: number): NestEnemy {
  const rival = s.rivalNest === index;
  // The Watchtower (Story 6.7) weakens every nest by whole levels.
  const cut = getEffects('watchtower', s.buildings.watchtower?.level ?? 0).raidLevelCut ?? 0;
  const level = Math.max(0, R.levelBase + R.levelPerNest * s.nestsTaken + (rival ? R.rivalLevelBonus : 0) - cut);
  if (rival) return { type: R.rivalType as EnemyType, level, rival };
  const type = ENEMY_TYPES[hashString(`nest:${s.seed}:${index}`) % ENEMY_TYPES.length];
  return { type, level, rival };
}

export type RaidRefusal = Extract<RefusalReason, 'locked' | 'hidden' | 'unavailable' | 'already_owned' | 'not_adjacent' | 'no_soldiers'>;

/**
 * Why the nest at `index` can't be raided now, or null: a seen, unclaimed
 * enemy nest next to the claimed land, with combat soldiers to send. The
 * rival queen's nest is `locked` until every nest next to it is taken.
 */
export function raidRefusal(s: GameState, index: number): RaidRefusal | null {
  const t = s.mapTiles[index];
  if (!Number.isInteger(index) || !t) return 'locked';
  if (!t.discovered) return 'hidden';
  if (t.type !== TileType.ENEMY_NEST) return 'unavailable';
  if (t.claimed) return 'already_owned';
  if (!ring(index).some((n) => s.mapTiles[n].claimed)) return 'not_adjacent';
  if (s.rivalNest === index && ring(index).some((n) => s.mapTiles[n].type === TileType.ENEMY_NEST && !s.mapTiles[n].claimed)) return 'locked';
  if (s.combatSoldiers <= 0) return 'no_soldiers';
  return null;
}

/** A won raid: the nest is claimed with its ring revealed, the count of nests taken rises, its stores come home. One spread write. */
export function takeNest(s: GameState, index: number): GameState {
  const t = s.mapTiles[index];
  if (!t || t.claimed || t.type !== TileType.ENEMY_NEST) return s;
  const tiles = claimAt(s.mapTiles, index, (i) => surveyDepth(s, i));
  return {
    ...s,
    mapTiles: tiles,
    nestsTaken: s.nestsTaken + 1,
    resources: { ...s.resources, food: s.resources.food + R.tileLootFood },
    territory: { ...s.territory, ownedTiles: tiles.filter((x) => x.claimed).length },
  };
}

/** The nests a raid could take now, in map order (the sim and the peek read this). */
export function raidableNests(s: GameState): number[] {
  return s.mapTiles.map((_, i) => i).filter((i) => raidRefusal(s, i) === null);
}
