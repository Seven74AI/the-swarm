import { forayBalance } from '../data/balance/forays';
import { intruderBalance } from '../data/balance/intruders';
import type { SaveData } from './SaveManager';
import { initialAutomation, TileType, type GameState, type OpenDecision, type PhaseGoal, type Tile } from '../state/GameState';
import { isDecisionId } from '../data/content/decisions';
import { PhaseStateMachine, reachedValues } from '../phases/PhaseStateMachine';
import { normalizeChronicle, type ChronicleSave } from '../state/chronicle';
import { isSeed, seedFrom } from '../state/seed';
import { isRngState, rngFromSeed } from '../utils/rng';
import { isEnemyType } from '../data/content/enemies';
import { peekEnemy } from '../systems/EnemySystem';
import { MapSystem, placeRivalNest } from '../systems/MapSystem';
import { spaceBalance } from '../data/balance/space';
import { MAX_SHIP_LEVEL } from '../systems/SpaceshipSystem';

/**
 * Migration system for save data version upgrades.
 *
 * Each migration function transforms a SaveData from one version to the next.
 * The `migrateSave` function chains migrations to go from `from` to `to`.
 */

/** v1 → v2: adds population convenience field + expansion fields (resources, soldiers, buildings, territory, expeditions) */
function migrateV1toV2(data: SaveData): SaveData {
  const gameState = data.gameState as GameState & {
    population?: number;
    wood?: number;
    stone?: number;
    nectar?: number;
    soldiers?: { scouts: number; warriors: number; totalKilled: number };
    buildings?: {
      barracks: { level: number; count: number };
      walls: { level: number };
      warehouse: { level: number };
    };
    territory?: { ownedTiles: number; bonuses: Record<string, number> };
    expeditions?: Array<{
      id: string;
      scouts: number;
      warriors: number;
      destination: string;
      ticksRemaining: number;
      risk: number;
    }>;
  };

  // Existing population field
  gameState.population = gameState.resources.workers;

  // Expansion resources
  gameState.resources = {
    ...gameState.resources,
    wood: gameState.resources.wood ?? 0,
    stone: gameState.resources.stone ?? 0,
    nectar: gameState.resources.nectar ?? 0,
  };

  // Expansion data structures
  gameState.soldiers = gameState.soldiers ?? {
    scouts: 0,
    warriors: 0,
    totalKilled: 0,
  };

  gameState.buildings = gameState.buildings ?? {
    barracks: { level: 0, count: 0 },
    walls: { level: 0 },
    warehouse: { level: 0 },
  };

  gameState.territory = gameState.territory ?? {
    ownedTiles: 0,
    bonuses: {},
  };

  gameState.expeditions = gameState.expeditions ?? [];

  return {
    ...data,
    version: 2,
    gameState,
  };
}


/** v2 → v3: adds space phase resources (voidCrystals, antimatter, darkMatter) */
function migrateV2toV3(data: SaveData): SaveData {
  const gameState = data.gameState as GameState & {
    resources: {
      voidCrystals?: number;
      antimatter?: number;
      darkMatter?: number;
    };
  };

  gameState.resources = {
    ...gameState.resources,
    voidCrystals: gameState.resources.voidCrystals ?? 0,
    antimatter: gameState.resources.antimatter ?? 0,
    darkMatter: gameState.resources.darkMatter ?? 0,
  };

  return {
    ...data,
    version: 3,
    gameState,
  };
}

/** v5 → v6: adds spaceship, spaceProbes, and discoveries for the SPACE phase UI */
function migrateV5toV6(data: SaveData): SaveData {
  const gameState = data.gameState as GameState & {
    spaceship?: { level: number; fuel: number; maxFuel: number };
    spaceProbes?: Array<{
      id: string;
      destination: string;
      ticksRemaining: number;
      scouts: number;
    }>;
    discoveries?: string[];
  };

  gameState.spaceship = gameState.spaceship ?? { level: 0, fuel: 0, maxFuel: 100 };
  gameState.spaceProbes = gameState.spaceProbes ?? [];
  gameState.discoveries = gameState.discoveries ?? [];

  return {
    ...data,
    version: 6,
    gameState,
  };
}

/**
 * v3 → v4: adds space exploration fields (spaceExplorations, discoveredPlanets)
 * and victoryAchieved for transcendence victory condition.
 */
function migrateV3toV4(data: SaveData): SaveData {
  const gameState = data.gameState as GameState & {
    spaceExplorations?: unknown;
    discoveredPlanets?: unknown;
    victoryAchieved?: boolean;
  };

  gameState.spaceExplorations = gameState.spaceExplorations ?? [];
  gameState.discoveredPlanets = gameState.discoveredPlanets ?? [];
  gameState.victoryAchieved = gameState.victoryAchieved ?? false;

  return {
    ...data,
    version: 4,
    gameState,
  };
}

/** v4 → v5: adds spaceships array for Space phase spaceship system */
function migrateV4toV5(data: SaveData): SaveData {
  const gameState = data.gameState as GameState & {
    spaceships?: unknown[];
  };

  gameState.spaceships = gameState.spaceships ?? [];

  return {
    ...data,
    version: 5,
    gameState,
  };
}

/** v6 → v7: replaces per-item timer arrays with rate-based pipelines */
function migrateV6toV7(data: SaveData): SaveData {
  const gameState = data.gameState as GameState & {
    eggHatchTimers?: number[];
    larvaMatureTimers?: number[];
    soldierTrainTimers?: number[];
    eggPipeline?: { count: number; progress: number };
    larvaPipeline?: { count: number; progress: number };
    soldierPipeline?: { count: number; progress: number };
  };

  gameState.eggPipeline = gameState.eggPipeline ?? { count: 0, progress: 0 };
  gameState.larvaPipeline = gameState.larvaPipeline ?? { count: 0, progress: 0 };
  gameState.soldierPipeline = gameState.soldierPipeline ?? { count: 0, progress: 0 };
  delete gameState.eggHatchTimers;
  delete gameState.larvaMatureTimers;
  delete gameState.soldierTrainTimers;

  return { ...data, version: 7, gameState };
}

/** v7 → v8: adds prestige (GM-1) + autoProduction (GM-3) + research system (GM-6) */
function migrateV7toV8(data: SaveData): SaveData {
  const gameState = data.gameState as GameState & {
    prestige?: { count: number; legacyPoints: number; totalFoodProduced: number };
    autoProduction?: {
      enabled: boolean;
      researches: Record<string, boolean>;
      buildings: Record<string, number>;
      progress: number;
    };
    workersAssigned?: {
      gather: number;
      tend: number;
      dig: number;
      guard: number;
      researchers?: number;
    };
    research?: {
      projects: Record<string, { state: string; progress: number }>;
    };
  };

  // GM-1: Prestige fields
  gameState.prestige = gameState.prestige ?? { count: 0, legacyPoints: 0, totalFoodProduced: 0, totalWoodProduced: 0, totalStoneProduced: 0, totalNectarProduced: 0 };

  // GM-3: Automation fields
  gameState.autoProduction = gameState.autoProduction ?? {
    enabled: false,
    researches: {},
    buildings: {
      nursery: 0,
      hatchery: 0,
      queens_chamber: 0,
    },
    progress: 0,
  };

  // GM-6: Researchers worker role
  if (gameState.workersAssigned) {
    gameState.workersAssigned = {
      ...gameState.workersAssigned,
      researchers: gameState.workersAssigned.researchers ?? 0,
    };
  }

  // GM-6: Research system state
  gameState.research = gameState.research ?? {
    projects: {
      voidCrystalSynthesis: { state: 'available', progress: 0 },
      antimatterContainment: { state: 'locked', progress: 0 },
      darkMatterDetection: { state: 'locked', progress: 0 },
    },
  };

  return { ...data, version: 8, gameState };
}

