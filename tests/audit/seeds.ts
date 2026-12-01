/**
 * Story 12.1 (#637): one "mid-phase rich" seed per phase for `pnpm ux:audit`
 * (`ux-audit-2026-12-01.md` § Method): disabled controls with reasons, a full
 * nest, the automation rows shown. They are partial saves: `SaveManager.load()`
 * migrates them and deep-merges them onto `createInitialState()` (CLAUDE.md →
 * Testing gotchas), and each sits in its phase with that phase's reveal seen.
 */
type Seed = Record<string, unknown>;

export const PHASES = ['egg_laying', 'colony', 'combat', 'expansion', 'space', 'transcendence'] as const;
export type AuditPhase = (typeof PHASES)[number];

function map({ claimed = [] as string[], discovered = [] as string[], types = {} as Record<string, string>, posted = {} as Record<string, number> } = {}): Seed[] {
  const tiles: Seed[] = [];
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const k = `${x},${y}`;
    tiles.push({
      x, y,
      type: types[k] ?? 'empty',
      discovered: discovered.includes(k) || claimed.includes(k),
      claimed: claimed.includes(k),
      ...(posted[k] ? { posted: posted[k] } : {}),
    });
  }
  return tiles;
}

const lifetime = (upTo: AuditPhase): Seed => ({
  revealsSeen: PHASES,
  phasesCompleted: PHASES.slice(0, PHASES.indexOf(upTo)),
  tipsSeen: [],
  endingSeen: false,
});

const automationAll = (on = false): Seed => ({
  performed: { lay: 999, train: 999, scout: 999, warrior: 999 },
  targets: {
    lay: { target: 120, on }, train: { target: 50, on }, scout: { target: 20, on }, warrior: { target: 20, on },
  },
  layProgress: 0,
});

// Expansion/space map: a home cluster, some forest/meadow/mountain, a rival nest far away.
const claimedTiles = ['0,0', '1,0', '0,1', '1,1', '2,0', '2,1', '0,2'];
const discoveredTiles = ['3,0', '3,1', '2,2', '1,2', '0,3', '4,4', '7,7', '5,2'];
const tileTypes: Record<string, string> = { '1,0': 'forest', '0,1': 'meadow', '2,1': 'mountain', '3,0': 'forest', '3,1': 'meadow', '2,2': 'mountain', '7,7': 'enemy_nest', '4,4': 'forest', '5,2': 'meadow' };

