import type { ActionDeps } from './context';
import { commit, current, refuse, type ActionResult } from './result';
import { getEquipmentUpgradeCost } from '../systems/SoldierSystem';
import { soldierBalance } from '../data/balance/soldiers';
import { combatBalance } from '../data/balance/combat';
import { isStarving } from '../systems/ResourceSystem';
import type { BattleResult } from '../systems/BattleSystem';
import { MUTATIONS, purchaseMutation } from '../systems/MutationSystem';
import { isEnemyType } from '../data/content/enemies';
import { freeWorkers } from '../systems/Workforce';
import { recordManual } from '../systems/AutomationTargets';
import {
  SCOUT_BARRACKS_LEVEL,
  SCOUT_FOOD_COST,
  WARRIOR_BARRACKS_LEVEL,
  WARRIOR_FOOD_COST,
  getMaxScouts,
  getMaxWarriors,
  recruitScout as recruitScoutFrom,
  recruitWarrior as recruitWarriorFrom,
} from '../systems/RecruitmentSystem';

/**
 * Send free workers to soldier training (a worker with a job stays on it).
 * A starving colony trains no new soldiers (Story 4.4): checked first, so the
 * refusal names it.
 */
export function trainSoldier(deps: ActionDeps): ActionResult {
  const s = current(deps);
  const workers = combatBalance.army.workersPerSoldier;
  if (s.resources.workers < workers || freeWorkers(s) < workers) return refuse('no_free_workers');
  if (isStarving(s, deps.territorySystem.getBonuses(s))) return refuse('starving');
  if (s.resources.food < soldierBalance.costFood) return refuse('cannot_afford');
  // Each manual TRAIN counts toward automating it (Story 4.10), in the same write.
  const next = deps.soldierSystem.recruitSoldier(s);
  return commit(deps, s, next === s ? s : recordManual(next, 'train'));
}

/** Raise weapons one level (needs a Chitin Armory). */
export function upgradeWeapon(deps: ActionDeps): ActionResult {
  const s = current(deps);
  if (s.equipment.weapon >= soldierBalance.maxEquipmentLevel) return refuse('max_level');
  if ((s.buildings.chitin_armory?.level ?? 0) < 1) return refuse('locked');
  if (s.combatResources.chitin < getEquipmentUpgradeCost(s.equipment.weapon)) return refuse('cannot_afford');
  return commit(deps, s, deps.soldierSystem.upgradeWeapon(s));
}

/** Raise armour one level (needs Silk Weaving). */
export function upgradeArmor(deps: ActionDeps): ActionResult {
  const s = current(deps);
  if (s.equipment.armor >= soldierBalance.maxEquipmentLevel) return refuse('max_level');
  if ((s.buildings.silk_weaving?.level ?? 0) < 1) return refuse('locked');
  if (s.combatResources.silk < getEquipmentUpgradeCost(s.equipment.armor)) return refuse('cannot_afford');
  return commit(deps, s, deps.soldierSystem.upgradeArmor(s));
}

/**
 * Fight the enemy on the enemy card (`state.nextEnemy`, Story 4.1). A caller
 * that names the enemy it showed (`enemyType`) is refused if that is no
 * longer the next enemy (`unavailable`), so FIGHT never fights something the
 * player did not see. The result says how it went.
 */
export function fight(deps: ActionDeps, enemyType?: string): ActionResult<BattleResult> {
  const s = current(deps);
  if (s.combatSoldiers <= 0) return refuse('no_soldiers');
  if (enemyType !== undefined && !isEnemyType(enemyType)) return refuse('unknown_id');
  if (enemyType !== undefined && enemyType !== s.nextEnemy) return refuse('unavailable');
  deps.bus.emit('battle_engage', { enemyType: s.nextEnemy });
  const { newState, result } = deps.battleSystem.resolveBattle(s);
  const r = commit(deps, s, newState);
  return r.ok ? { ok: true, value: result } : r;
}

/** Buy a colony mutation (once). */
export function buyMutation(deps: ActionDeps, id: string): ActionResult {
  const s = current(deps);
  const def = MUTATIONS.find((m) => m.id === id);
  if (!def) return refuse('unknown_id');
  if (s.mutations.find((m) => m.id === id)?.purchased) return refuse('already_owned');
  if (def.prerequisite && !s.mutations.find((m) => m.id === def.prerequisite)?.purchased) return refuse('locked');
  const cr = s.combatResources;
  if (cr.chitin < def.cost.chitin || cr.silk < def.cost.silk || cr.venom < def.cost.venom) return refuse('cannot_afford');
  const r = commit(deps, s, purchaseMutation(s, id));
  if (r.ok) deps.bus.emit('mutation_purchased', { mutationId: id, name: def.name });
  return r;
}

/** Recruit a scout from the workers (needs barracks). */
export function recruitScout(deps: ActionDeps): ActionResult {
  const s = current(deps);
  if (s.buildings.barracks.level < SCOUT_BARRACKS_LEVEL) return refuse('locked');
  if (s.soldiers.scouts >= getMaxScouts(s)) return refuse('at_capacity');
  // A worker on a role or at an outpost (Story 6.3) is not free.
  if (freeWorkers(s) < 1) return refuse('no_free_workers');
  if (s.resources.food < SCOUT_FOOD_COST) return refuse('cannot_afford');
  const next = recruitScoutFrom(s);
  return commit(deps, s, next === s ? s : recordManual(next, 'scout'));
}

/** Recruit a warrior from the workers (needs barracks Lv.2). */
export function recruitWarrior(deps: ActionDeps): ActionResult {
  const s = current(deps);
  if (s.buildings.barracks.level < WARRIOR_BARRACKS_LEVEL) return refuse('locked');
  if (s.soldiers.warriors >= getMaxWarriors(s)) return refuse('at_capacity');
  // A worker on a role or at an outpost (Story 6.3) is not free.
  if (freeWorkers(s) < 1) return refuse('no_free_workers');
  if (s.resources.food < WARRIOR_FOOD_COST) return refuse('cannot_afford');
  const next = recruitWarriorFrom(s);
  return commit(deps, s, next === s ? s : recordManual(next, 'warrior'));
}