/** v8 → v9: adds resource conversion state (GM-4) */
function migrateV8toV9(data: SaveData): SaveData {
  const gameState = data.gameState as GameState & {
    conversions?: { particleLab: number };
  };

  gameState.conversions = gameState.conversions ?? { particleLab: 0 };

  return { ...data, version: 9, gameState };
}

/** v9 → v10: adds entropy system state (GM-10) */
function migrateV9toV10(data: SaveData): SaveData {
  const gameState = data.gameState as GameState & {
    entropy?: number;
    entropyDampener?: { level: number };
  };

  gameState.entropy = gameState.entropy ?? 0;
  gameState.entropyDampener = gameState.entropyDampener ?? { level: 0 };

  return { ...data, version: 10, gameState };
}

/** v10 → v11: adds prestigeTree permanent upgrade purchases */
function migrateV10toV11(data: SaveData): SaveData {
  const gameState = data.gameState as GameState & {
    prestigeTree?: { purchased: string[] };
  };

  gameState.prestigeTree = gameState.prestigeTree ?? { purchased: [] };

  return { ...data, version: 11, gameState };
}

/** v11 → v12: adds surveyData to resources (recursive exploration scaling) */
function migrateV11toV12(data: SaveData): SaveData {
  const gameState = data.gameState as GameState & {
    resources: { surveyData?: number };
  };

  if (gameState.resources.surveyData === undefined) {
    gameState.resources.surveyData = 0;
  }

  return { ...data, version: 12, gameState };
}

/** v12 → v13: adds colony mutations array + prestige resource tracking */
function migrateV12toV13(data: SaveData): SaveData {
  const gameState = data.gameState as GameState & {
    mutations?: { id: string; purchased: boolean }[];
    prestige: {
      totalWoodProduced?: number;
      totalStoneProduced?: number;
      totalNectarProduced?: number;
    };
  };

  // Colony mutations
  gameState.mutations = gameState.mutations ?? [];

  // Prestige resource tracking
  if (gameState.prestige.totalWoodProduced === undefined) {
    gameState.prestige.totalWoodProduced = 0;
  }
  if (gameState.prestige.totalStoneProduced === undefined) {
    gameState.prestige.totalStoneProduced = 0;
  }
  if (gameState.prestige.totalNectarProduced === undefined) {
    gameState.prestige.totalNectarProduced = 0;
  }

  return { ...data, version: 13, gameState };
}

/** Frozen at v14: game-time length of a tick and of each research project. */
const V14_TICK_MS = 50;
const V14_RESEARCH_DURATION_MS: Record<string, number> = {
  voidCrystalSynthesis: 30_000,
  antimatterContainment: 75_000,
  darkMatterDetection: 150_000,
};

type V13Timer = { ticksRemaining?: number } & Record<string, unknown>;

function v14Running(entry: V13Timer): Record<string, unknown> {
  const { ticksRemaining, ...rest } = entry;
  const remainingMs = Math.max(0, Math.floor((ticksRemaining ?? 0) * V14_TICK_MS));
  return { ...rest, status: 'running', remainingMs, durationMs: remainingMs };
}

/**
 * v13 → v14 (Story 1.6, AR23): lifecycles become discriminated unions on
 * `status` timed in game-time ms. Research `{ state, progress }` becomes
 * idle / running / done; tick timers on expeditions, explorations and probes
 * become `remainingMs`; the last battle drops its wall-clock timestamp for
 * game time (`atMs`), and `null` becomes `{ status: 'idle' }`.
 */
function migrateV13toV14(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  const out: Record<string, unknown> = { ...gs };
  const stats = gs.stats as { playTimeMs?: number } | undefined;
  const playTimeMs = stats?.playTimeMs ?? data.playTimeMs ?? 0;

  const research = gs.research as { projects?: Record<string, { state?: string; progress?: number; status?: string }> } | undefined;
  if (research?.projects) {
    const projects: Record<string, unknown> = {};
    for (const [id, p] of Object.entries(research.projects)) {
      if (p.status) {
        projects[id] = p;
      } else if (p.state === 'completed') {
        projects[id] = { status: 'done' };
      } else if (p.state === 'in_progress') {
        const durationMs = V14_RESEARCH_DURATION_MS[id] ?? 0;
        const progressMs = Math.min(durationMs, Math.floor((p.progress ?? 0) * V14_TICK_MS));
        projects[id] = { status: 'running', progressMs, durationMs };
      } else {
        projects[id] = { status: 'idle' };
      }
    }
    out.research = { ...research, projects };
  }

  for (const key of ['expeditions', 'spaceExplorations', 'spaceProbes']) {
    const list = gs[key];
    if (Array.isArray(list)) out[key] = (list as V13Timer[]).map(v14Running);
  }

  const battle = gs.lastBattle as
    | { enemyType?: string | null; result?: string; soldiersLost?: number; foodGained?: number; status?: string }
    | null
    | undefined;
  if (!battle) {
    out.lastBattle = { status: 'idle' };
  } else if (!battle.status) {
    out.lastBattle = {
      status: 'done',
      enemyType: battle.enemyType ?? 'unknown',
      result: battle.result === 'victory' || battle.result === 'defeat' ? battle.result : 'draw',
      soldiersLost: battle.soldiersLost ?? 0,
      foodGained: battle.foodGained ?? 0,
      atMs: playTimeMs,
    };
  }

  const nextIds = gs.nextIds as Record<string, number> | undefined;
  out.nextIds = { expedition: 1, exploration: 1, spaceship: 1, ...nextIds, probe: nextIds?.probe ?? 1 };

  return { ...data, version: 14, gameState: out as unknown as GameState };
}

/**
 * v14 → v15 (Story 1.19, D3): the phase goal latch. `phaseGoal` is null, or
 * latched at once when the save already meets the guard out of its phase (an
 * older save would have auto-transitioned on its next tick). The phase itself
 * never changes here: the player still taps CONTINUE.
 */
function migrateV14toV15(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  if (gs.phaseGoal !== undefined) return { ...data, version: 15 };
  let phaseGoal: PhaseGoal | null = null;
  try {
    const t = new PhaseStateMachine().evaluate(data.gameState);
    if (t) {
      const stats = gs.stats as { playTimeMs?: number } | undefined;
      phaseGoal = { phase: t.to, latched: true, atMs: stats?.playTimeMs ?? data.playTimeMs ?? 0, reached: reachedValues(t, data.gameState) };
    }
  } catch {
    // A partial save the guard can't read: SaveManager merges defaults in later; no latch.
  }
  return { ...data, version: 15, gameState: { ...gs, phaseGoal } as unknown as GameState };
}

/**
 * v15 → v16 (Story 1.20, UX-DR27): `lifetime.revealsSeen`, the phases whose
 * reveal has been seen. Older saves start empty: each reveal plays once
 * unskippable, as it would have for a new player.
 */
function migrateV15toV16(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  const lifetime = gs.lifetime as { revealsSeen?: unknown } | undefined;
  const seen = Array.isArray(lifetime?.revealsSeen)
    ? (lifetime.revealsSeen as unknown[]).filter((p): p is string => typeof p === 'string')
    : [];
  return { ...data, version: 16, gameState: { ...gs, lifetime: { ...lifetime, revealsSeen: seen } } as unknown as GameState };
}