export const SEEDS: Record<AuditPhase, Seed> = {
  egg_laying: {
    phase: 'egg_laying',
    resources: { eggs: 4, larvae: 3, workers: 11, food: 40, nestCapacity: 18 },
    eggPipeline: { count: 4, progress: 0 },
    larvaPipeline: { count: 3, progress: 0 },
    workersAssigned: { gather: 0, forage: 0, tend: 0, dig: 0, guard: 0, researchers: 0 },
    dig: { roomsDug: 2, progress: 0, carry: 0, roomsByHand: 2, auto: false },
    automation: automationAll(true),
    stats: { totalEggsLaid: 60, totalClicks: 200, playTimeMs: 600_000, totalBattlesWon: 0 },
    lifetime: lifetime('egg_laying'),
  },
  colony: {
    phase: 'colony',
    // Full nest (workers == capacity) with larvae waiting: #491's brood label; every worker assigned: #489.
    resources: { eggs: 3, larvae: 2, workers: 100, food: 900, nestCapacity: 100, wood: 120, stone: 40, nectar: 10 },
    eggPipeline: { count: 3, progress: 0 },
    larvaPipeline: { count: 2, progress: 0 },
    workersAssigned: { gather: 75, forage: 0, tend: 20, dig: 0, guard: 5, researchers: 0 },
    dig: { roomsDug: 5, progress: 999_999, carry: 0, roomsByHand: 5, auto: false },
    roomJobs: { jobs: { gallery: 1, pantry: 0, larder: 0 }, fresh: 0 },
    buildings: { fungus_garden: { level: 1 } },
    automation: automationAll(true),
    intruder: { kind: 'beetle', msLeft: 60_000, carry: 0, taken: 0, chaseMs: 0 },
    stats: { totalEggsLaid: 400, totalClicks: 900, playTimeMs: 3_600_000, totalBattlesWon: 0 },
    lifetime: lifetime('colony'),
  },
  combat: {
    phase: 'combat',
    resources: { eggs: 6, larvae: 4, workers: 600, food: 4000, nestCapacity: 700, wood: 800, stone: 300, nectar: 60 },
    eggPipeline: { count: 6, progress: 0 },
    larvaPipeline: { count: 4, progress: 0 },
    workersAssigned: { gather: 300, forage: 50, tend: 80, dig: 60, guard: 40, researchers: 0 },
    soldiers: { scouts: 4, warriors: 2, totalKilled: 3 },
    buildings: { barracks: { level: 2, count: 1 }, walls: { level: 1 }, warehouse: { level: 2 }, fungus_garden: { level: 2 }, tunnels: { level: 1 }, chitin_armory: { level: 1 } },
    combatSoldiers: 12,
    soldierPipeline: { count: 3, progress: 0 },
    combatResources: { chitin: 14, silk: 9, venom: 3 },
    battlesWon: 12, battlesLost: 3,
    nextEnemy: 'scorpion',
    dig: { roomsDug: 12, progress: 0, carry: 0, roomsByHand: 12, auto: false },
    roomJobs: { jobs: { gallery: 2, pantry: 1, larder: 1 }, fresh: 0 },
    automation: automationAll(true),
    intruder: { kind: 'beetle', msLeft: 60_000, carry: 0, taken: 0, chaseMs: 0 },
    stats: { totalEggsLaid: 3000, totalClicks: 2500, playTimeMs: 20 * 3_600_000, totalBattlesWon: 12 },
    lifetime: lifetime('combat'),
  },
  expansion: {
    phase: 'expansion',
    resources: { eggs: 10, larvae: 6, workers: 2500, food: 60_000, nestCapacity: 2600, wood: 9000, stone: 4000, nectar: 900, surveyData: 30 },
    eggPipeline: { count: 10, progress: 0 },
    larvaPipeline: { count: 6, progress: 0 },
    workersAssigned: { gather: 1200, forage: 300, tend: 300, dig: 200, guard: 200, researchers: 0 },
    soldiers: { scouts: 12, warriors: 8, totalKilled: 20 },
    buildings: { barracks: { level: 3, count: 1 }, walls: { level: 2 }, warehouse: { level: 3 }, fungus_garden: { level: 3 }, tunnels: { level: 2 }, chitin_armory: { level: 2 }, silk_weaving: { level: 1 }, waystation: { level: 1 } },
    combatSoldiers: 40,
    combatResources: { chitin: 60, silk: 40, venom: 20 },
    battlesWon: 45, battlesLost: 6,
    mapTiles: map({ claimed: claimedTiles, discovered: discoveredTiles, types: tileTypes, posted: { '1,0': 10 } }),
    territory: { ownedTiles: claimedTiles.length, bonuses: {} },
    rivalNest: 63,
    dig: { roomsDug: 20, progress: 0, carry: 0, roomsByHand: 20, auto: true },
    automation: automationAll(true),
    stats: { totalEggsLaid: 20000, totalClicks: 6000, playTimeMs: 8 * 24 * 3_600_000, totalBattlesWon: 45 },
    lifetime: lifetime('expansion'),
  },
  space: {
    phase: 'space',
    victoryAchieved: true,
    resources: { eggs: 10, larvae: 6, workers: 6000, food: 200_000, nestCapacity: 7000, wood: 30_000, stone: 20_000, nectar: 5000, voidCrystals: 900, antimatter: 120, darkMatter: 40, surveyData: 80 },
    eggPipeline: { count: 10, progress: 0 },
    larvaPipeline: { count: 6, progress: 0 },
    workersAssigned: { gather: 3000, forage: 600, tend: 800, dig: 400, guard: 400, researchers: 200 },
    soldiers: { scouts: 20, warriors: 15, totalKilled: 40 },
    buildings: { barracks: { level: 3, count: 1 }, walls: { level: 3 }, warehouse: { level: 4 }, fungus_garden: { level: 3 }, tunnels: { level: 3 }, chitin_armory: { level: 2 }, silk_weaving: { level: 2 }, observatory: { level: 1 }, refinery: { level: 1 } },
    combatSoldiers: 60,
    battlesWon: 70, battlesLost: 8,
    nextEnemy: 'scorpion',
    mapTiles: map({ claimed: [...claimedTiles, ...discoveredTiles], discovered: [], types: tileTypes, posted: { '1,0': 10 } }),
    territory: { ownedTiles: claimedTiles.length + discoveredTiles.length, bonuses: {} },
    rivalNest: 63,
    spaceship: { level: 1, fuel: 60, maxFuel: 100 },
    discoveredPlanets: ['MARS', 'SATURN'],
    exploredPlanets: ['SATURN'],
    dig: { roomsDug: 30, progress: 0, carry: 0, roomsByHand: 30, auto: true },
    automation: automationAll(true),
    stats: { totalEggsLaid: 60000, totalClicks: 9000, playTimeMs: 14 * 24 * 3_600_000, totalBattlesWon: 70 },
    lifetime: lifetime('space'),
  },
  transcendence: {
    phase: 'transcendence',
    victoryAchieved: true,
    resources: { eggs: 10, larvae: 6, workers: 9000, food: 400_000, nestCapacity: 10000, wood: 60_000, stone: 40_000, nectar: 9000, voidCrystals: 8000, antimatter: 1500, darkMatter: 600, surveyData: 100 },
    eggPipeline: { count: 10, progress: 0 },
    larvaPipeline: { count: 6, progress: 0 },
    workersAssigned: { gather: 4000, forage: 1000, tend: 1500, dig: 800, guard: 700, researchers: 1000 },
    soldiers: { scouts: 50, warriors: 30, totalKilled: 80 },
    buildings: { barracks: { level: 3, count: 1 }, walls: { level: 3 }, warehouse: { level: 4 }, fungus_garden: { level: 3 }, tunnels: { level: 3 }, observatory: { level: 2 }, refinery: { level: 2 }, shield_array: { level: 1 } },
    combatSoldiers: 80,
    battlesWon: 90, battlesLost: 9,
    mapTiles: map({ claimed: [...claimedTiles, ...discoveredTiles], types: tileTypes }),
    territory: { ownedTiles: 15, bonuses: {} },
    rivalNest: 63,
    spaceship: { level: 3, fuel: 80, maxFuel: 200 },
    discoveredPlanets: ['MARS', 'SATURN', 'JUPITER'],
    exploredPlanets: ['SATURN', 'MARS'],
    entropy: 35,
    prestige: { count: 1, legacyPoints: 40, lifetimeLpEarned: 60, transcendences: 0, totalFoodProduced: 1e7, totalWoodProduced: 1e6, totalStoneProduced: 1e6, totalNectarProduced: 1e5 },
    dig: { roomsDug: 40, progress: 0, carry: 0, roomsByHand: 40, auto: true },
    automation: automationAll(true),
    stats: { totalEggsLaid: 90000, totalClicks: 12000, playTimeMs: 20 * 24 * 3_600_000, totalBattlesWon: 90 },
    lifetime: lifetime('transcendence'),
  },
};

// Variants for one-off views.
export const VARIANTS: Record<string, Seed> = {
  colony_decision: {
    ...SEEDS.colony,
    intruder: null,
    decision: { open: { id: 'beetle_sighting', remainingMs: 25_000, openedAtSessionMs: 0, roll: 0.99 }, nextSpawnSessionMs: 0 },
  },
};
