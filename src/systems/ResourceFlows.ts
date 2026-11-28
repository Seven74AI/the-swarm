import type { GameState } from '../state/GameState';
import { itemCost, itemTarget, listItems } from './NextAction';
import { roleBalance } from '../data/balance/roles';
import { digBalance } from '../data/balance/dig';
import { soldierBalance } from '../data/balance/soldiers';
import { territoryBalance } from '../data/balance/territory';
import { TERRAIN_NAMES } from '../data/content/territory';
import { PHASE_ORDER, Phase } from '../phases/phases';
import { TileType } from '../state/GameState';

/**
 * Where a resource comes from and what spends it (Story 9.10, the resource
 * sheet's peek), from the data the systems use: the role yields, DIG's stone,
 * the soldier price, and every item on sale now priced in it. Upper case, one
 * entry each. Pure.
 */
export interface ResourceFlows {
  readonly from: readonly string[];
  readonly spentOn: readonly string[];
}

/** What brings each resource in, keyed by resource; a yield of 0 drops its entry. */
function sources(): Readonly<Record<string, readonly string[]>> {
  const yes = (n: number, text: string) => (n > 0 ? [text] : []);
  return {
    eggs: ['THE QUEEN: LAY EGG, OR THE BROOD TARGET ON AUTO'],
    larvae: ['EGGS THAT HATCH'],
    workers: ['LARVAE THAT MATURE, OR FED INTO A FREE ROOM'],
    food: [...yes(roleBalance.gatherFoodPerSec, 'GATHERERS'), ...yes(roleBalance.idleFoodPerSec, 'IDLE WORKERS')],
    wood: [...yes(roleBalance.gatherWoodPerSec, 'GATHERERS')],
    stone: [...yes(roleBalance.digStonePerSec, 'DIGGERS'), ...yes(digBalance.pointsPerStone, 'DIG PRESSES')],
    nectar: [...yes(roleBalance.forageNectarPerSec, 'FORAGERS')],
    silk: ['BATTLE LOOT'],
    chitin: ['BATTLE LOOT', 'THE MIDDEN'],
    venom: ['BATTLE LOOT'],
    voidCrystals: ['THE CONVERTER: STONE AND NECTAR', 'EXPEDITIONS'],
    antimatter: ['THE CONVERTER: VOID CRYSTALS', 'EXPEDITIONS'],
    darkMatter: ['THE CONVERTER: ANTIMATTER', 'EXPEDITIONS'],
    surveyData: ['SPACE EXPLORATIONS'],
  };
}

/** Standing spends that are not items: upkeep, the pipelines, soldiers. */
function upkeep(id: string): string[] {
  switch (id) {
    case 'food':
      return ['EATEN BY WORKERS AND SOLDIERS', ...(soldierBalance.costFood > 0 ? ['TRAINING SOLDIERS'] : [])];
    case 'eggs':
      return ['HATCHING INTO LARVAE'];
    case 'larvae':
      return ['MATURING INTO WORKERS'];
    case 'workers':
      return ['TRAINING SOLDIERS', 'RESEARCH'];
    default:
      return [];
  }
}

/** The outposts that bring a resource in (Story 6.3), from the terrain yields: `OUTPOSTS ON FOREST`. Open from Expansion on. */
function outpostSources(s: GameState, id: string): string[] {
  if (PHASE_ORDER.indexOf(s.phase as Phase) < PHASE_ORDER.indexOf(Phase.EXPANSION)) return [];
  return (Object.entries(territoryBalance.yields) as [TileType, { resource: string; perWorkerPerSec: number }][])
    .filter(([, y]) => y.resource === id && y.perWorkerPerSec > 0)
    // A taken enemy nest (Story 6.6) is named as one.
    .map(([type]) => (type === TileType.ENEMY_NEST ? 'OUTPOSTS ON TAKEN NESTS' : `OUTPOSTS ON ${TERRAIN_NAMES[type]}`));
}

export function resourceFlows(s: GameState, id: string): ResourceFlows {
  const items = listItems()
    .filter((ref) => (itemCost(s, ref)?.[id as keyof NonNullable<ReturnType<typeof itemCost>>] ?? 0) > 0)
    .map((ref) => itemTarget(s, ref));
  return { from: [...(sources()[id] ?? []), ...outpostSources(s, id)], spentOn: [...new Set([...upkeep(id), ...items])] };
}