/** Frozen at v17: phases in game order, for the milestones a save has passed. */
const V17_PHASES = ['egg_laying', 'colony', 'combat', 'expansion', 'space', 'transcendence'];
/** Frozen at v17: panels whose reveal writes a one-time line, and the phase that reveals them. */
const V17_PANEL_LINES: ReadonlyArray<readonly [string, string]> = [
  ['soldier_panel', 'combat'],
  ['building_panel', 'expansion'],
  ['expedition_panel', 'expansion'],
  ['spaceship_panel', 'space'],
];

/**
 * v16 → v17 (Story 1.26, UX-DR30): the chronicle (event lines, newest first,
 * last 100) goes into the save, beside the game state (ADR 0018). Older saves
 * had none: they start with no lines, and their one-time lines (first egg,
 * first worker, phase lines, "now available" lines, …) are marked as passed from the game state, so
 * a "first egg" line never turns up deep into a run.
 */
function migrateV16toV17(data: SaveData): SaveData {
  if (data.chronicle !== undefined) return { ...data, version: 17, chronicle: normalizeChronicle(data.chronicle) };
  const gs = data.gameState as unknown as Record<string, unknown>;
  const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  const obj = (v: unknown): Record<string, unknown> => (v !== null && typeof v === 'object' ? (v as Record<string, unknown>) : {});
  const stats = obj(gs.stats);
  const resources = obj(gs.resources);
  const equipment = obj(gs.equipment);
  const phaseRank = Math.max(0, V17_PHASES.indexOf(typeof gs.phase === 'string' ? gs.phase : ''));
  const milestones: string[] = [];
  const mark = (id: string, passed: boolean) => {
    if (passed) milestones.push(id);
  };
  mark('first_egg', num(stats.totalClicks) > 0 || num(stats.totalEggsLaid) > 0);
  mark('first_worker', num(resources.workers) > 0 || phaseRank >= 1);
  mark('tenth_worker', num(resources.workers) >= 10);
  mark('first_soldier', num(gs.combatSoldiers) > 0);
  mark('first_weapon', num(equipment.weapon) > 0);
  mark('first_armor', num(equipment.armor) > 0);
  for (const phase of V17_PHASES.slice(1)) mark(`phase_${phase}`, phaseRank >= V17_PHASES.indexOf(phase));
  // "Now available" lines for panels the save's phase has already revealed.
  for (const [panel, phase] of V17_PANEL_LINES) mark(`panel_${panel}`, phaseRank >= V17_PHASES.indexOf(phase));
  const chronicle: ChronicleSave = { entries: [], milestones };
  return { ...data, version: 17, chronicle };
}

/** A saved open decision event, or null if it is missing or malformed. */
function normalizeOpenDecision(raw: unknown): OpenDecision | null {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
  if (!isDecisionId(r.id)) return null;
  if (r.remainingMs !== null && !finite(r.remainingMs)) return null;
  if (!finite(r.openedAtSessionMs) || !finite(r.roll)) return null;
  return {
    id: r.id,
    remainingMs: r.remainingMs === null ? null : Math.max(0, Math.floor(r.remainingMs as number)),
    openedAtSessionMs: Math.floor(r.openedAtSessionMs),
    roll: Math.min(1, Math.max(0, r.roll)),
  };
}

/**
 * v17 → v18 (Story 1.28, D8, N3): the open decision event goes into the save
 * with its remaining time, so closing the app is no escape. Older saves had
 * none open (events lived only in the UI). A malformed slot is dropped. The
 * spawn time is per session, so it is never carried over.
 */
function migrateV17toV18(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  const raw = gs.decision !== null && typeof gs.decision === 'object' ? (gs.decision as Record<string, unknown>) : {};
  const decision = { open: normalizeOpenDecision(raw.open), nextSpawnSessionMs: null };
  return { ...data, version: 18, gameState: { ...gs, decision } as unknown as GameState };
}

/**
 * v18 → v19 (Story 1.34, D6): the save holds the game's seed. A save without a
 * valid one gets a seed derived from its own timestamp: stable for that save,
 * different between saves. Story 3.1 seeds the generator from it.
 */
function migrateV18toV19(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  const seed = isSeed(gs.seed) ? gs.seed : seedFrom(typeof data.timestamp === 'number' ? data.timestamp : 0);
  return { ...data, version: 19, gameState: { ...gs, seed } as unknown as GameState };
}

/**
 * v19 → v20 (Story 2.3, D1): the save says when its state was last simulated
 * to (`lastSeenAt`), so the resume path never measures the gap from a save
 * written while the page was hidden. Older saves were always written while
 * running, so their save time is that moment.
 */
function migrateV19toV20(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  const fromState = typeof gs.lastSaveTimestamp === 'number' && gs.lastSaveTimestamp > 0 ? gs.lastSaveTimestamp : 0;
  const lastSeenAt = fromState || (typeof data.timestamp === 'number' ? data.timestamp : 0);
  return { ...data, version: 20, lastSeenAt };
}

/**
 * v20 → v21 (Story 2.5, AR4/AR20): rate-credited resources (food, wood, stone,
 * nectar) are whole numbers, their fractions carried in `resourceRemainder`;
 * each conversion carries its progress toward the next run in
 * `conversions.remainder`. An older save's fractional stock is split into
 * the whole part and its carry, so nothing is lost.
 */
const V21_CREDITED = ['food', 'wood', 'stone', 'nectar'] as const;
function migrateV20toV21(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  const resources = { ...((gs.resources ?? {}) as Record<string, unknown>) };
  const resourceRemainder: Record<string, number> = {};
  for (const key of V21_CREDITED) {
    const raw = resources[key];
    const value = typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? raw : 0;
    const whole = Math.floor(value);
    if (typeof raw === 'number') resources[key] = whole;
    resourceRemainder[key] = value - whole;
  }
  const conversions = { ...((gs.conversions ?? {}) as Record<string, unknown>) };
  conversions.remainder = { voidCrystalSynthesis: 0, antimatterContainment: 0, darkMatterDetection: 0 };
  return {
    ...data,
    version: 21,
    gameState: { ...gs, resources, resourceRemainder, conversions } as unknown as GameState,
  };
}

/** Tolerance for the old stored efficiency (it was written as 0.75 and 1.0 exactly). */
const OLD_EFFICIENCY_EPSILON = 1e-9;

/**
 * v21 → v22 (Story 2.8, FR21): offline efficiency is computed (50% + the run's
 * offline research + the Legacy efficiency node), no longer stored. The old
 * one-off buys had no ownership flag, so ownership is read from the stored
 * `offlineEfficiency`: 0.75 = Temporal Resonance, 1.0 = it and Chrono
 * Synchronization. Grant, not refund (owner decision 2026-11-21):
 * - Temporal Resonance → the Legacy efficiency node `temporal_resonance`, so
 *   the save keeps 75% without the research.
 * - Chrono Synchronization → the first Legacy cap-raise node
 *   `chrono_synchronization`, and this run's offline research is marked done,
 *   so the save stays at 100% until its next prestige.
 * Every save gets the research slot; nothing else changes.
 */
function migrateV21toV22(data: SaveData): SaveData {
  const gs = { ...(data.gameState as unknown as Record<string, unknown>) };
  const stored = gs.offlineEfficiency;
  delete gs.offlineEfficiency;
  const had = typeof stored === 'number' && Number.isFinite(stored) ? stored : 0;
  const ownsTR = had >= 0.75 - OLD_EFFICIENCY_EPSILON;
  const ownsCS = had >= 1 - OLD_EFFICIENCY_EPSILON;

  const tree = gs.prestigeTree !== null && typeof gs.prestigeTree === 'object' ? (gs.prestigeTree as Record<string, unknown>) : {};
  const purchased = Array.isArray(tree.purchased) ? tree.purchased.filter((id): id is string => typeof id === 'string') : [];
  const grant = [...(ownsTR ? ['temporal_resonance'] : []), ...(ownsCS ? ['chrono_synchronization'] : [])];
  const nextPurchased = [...new Set([...purchased, ...grant])];

  const research = gs.research !== null && typeof gs.research === 'object' ? (gs.research as Record<string, unknown>) : {};
  const projects = research.projects !== null && typeof research.projects === 'object' ? (research.projects as Record<string, unknown>) : {};
  const existing = projects.dormantForaging;
  const slot = ownsCS ? { status: 'done' } : existing !== null && typeof existing === 'object' ? existing : { status: 'idle' };

  return {
    ...data,
    version: 22,
    gameState: {
      ...gs,
      prestigeTree: { ...tree, purchased: nextPurchased },
      research: { ...research, projects: { ...projects, dormantForaging: slot } },
    } as unknown as GameState,
  };
}

/**
 * v22 → v23 (Story 2.10, FR25, D1, ADR 0002): pause is in-session only, so the
 * save holds no `paused` flag. The flag is dropped; a game that was saved
 * paused reopens running, as every game does.
 */
function migrateV22toV23(data: SaveData): SaveData {
  const { paused: _paused, ...gs } = data.gameState as unknown as Record<string, unknown>;
  return { ...data, version: 23, gameState: gs as unknown as GameState };
}

/**
 * v23 → v24 (Story 3.1, AR9, ADR 0005): the seeded generator's state is in the
 * save (`gameState.rng`). An older save starts its generator from its own seed
 * (Story 1.34), so the same save always replays the same draws.
 */
function migrateV23toV24(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  const seed = isSeed(gs.seed) ? gs.seed : seedFrom(typeof data.timestamp === 'number' ? data.timestamp : 0);
  const rng = isRngState(gs.rng) ? gs.rng : rngFromSeed(seed);
  return { ...data, version: 24, gameState: { ...gs, rng } as unknown as GameState };
}

/** A stored count as a whole number ≥ 0 (anything else counts as none). */
function wholeCount(raw: unknown): number {
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 0;
}

/** Entropy's meter range (Story 3.3); kept here so the step stays as it shipped. */
const V25_ENTROPY_MAX = 100;

/**
 * v24 → v25 (Story 3.3, FR34): every count is a whole number. A soft-capped
 * warehouse (Lv.6 and up) gave a fractional nest capacity, so fractions of
 * larvae matured into fractions of workers, and older conversions could leave
 * fractional crystals. Each resource is floored (and anything below 0 or not
 * a number becomes 0); a rate-credited stock (food, wood, stone, nectar)
 * folds its fraction into its carry, so nothing is lost there. The egg and
 * larva pipelines, combat loot and soldiers are floored the same way, and
 * entropy, a meter, is held to 0–100. A whole save is unchanged.
 */
function migrateV24toV25(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  const obj = (v: unknown): Record<string, unknown> => (v !== null && typeof v === 'object' ? (v as Record<string, unknown>) : {});
  const oldResources = obj(gs.resources);
  const oldRemainder = obj(gs.resourceRemainder);
  const resources: Record<string, unknown> = { ...oldResources };
  const resourceRemainder: Record<string, unknown> = { ...oldRemainder };
  for (const [key, raw] of Object.entries(oldResources)) {
    if (typeof raw !== 'number') continue;
    if ((V21_CREDITED as readonly string[]).includes(key)) {
      const carry = typeof oldRemainder[key] === 'number' && Number.isFinite(oldRemainder[key]) ? Math.max(0, oldRemainder[key] as number) : 0;
      const total = (Number.isFinite(raw) && raw > 0 ? raw : 0) + carry;
      resources[key] = Math.floor(total);
      resourceRemainder[key] = total - Math.floor(total);
    } else {
      resources[key] = wholeCount(raw);
    }
  }
  const pipeline = (v: unknown) => {
    const p = obj(v);
    return typeof p.count === 'number' ? { ...p, count: wholeCount(p.count) } : v;
  };
  const counts = (v: unknown) =>
    Object.fromEntries(Object.entries(obj(v)).map(([k, n]) => [k, typeof n === 'number' ? wholeCount(n) : n]));
  const next: Record<string, unknown> = { ...gs, resources };
  for (const key of ['eggPipeline', 'larvaPipeline', 'soldierPipeline']) {
    if (gs[key] !== undefined) next[key] = pipeline(gs[key]);
  }
  if (gs.resourceRemainder !== undefined) next.resourceRemainder = resourceRemainder;
  if (gs.combatResources !== undefined) next.combatResources = counts(gs.combatResources);
  if (typeof gs.combatSoldiers === 'number') next.combatSoldiers = wholeCount(gs.combatSoldiers);
  if (gs.soldiers !== undefined) next.soldiers = counts(gs.soldiers);
  if (typeof gs.entropy === 'number') {
    next.entropy = Number.isFinite(gs.entropy) ? Math.min(V25_ENTROPY_MAX, Math.max(0, gs.entropy)) : 0;
  }
  return { ...data, version: 25, gameState: next as unknown as GameState };
}

/**
 * v25 → v26 (Story 3.4, FR3): the Forage role. Foragers bring in nectar; a
 * save from before had nobody on it, so `workersAssigned.forage` starts at 0.
 * A save that already holds a count keeps it.
 */
function migrateV25toV26(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  if (gs.workersAssigned === undefined || gs.workersAssigned === null || typeof gs.workersAssigned !== 'object') {
    // A partial save: SaveManager merges the defaults (forage: 0) in later.
    return { ...data, version: 26 };
  }
  const assigned = gs.workersAssigned as Record<string, unknown>;
  const forage = wholeCount(assigned.forage);
  return { ...data, version: 26, gameState: { ...gs, workersAssigned: { ...assigned, forage } } as unknown as GameState };
}

/**
 * v26 → v27 (Story 4.1, FR12): the next enemy lives in state
 * (`gameState.nextEnemy`), so the enemy card and the battle agree across a
 * reload. Before, the card peeked the generator; the save gets that same
 * enemy, so the card shows what it showed, and the generator is untouched.
 * A known `nextEnemy` is kept; a save without a generator state is left for
 * SaveManager's defaults.
 */
function migrateV26toV27(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  if (isEnemyType(gs.nextEnemy) || !isRngState(gs.rng)) return { ...data, version: 27 };
  const won = typeof gs.battlesWon === 'number' && Number.isFinite(gs.battlesWon) ? Math.max(0, Math.floor(gs.battlesWon)) : 0;
  const nextEnemy = peekEnemy(gs.rng, won).type;
  return { ...data, version: 27, gameState: { ...gs, nextEnemy } as unknown as GameState };
}

/**
 * v27 → v28 (Story 4.7, FR19): the Colony's nectar buildings, the Fungus
 * Garden and Tunnels, start at level 0. Levels a save already holds are kept;
 * a save without buildings is left for SaveManager's defaults.
 */
function migrateV27toV28(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  const buildings = gs.buildings;
  if (buildings === null || typeof buildings !== 'object') return { ...data, version: 28 };
  const b = buildings as Record<string, unknown>;
  const next = {
    ...b,
    fungus_garden: b.fungus_garden ?? { level: 0 },
    tunnels: b.tunnels ?? { level: 0 },
  };
  return { ...data, version: 28, gameState: { ...gs, buildings: next } as unknown as GameState };
}

/**
 * v28 → v29 (Story 4.8): the Midden, a Combat building where each fallen
 * soldier leaves chitin. Saves get it unbuilt; a level a save already holds is
 * kept; a partial save without buildings is left for SaveManager's defaults.
 */
function migrateV28toV29(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  const buildings = gs.buildings;
  if (buildings === null || typeof buildings !== 'object' || Array.isArray(buildings)) return { ...data, version: 29 };
  const b = buildings as Record<string, unknown>;
  if (b.midden !== null && typeof b.midden === 'object') return { ...data, version: 29 };
  return { ...data, version: 29, gameState: { ...gs, buildings: { ...b, midden: { level: 0 } } } as unknown as GameState };
}

/**
 * v29 → v30 (Story 4.10, FR16): automation targets (`gameState.automation`).
 * Every row starts off at its default target. The taps the save already
 * counted (`stats.totalClicks`) are laying done by hand, so a player who has
 * tapped keeps the right to automate it; the other verbs start at 0 (the
 * phase rule opens them for a save that is already past them). A save that
 * holds an automation block keeps it; one without stats is left for
 * SaveManager's defaults.
 */
function migrateV29toV30(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  if (gs.automation !== undefined && gs.automation !== null && typeof gs.automation === 'object') return { ...data, version: 30 };
  if (gs.stats === undefined || gs.stats === null || typeof gs.stats !== 'object') return { ...data, version: 30 };
  const automation = initialAutomation();
  automation.performed.lay = wholeCount((gs.stats as Record<string, unknown>).totalClicks);
  return { ...data, version: 30, gameState: { ...gs, automation } as unknown as GameState };
}

/**
 * What each Legacy node cost when lifetime LP was added (v31). Frozen here so
 * a later price change can't rewrite what an old save spent.
 */
const V31_LEGACY_COSTS: Readonly<Record<string, number>> = {
  egg_laying_bonus: 3,
  hatching_bonus: 3,
  food_bonus: 3,
  soldier_training_bonus: 5,
  worker_efficiency_bonus: 5,
  auto_egg_laying: 10,
  starting_resources: 8,
  phase_skip: 12,
  temporal_resonance: 10,
  chrono_synchronization: 8,
  long_dormancy: 12,
};

/**
 * v30 → v31 (Story 5.2, FR29): `prestige.lifetimeLpEarned`, every Legacy
 * Point ever earned. The production bonus now reads it instead of the LP
 * held, so an old save starts it at the LP held plus what its bought Legacy
 * nodes cost: the bonus never drops on load. A value already at least that
 * is kept; a save without a prestige block is left for SaveManager's defaults.
 */
function migrateV30toV31(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  const prestige = gs.prestige;
  if (prestige === null || typeof prestige !== 'object') return { ...data, version: 31 };
  const p = prestige as Record<string, unknown>;
  const held = wholeCount(p.legacyPoints);
  const tree = gs.prestigeTree as { purchased?: unknown } | undefined;
  const bought = Array.isArray(tree?.purchased) ? new Set(tree.purchased.filter((id): id is string => typeof id === 'string')) : new Set<string>();
  let spent = 0;
  for (const id of bought) spent += V31_LEGACY_COSTS[id] ?? 0;
  const lifetimeLpEarned = Math.max(held + spent, wholeCount(p.lifetimeLpEarned));
  return { ...data, version: 31, gameState: { ...gs, prestige: { ...p, lifetimeLpEarned } } as unknown as GameState };
}

/** The space resources a pre-v32 prestige carried into the next run (Story 5.4). */
const CARRIED_SPACE_RESOURCES = ['voidCrystals', 'antimatter', 'darkMatter', 'surveyData'] as const;
/** The phases before Space when v32 was added, frozen so a later reorder can't rewrite the step. */
const V32_BEFORE_SPACE: ReadonlySet<string> = new Set(['egg_laying', 'colony', 'combat', 'expansion']);

/**
 * v31 → v32 (Story 5.4, FR30): before Story 5.3 a prestige carried void
 * crystals, antimatter, dark matter and survey data into the next run. A run
 * that has prestiged and hasn't reached Space can only hold them that way, so
 * they go to 0 and the run meets Space's decisions like any other. A run in
 * Space or Transcendence, or a save that never prestiged, is unchanged; so is
 * everything else (LP, Legacy upgrades, lifetime stats, the victory record).
 */
function migrateV31toV32(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  const prestige = gs.prestige as { count?: unknown } | null | undefined;
  const resources = gs.resources;
  const prestiged = wholeCount(prestige?.count) > 0;
  const beforeSpace = typeof gs.phase === 'string' && V32_BEFORE_SPACE.has(gs.phase);
  if (!prestiged || !beforeSpace || resources === null || typeof resources !== 'object') return { ...data, version: 32 };
  const cleared = Object.fromEntries(CARRIED_SPACE_RESOURCES.map((k) => [k, 0]));
  return { ...data, version: 32, gameState: { ...gs, resources: { ...resources, ...cleared } } as unknown as GameState };
}

/**
 * v32 → v33 (Story 5.5): `stats.totalBattlesWon`, LOG's lifetime tally of
 * battles won. Prestige now resets `battlesWon` (this run's count, the Combat
 * goal, Story 5.3); before v33 it kept it, so a save's `battlesWon` is its
 * lifetime count and the tally starts there. A tally already at least that is
 * kept; a save without stats is left for SaveManager's defaults.
 */
function migrateV32toV33(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  const stats = gs.stats;
  if (stats === null || typeof stats !== 'object') return { ...data, version: 33 };
  const st = stats as Record<string, unknown>;
  const totalBattlesWon = Math.max(wholeCount(gs.battlesWon), wholeCount(st.totalBattlesWon));
  return { ...data, version: 33, gameState: { ...gs, stats: { ...st, totalBattlesWon } } as unknown as GameState };
}

/** The phase order when v34 was added, frozen so a later change can't rewrite the step. */
const V34_PHASE_ORDER = ['egg_laying', 'colony', 'combat', 'expansion', 'space', 'transcendence'] as const;
const v34Before = (phase: unknown): string[] => {
  const i = V34_PHASE_ORDER.indexOf(phase as (typeof V34_PHASE_ORDER)[number]);
  return i < 0 ? [] : V34_PHASE_ORDER.slice(0, i);
};

/**
 * v33 → v34 (Story 5.6, FR32): `lifetime.phasesCompleted`, derived from what
 * the save records. Only commit moves the phase forward, so every phase before
 * the current one is completed; a seen reveal means its phase was entered, so
 * the phases before it are too; a prestige needs Lv.5 buildings that cost
 * Combat loot, so Egg Laying and Colony; the victory means every phase before
 * Transcendence. Anything the save doesn't show stays not completed. A list
 * already there is kept; a save without `lifetime` is left for the defaults.
 */
function migrateV33toV34(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  const lifetime = gs.lifetime;
  if (lifetime === null || typeof lifetime !== 'object') return { ...data, version: 34 };
  const lt = lifetime as Record<string, unknown>;
  if (Array.isArray(lt.phasesCompleted)) return { ...data, version: 34 };
  const prestige = gs.prestige as { count?: unknown } | null | undefined;
  const seen = Array.isArray(lt.revealsSeen) ? lt.revealsSeen : [];
  const implied = new Set<string>([
    ...v34Before(gs.phase),
    ...seen.flatMap(v34Before),
    ...(wholeCount(prestige?.count) > 0 ? v34Before('combat') : []),
    ...(gs.victoryAchieved === true ? v34Before('transcendence') : []),
  ]);
  const phasesCompleted = V34_PHASE_ORDER.filter((p) => implied.has(p));
  return { ...data, version: 34, gameState: { ...gs, lifetime: { ...lt, phasesCompleted } } as unknown as GameState };
}

/** Registry of migration functions keyed by source version */
/**
 * v34 → v35 (Story 9.2): DIG digs rooms. Adds `dig` (`roomsDug`, `progress`,
 * `carry`) and drops `capacityAccumulator` (the diggers' old per-capacity
 * timer, whose partial room is not carried). The nest capacity is kept as it
 * was, and digging starts at the first room's price (the old capacity came
 * from digging, the Warehouse and upgrades alike, so no room count can be read
 * from it). A save that already has the dig state keeps it.
 */
function migrateV34toV35(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  if (gs.resources === null || typeof gs.resources !== 'object') return { ...data, version: 35 };
  const { capacityAccumulator: _old, ...rest } = gs;
  if (rest.dig !== null && typeof rest.dig === 'object') return { ...data, version: 35, gameState: rest as unknown as GameState };
  return { ...data, version: 35, gameState: { ...rest, dig: { roomsDug: 0, progress: 0, carry: 0 } } as unknown as GameState };
}

/**
 * v35 → v36 (Story 9.5): auto-dig. Adds `dig.roomsByHand` (taken as the rooms
 * dug so far: before auto-dig every room a save dug since v35 was dug by hand
 * or by diggers, and counting them all only opens the card sooner) and
 * `dig.auto` (false). A save that has them keeps them.
 */
function migrateV35toV36(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  const dig = gs.dig;
  if (dig === null || typeof dig !== 'object') return { ...data, version: 36 };
  const d = dig as Record<string, unknown>;
  const roomsByHand = typeof d.roomsByHand === 'number' ? d.roomsByHand : wholeCount(d.roomsDug);
  const auto = d.auto === true;
  return { ...data, version: 36, gameState: { ...gs, dig: { ...d, roomsByHand, auto } } as unknown as GameState };
}

/**
 * v36 → v37 (Story 9.10): the resource sheet's `NEW` marks. Adds
 * `seenResources: null`, which counts everything the save has unlocked as
 * seen, so an old save opens with no NEW rows. A save that has the field keeps it.
 */
function migrateV36toV37(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  if (Array.isArray(gs.seenResources) || gs.seenResources === null) return { ...data, version: 37 };
  return { ...data, version: 37, gameState: { ...gs, seenResources: null } as unknown as GameState };
}

/**
 * v37 → v38 (Story 9.14): room jobs. Adds `roomJobs` with no job, and every
 * room the save has dug as plain and never assigned (its first job is free).
 * A save that has the field keeps it.
 */
function migrateV37toV38(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  if (gs.roomJobs !== null && typeof gs.roomJobs === 'object') return { ...data, version: 38 };
  const dig = gs.dig as { roomsDug?: unknown } | undefined;
  const dug = typeof dig?.roomsDug === 'number' && Number.isFinite(dig.roomsDug) ? Math.max(0, Math.floor(dig.roomsDug)) : 0;
  return { ...data, version: 38, gameState: { ...gs, roomJobs: { jobs: { gallery: 0 }, fresh: dug } } as unknown as GameState };
}

/**
 * v38 → v39 (Story 9.16): starvation. Adds a still starvation clock with no
 * deaths, and the Pantry room job at zero. A save that has the field keeps it.
 */
function migrateV38toV39(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  const rj = (gs.roomJobs ?? { jobs: {}, fresh: 0 }) as { jobs?: Record<string, unknown>; fresh?: unknown };
  const jobs = { ...(rj.jobs ?? {}) };
  if (typeof jobs.pantry !== 'number') jobs.pantry = 0;
  const starvation = gs.starvation !== null && typeof gs.starvation === 'object' ? gs.starvation : { ms: 0, stretchDeaths: 0, starvedWorkers: 0, starvedSoldiers: 0 };
  return { ...data, version: 39, gameState: { ...gs, roomJobs: { ...rj, jobs }, starvation } as unknown as GameState };
}

/**
 * v39 → v40 (Story 9.15): the food limit. Adds `foodLostAtLimit: 0` and the
 * Larder room job at zero. Food over the new limit is kept: only income past
 * it is lost from now on.
 */
function migrateV39toV40(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  const rj = (gs.roomJobs ?? {}) as { jobs?: Record<string, unknown>; fresh?: unknown };
  const jobs = { ...(rj.jobs ?? {}) };
  if (typeof jobs.larder !== 'number') jobs.larder = 0;
  const lost = typeof gs.foodLostAtLimit === 'number' && Number.isFinite(gs.foodLostAtLimit) ? gs.foodLostAtLimit : 0;
  return { ...data, version: 40, gameState: { ...gs, roomJobs: { ...rj, jobs }, foodLostAtLimit: lost } as unknown as GameState };
}

/** v40 → v41 (Story 9.19): sharper mandibles, at level 0. */
function migrateV40toV41(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  const dig = (gs.dig ?? {}) as Record<string, unknown>;
  const mandibles = typeof dig.mandibles === 'number' && Number.isFinite(dig.mandibles) ? Math.max(0, Math.floor(dig.mandibles)) : 0;
  return { ...data, version: 41, gameState: { ...gs, dig: { ...dig, mandibles } } as unknown as GameState };
}

/** v41 → v42 (Story 9.21): reinforced rooms at level 0, and the nest not yet crowded this run. */
function migrateV41toV42(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  const dig = (gs.dig ?? {}) as Record<string, unknown>;
  const reinforced = typeof dig.reinforced === 'number' && Number.isFinite(dig.reinforced) ? Math.max(0, Math.floor(dig.reinforced)) : 0;
  const crowdedThisRun = dig.crowdedThisRun === true;
  return { ...data, version: 42, gameState: { ...gs, dig: { ...dig, reinforced, crowdedThisRun } } as unknown as GameState };
}

/** v42 → v43 (Story 9.22): no finds yet this run. */
function migrateV42toV43(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  const old = (gs.finds ?? {}) as { counts?: Record<string, unknown>; last?: unknown };
  const counts: Record<string, number> = {};
  for (const k of ['seed_cache', 'stone_seam', 'nectar_pocket', 'old_root']) {
    const v = old.counts?.[k];
    counts[k] = typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
  }
  return { ...data, version: 43, gameState: { ...gs, finds: { counts, last: null } } as unknown as GameState };
}

/** v43 → v44 (Story 9.23): no intruder in the nest, none drawn yet, none this run. */
function migrateV43toV44(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  return { ...data, version: 44, gameState: { ...gs, intruder: null, nextIntruderSessionMs: null, intrusions: { arrived: 0, taken: 0 } } as unknown as GameState };
}

/** v44 → v45 (Story 9.24): no mess hall yet, and the starve order as it was (by the counts). */
function migrateV44toV45(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  const buildings = (gs.buildings ?? {}) as Record<string, unknown>;
  const starvation = (gs.starvation ?? {}) as Record<string, unknown>;
  const hall = buildings.mess_hall !== null && typeof buildings.mess_hall === 'object' ? buildings.mess_hall : { level: 0 };
  const order = starvation.order === 'soldiers_first' || starvation.order === 'workers_first' ? starvation.order : 'as_they_come';
  return { ...data, version: 45, gameState: { ...gs, buildings: { ...buildings, mess_hall: hall }, starvation: { ...starvation, order } } as unknown as GameState };
}

/**
 * v45 → v46 (Story 9.25): the first-time lines already passed are marked seen,
 * read from the save's own counts (rooms dug, finds, battles, deaths,
 * intruders, room jobs) and from Colony being behind it, so a current player
 * is not taught what they already know. The ids are frozen here.
 */
function migrateV45toV46(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  const n = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  const obj = (v: unknown): Record<string, unknown> => (v !== null && typeof v === 'object' ? (v as Record<string, unknown>) : {});
  const dig = obj(gs.dig);
  const lifetime = obj(gs.lifetime);
  const completed = Array.isArray(lifetime.phasesCompleted) ? (lifetime.phasesCompleted as unknown[]) : [];
  const order = ['egg_laying', 'colony', 'combat', 'expansion', 'space', 'transcendence'];
  const pastColony = order.indexOf(String(gs.phase)) > order.indexOf('colony') || completed.includes('colony');
  const sum = (v: unknown): number => Object.values(obj(v)).reduce<number>((a, x) => a + n(x), 0);
  const starved = obj(gs.starvation);
  const seen = new Set<string>(Array.isArray(lifetime.tipsSeen) ? (lifetime.tipsSeen as string[]) : []);
  const mark = (id: string, passed: boolean) => passed && seen.add(id);
  mark('first_room', n(dig.roomsDug) > 0 || pastColony);
  mark('first_find', sum(obj(gs.finds).counts) > 0);
  mark('nest_full', pastColony);
  mark('crowded', pastColony || dig.crowdedThisRun === true);
  mark('food_falling', pastColony);
  mark('food_at_limit', pastColony || n(gs.foodLostAtLimit) > 0);
  mark('first_starvation', n(starved.starvedWorkers) + n(starved.starvedSoldiers) > 0);
  mark('first_intruder', n(obj(gs.intrusions).arrived) > 0);
  mark('first_room_job', sum(obj(gs.roomJobs).jobs) > 0 || pastColony);
  mark('autodig_offered', dig.auto === true || pastColony);
  mark('first_battle_won', n(gs.battlesWon) > 0);
  mark('first_battle_lost', n(gs.battlesLost) > 0);
  return { ...data, version: 46, gameState: { ...gs, lifetime: { ...lifetime, tipsSeen: [...seen] } } as unknown as GameState };
}

/**
 * v46 → v47 (Story 6.2): `territory.ownedTiles` becomes the claimed count of
 * the map (expeditions used to bump it on their own). The home tile itself
 * is settled by the tick once the map is drawn, for any save in Expansion.
 */
function migrateV46toV47(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  const tiles = Array.isArray(gs.mapTiles) ? (gs.mapTiles as { claimed?: unknown }[]) : [];
  const territory = (gs.territory ?? {}) as Record<string, unknown>;
  const ownedTiles = tiles.filter((t) => t && t.claimed === true).length;
  return { ...data, version: 47, gameState: { ...gs, territory: { ...territory, ownedTiles } } as unknown as GameState };
}

/**
 * v47 → v48 (Story 6.3): outposts. Every map tile gets `posted: 0`; no
 * worker was posted before, so the free pool is unchanged.
 */
function migrateV47toV48(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  // A partial save with no map keeps none: the load's deep merge fills in the default map.
  if (!Array.isArray(gs.mapTiles)) return { ...data, version: 48 };
  const mapTiles = (gs.mapTiles as Record<string, unknown>[]).map((t) => ({ ...t, posted: 0 }));
  return { ...data, version: 48, gameState: { ...gs, mapTiles } as unknown as GameState };
}

/**
 * v48 → v49 (Story 6.5): an expedition goes to a tile. Each one in flight
 * gets a target: the first hidden tile next to the claimed land (map order),
 * else the first unclaimed tile, else home. Its `destination` name stays for
 * the log; its clock and risk are unchanged.
 */
function migrateV48toV49(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  if (!Array.isArray(gs.expeditions) || gs.expeditions.length === 0) return { ...data, version: 49 };
  type T = { x?: number; y?: number; discovered?: boolean; claimed?: boolean };
  const tiles: T[] = Array.isArray(gs.mapTiles) ? (gs.mapTiles as T[]) : [];
  const home = 3 * 8 + 3;
  const claimed = tiles.filter((t) => t && t.claimed);
  const touches = (t: T) => claimed.some((c) => Math.max(Math.abs((c.x ?? 0) - (t.x ?? 0)), Math.abs((c.y ?? 0) - (t.y ?? 0))) === 1);
  let target = tiles.findIndex((t) => t && !t.discovered && !t.claimed && touches(t));
  if (target < 0) target = tiles.findIndex((t) => t && !t.claimed);
  if (target < 0) target = home;
  const expeditions = (gs.expeditions as Record<string, unknown>[]).map((e) => (typeof e.target === 'number' ? e : { ...e, target }));
  return { ...data, version: 49, gameState: { ...gs, expeditions } as unknown as GameState };
}

/**
 * v49 → v50 (Story 6.6): enemy nests. `nestsTaken` starts at 0. A save whose
 * map is drawn gets its rival queen's nest placed now, with the rule the map
 * draw uses (`placeRivalNest`); one whose map isn't drawn yet gets it with
 * the map. A partial save with no map keeps none.
 */
function migrateV49toV50(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  const out: Record<string, unknown> = { ...gs, nestsTaken: typeof gs.nestsTaken === 'number' ? gs.nestsTaken : 0 };
  const tiles = Array.isArray(gs.mapTiles) ? (gs.mapTiles as Tile[]) : null;
  const drawn = tiles !== null && tiles.length === MapSystem.GRID_SIZE ** 2 && !tiles.every((t) => t.type === TileType.EMPTY && !t.discovered);
  if (typeof gs.rivalNest !== 'number') {
    if (drawn) {
      const rival = placeRivalNest(tiles!);
      out.mapTiles = rival.tiles;
      out.rivalNest = rival.index;
    } else {
      out.rivalNest = null;
    }
  }
  return { ...data, version: 50, gameState: out as unknown as GameState };
}

/**
 * v50 → v51 (Story 6.7): Expansion's buildings (Waystation, Trail Network,
 * Watchtower, Granary) arrive at level 0. A level already in the save stays.
 */
function migrateV50toV51(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  if (gs.buildings === null || typeof gs.buildings !== 'object') return { ...data, version: 51 };
  const buildings = { ...(gs.buildings as Record<string, unknown>) };
  for (const id of ['waystation', 'trail_network', 'watchtower', 'granary']) {
    const b = buildings[id] as { level?: unknown } | undefined;
    if (!b || typeof b.level !== 'number') buildings[id] = { level: 0 };
  }
  return { ...data, version: 51, gameState: { ...gs, buildings } as unknown as GameState };
}

/**
 * v51 → v52 (Story 6.9, decision #65): the victory moved from Transcendence to
 * Expansion's goal. A save in Space or later passed Expansion, so it has won:
 * its victory is recorded (no ending replays: that is Story 6.10's flag). A
 * save that won through Transcendence keeps its victory. Earlier phases are
 * left as they are.
 */
function migrateV51toV52(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  const order = ['egg_laying', 'colony', 'combat', 'expansion', 'space', 'transcendence'];
  const past = order.indexOf(String(gs.phase)) >= order.indexOf('space');
  if (!past || gs.victoryAchieved === true) return { ...data, version: 52 };
  return { ...data, version: 52, gameState: { ...gs, victoryAchieved: true } as unknown as GameState };
}

/**
 * v52 → v53 (Story 6.10): the ending plays once. A save that has already won
 * (its victory recorded, v52 included) has had its ending: `endingSeen` is
 * true, so it never replays; any other save has not seen it yet.
 */
function migrateV52toV53(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  const lifetime = (gs.lifetime !== null && typeof gs.lifetime === 'object' ? gs.lifetime : {}) as Record<string, unknown>;
  if (typeof lifetime.endingSeen === 'boolean') return { ...data, version: 53 };
  return { ...data, version: 53, gameState: { ...gs, lifetime: { ...lifetime, endingSeen: gs.victoryAchieved === true } } as unknown as GameState };
}

/**
 * v53 → v54 (Story 7.2, decision #89): one fleet. The legacy fleet
 * (`spaceships`, which no UI drove) is removed; a mission still in flight
 * comes home as whole loot (`spaceBalance.legacyRefund` per ship level), and
 * the colony ship's level is brought down to the fleet's top level.
 */
function migrateV53toV54(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  const { spaceships, ...rest } = gs;
  const ships = Array.isArray(spaceships) ? (spaceships as { status?: unknown; level?: unknown }[]) : [];
  const flying = ships.filter((s) => s && (s.status === 'exploring' || s.status === 'returning'));
  const levels = flying.reduce((n, s) => n + Math.max(1, Math.floor(Number(s.level) || 1)), 0);
  const res = (rest.resources !== null && typeof rest.resources === 'object' ? rest.resources : {}) as Record<string, number>;
  const refund = spaceBalance.legacyRefund;
  const resources = levels > 0
    ? {
        ...res,
        voidCrystals: Math.floor((res.voidCrystals ?? 0) + refund.voidCrystals * levels),
        antimatter: Math.floor((res.antimatter ?? 0) + refund.antimatter * levels),
        darkMatter: Math.floor((res.darkMatter ?? 0) + refund.darkMatter * levels),
      }
    : rest.resources;
  const ship = rest.spaceship as { level?: number } | undefined;
  const spaceship = ship && typeof ship.level === 'number' && ship.level > MAX_SHIP_LEVEL ? { ...ship, level: MAX_SHIP_LEVEL } : rest.spaceship;
  const next: Record<string, unknown> = { ...rest };
  if (resources !== undefined) next.resources = resources;
  if (spaceship !== undefined) next.spaceship = spaceship;
  return { ...data, version: 54, gameState: next as unknown as GameState };
}

/** v54 → v55 (Story 7.3): the planets explored, for the star map's `explored` state; an old save has explored none it can name. */
function migrateV54toV55(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  const explored = Array.isArray(gs.exploredPlanets) ? gs.exploredPlanets.filter((p): p is string => typeof p === 'string') : [];
  return { ...data, version: 55, gameState: { ...gs, exploredPlanets: explored } as unknown as GameState };
}

/** v55 → v56 (Story 7.5): Space's buildings, at level 0 for a save that has none. */
function migrateV55toV56(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  if (gs.buildings === null || typeof gs.buildings !== 'object') return { ...data, version: 56 };
  const buildings = { ...(gs.buildings as Record<string, unknown>) };
  for (const id of ['observatory', 'refinery', 'shield_array', 'cryo_vault']) {
    const b = buildings[id] as { level?: unknown } | undefined;
    if (!b || typeof b.level !== 'number') buildings[id] = { level: 0 };
  }
  return { ...data, version: 56, gameState: { ...gs, buildings } as unknown as GameState };
}

/** v56 → v57 (Story 7.9, decision #91): the prestige record counts the Transcendences; an old save has none it can count. */
function migrateV56toV57(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  const p = (gs.prestige !== null && typeof gs.prestige === 'object' ? gs.prestige : {}) as Record<string, unknown>;
  const n = typeof p.transcendences === 'number' && Number.isFinite(p.transcendences) ? Math.max(0, Math.floor(p.transcendences)) : 0;
  return { ...data, version: 57, gameState: { ...gs, prestige: { ...p, transcendences: n } } as unknown as GameState };
}

/** v57 → v58 (Story 10.2, ADR 0053): the foray pool, full and with none out, and its id counter. */
function migrateV57toV58(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  const ids = (gs.nextIds !== null && typeof gs.nextIds === 'object' ? gs.nextIds : {}) as Record<string, unknown>;
  const foray = typeof ids.foray === 'number' && Number.isFinite(ids.foray) ? Math.max(1, Math.floor(ids.foray)) : 1;
  return {
    ...data,
    version: 58,
    gameState: { ...gs, forays: { charges: forayBalance.maxCharges, refillMs: 0, out: null }, nextIds: { ...ids, foray } } as unknown as GameState,
  };
}

/** v58 → v59 (Story 11.2, decision #104): every tile's survey points, none for an old save; the fog stays where it was. */
function migrateV58toV59(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  if (!Array.isArray(gs.mapTiles)) return { ...data, version: 59 };
  const mapTiles = (gs.mapTiles as unknown[]).map((raw) => {
    if (raw === null || typeof raw !== 'object') return raw;
    const t = raw as Record<string, unknown>;
    return { ...t, surveyed: typeof t.surveyed === 'number' && Number.isFinite(t.surveyed) ? Math.max(0, Math.floor(t.surveyed)) : 0 };
  });
  return { ...data, version: 59, gameState: { ...gs, mapTiles } as unknown as GameState };
}

/** v59 → v60 (Story 11.5): an intruder in the nest gets a ready chase (no cooldown running). */
function migrateV59toV60(data: SaveData): SaveData {
  const gs = data.gameState as unknown as Record<string, unknown>;
  const i = gs.intruder;
  if (i === null || typeof i !== 'object') return { ...data, version: 60 };
  const old = i as Record<string, unknown>;
  const chaseMs = typeof old.chaseMs === 'number' && Number.isFinite(old.chaseMs) ? Math.min(intruderBalance.chaseCooldownMs, Math.max(0, old.chaseMs)) : 0;
  return { ...data, version: 60, gameState: { ...gs, intruder: { ...old, chaseMs } } as unknown as GameState };
}

const MIGRATIONS: Record<number, (data: SaveData) => SaveData> = {
  1: migrateV1toV2,
  2: migrateV2toV3,
  3: migrateV3toV4,
  4: migrateV4toV5,
  5: migrateV5toV6,
  6: migrateV6toV7,
  7: migrateV7toV8,
  8: migrateV8toV9,
  9: migrateV9toV10,
  10: migrateV10toV11,
  11: migrateV11toV12,
  12: migrateV12toV13,
  13: migrateV13toV14,
  14: migrateV14toV15,
  15: migrateV15toV16,
  16: migrateV16toV17,
  17: migrateV17toV18,
  18: migrateV18toV19,
  19: migrateV19toV20,
  20: migrateV20toV21,
  21: migrateV21toV22,
  22: migrateV22toV23,
  23: migrateV23toV24,
  24: migrateV24toV25,
  25: migrateV25toV26,
  26: migrateV26toV27,
  27: migrateV27toV28,
  28: migrateV28toV29,
  29: migrateV29toV30,
  30: migrateV30toV31,
  31: migrateV31toV32,
  32: migrateV32toV33,
  33: migrateV33toV34,
  34: migrateV34toV35,
  35: migrateV35toV36,
  36: migrateV36toV37,
  37: migrateV37toV38,
  38: migrateV38toV39,
  39: migrateV39toV40,
  40: migrateV40toV41,
  41: migrateV41toV42,
  42: migrateV42toV43,
  43: migrateV43toV44,
  44: migrateV44toV45,
  45: migrateV45toV46,
  46: migrateV46toV47,
  47: migrateV47toV48,
  48: migrateV48toV49,
  49: migrateV49toV50,
  50: migrateV50toV51,
  51: migrateV51toV52,
  52: migrateV52toV53,
  53: migrateV53toV54,
  54: migrateV54toV55,
  55: migrateV55toV56,
  56: migrateV56toV57,
  57: migrateV57toV58,
  58: migrateV58toV59,
  59: migrateV59toV60,
};

/**
 * Migrate save data from one version to another by chaining version steps.
 * Returns unchanged data if from >= to or no migrations defined.
 */
export function migrateSave(
  data: SaveData,
  from: number,
  to: number,
): SaveData {
  if (from >= to) return data;

  let current = data;
  for (let v = from; v < to; v++) {
    const migrateFn = MIGRATIONS[v];
    if (migrateFn) {
      current = migrateFn(current);
    }
  }
  return current;
}
