import { Phase } from '../../phases/phases';
import { NARRATIVE_BEATS } from './narrative';

/**
 * The colony's lines (Story 1.33, UX-DR42; EXPERIENCE.md "Voice and Tone"):
 * every event line the chronicle writes, in one place. The phase story beats
 * (entry and near-goal, Story 4.9) are in `./narrative.ts`.
 *
 * The colony speaks in short, present-tense, upper-case terminal lines that
 * end with a full stop. No exclamation marks, no emoji, and no line names a
 * phase before `from`, the first phase it can be written in.
 * `tests/arch/voice.test.ts` checks every entry.
 *
 * `{name}` is a placeholder; `colonyLine()` fills it (upper case).
 */
export interface ColonyLine {
  readonly text: string;
  /** The first phase this line can be written in. */
  readonly from: Phase;
}

const lines = {
  // A new chronicle opens with the first phase's entry beat; a prestige with its own line (EXPERIENCE.md Flow 7).
  opening: NARRATIVE_BEATS[Phase.EGG_LAYING].entry,
  prestige: { text: 'A QUEEN, AGAIN.', from: Phase.EGG_LAYING },

  // One-time beats.
  first_egg: { text: 'THE FIRST EGG. SMALL, WHITE, WHOLE.', from: Phase.EGG_LAYING },
  first_worker: { text: 'THE FIRST WORKER STIRS.', from: Phase.EGG_LAYING },
  tenth_worker: { text: 'TEN WORKERS. THE NEST HUMS.', from: Phase.EGG_LAYING },
  first_soldier: { text: 'THE FIRST SOLDIER STANDS READY.', from: Phase.COMBAT },
  first_weapon: { text: 'SOLDIER MANDIBLES ARE HONED SHARP.', from: Phase.COMBAT },
  first_armor: { text: 'CHITIN PLATES COVER THE SOLDIERS.', from: Phase.COMBAT },

  // Entering a later phase: the log line, then the narrative beat. The MVP phases write their
  // entry beat instead (`./narrative.ts`, Story 4.9).
  phase_expansion: { text: 'THE WORLD BEYOND THE NEST OPENS.', from: Phase.EXPANSION },
  phase_space: { text: 'THE SWARM LOOKS TO THE STARS.', from: Phase.SPACE },
  enter_expansion: { text: 'THE NEST HOLDS. THE SWARM PUSHES OUTWARD.', from: Phase.EXPANSION },
  enter_space: { text: 'ROCKETS CLIMB. THE SWARM LEAVES THE GROUND.', from: Phase.SPACE },
  enter_transcendence: { text: 'SPACE, TIME AND MATTER DISSOLVE. THE SWARM TRANSCENDS.', from: Phase.TRANSCENDENCE },

  // A panel opens (once per run).
  panel_soldier: { text: 'SOLDIERS CAN TRAIN NOW.', from: Phase.COMBAT },
  panel_building: { text: 'BUILDINGS CAN RISE NOW.', from: Phase.COLONY },
  panel_expedition: { text: 'EXPEDITIONS CAN LEAVE NOW.', from: Phase.EXPANSION },
  panel_spaceship: { text: 'A SHIP CAN BE BUILT NOW.', from: Phase.SPACE },

  // Battles.
  enemy_scouted: { text: 'SCOUTS SPOT A {enemy} NEAR THE NEST.', from: Phase.COMBAT },
  battle_engage: { text: 'THE SOLDIERS MARCH ON THE {enemy}.', from: Phase.COMBAT },
  battle_over: { text: 'THE BATTLE ENDS.', from: Phase.COMBAT },
  battle_no_soldiers: { text: 'NO SOLDIERS TO SEND.', from: Phase.COMBAT },
  battle_victory: { text: '{soldiers} SOLDIERS BEAT THE {enemy}. {lost} FALL. +{food} FOOD.', from: Phase.COMBAT },
  battle_venom: { text: 'VENOM DEALS {damage} DAMAGE.', from: Phase.COMBAT },
  battle_salvage: { text: 'THE SWARM SALVAGES {loot} FROM THE {enemy}.', from: Phase.COMBAT },
  battle_defeat: { text: 'THE {enemy} KILLS ALL {soldiers} SOLDIERS.', from: Phase.COMBAT },
  battle_midden: { text: 'THE MIDDEN TAKES {fallen} FALLEN. +{chitin} CHITIN.', from: Phase.COMBAT },
  battle_draw: { text: 'THE {enemy} RETREATS. {lost} SOLDIERS FALL.', from: Phase.COMBAT },
  // The battle summary's cause line (Story 4.3, UX-DR25); words in `battleCauses.ts`.
  cause_trait_beat: { text: '{their} {beat} YOUR {upgrade}.', from: Phase.COMBAT },
  cause_equipment_gap: { text: 'YOUR {upgrade} FELL SHORT.', from: Phase.COMBAT },
  cause_outnumbered: { text: 'TOO FEW SOLDIERS TO FINISH THEM.', from: Phase.COMBAT },
  cause_trait_countered: { text: 'YOUR {upgrade} BROKE {their}.', from: Phase.COMBAT },
  cause_outfought: { text: 'THE ARMY OUTFOUGHT THEM.', from: Phase.COMBAT },

  // The offline summary's warn lines (Story 2.9, UX-DR24); shown in any phase.
  offline_starved: { text: 'UPKEEP OUTRAN FOOD FOR {time}.', from: Phase.EGG_LAYING },
  offline_cap: { text: 'THE NEST STOPPED GROWING AFTER {cap}.', from: Phase.EGG_LAYING },
  // Story 9.16: the food ran out while away, and some ants starved (never more than the offline share).
  offline_starved_lost_already: { text: 'NO FOOD WHEN YOU LEFT. {n} WORKERS LOST (NO MORE THAN {share}%).', from: Phase.EGG_LAYING },
  offline_starved_lost: { text: 'FOOD RAN OUT {time} AFTER YOU LEFT. {n} WORKERS LOST (NO MORE THAN {share}%).', from: Phase.EGG_LAYING },
  // Story 9.15: the food store filled while the player was away.
  offline_food_limit: { text: 'FOOD STOPPED AT THE LIMIT {time} AFTER YOU LEFT.', from: Phase.EGG_LAYING },
  offline_food_limit_already: { text: 'THE FOOD STORE IS FULL. WHAT THE GATHERERS BRING IS LOST.', from: Phase.EGG_LAYING },

  // LOG → LEGACY: what prestige still needs (Story 5.1, FR28). Lifetime totals count every run.
  prestige_waits: { text: 'THE NEXT QUEEN WAITS ON THE SWARM.', from: Phase.COLONY },
  prestige_needs_building: { text: '{building} AT LEVEL {level}. LEVEL {target} IS NEEDED.', from: Phase.COLONY },
  prestige_needs_produced: { text: '{current} OF {target} {resource} GATHERED ACROSS ALL QUEENS.', from: Phase.COLONY },

  // Expeditions, buildings, the stars.
  expedition_launch: { text: 'AN EXPEDITION LEAVES FOR {destination}: {party}.', from: Phase.EXPANSION },
  foray_space: { text: 'THE CREW COMES BACK FROM ORBIT OVER {destination} WITH {loot}.', from: Phase.SPACE },
  foray_space_short: { text: 'THE CREW COMES BACK FROM ORBIT OVER {destination} SHORT {lost} WITH {loot}.', from: Phase.SPACE },
  foray_back: { text: 'THE FORAY COMES HOME TO {destination} WITH {loot}.', from: Phase.EXPANSION },
  foray_short: { text: 'THE FORAY COMES HOME TO {destination} SHORT {lost} WITH {loot}.', from: Phase.EXPANSION },
  expedition_success: { text: 'THE EXPEDITION RETURNS FROM {destination} WITH {loot}. BACK: {party}.', from: Phase.EXPANSION },
  expedition_partial: { text: 'THE EXPEDITION LIMPS BACK FROM {destination} WITH {loot}. BACK: {party}.', from: Phase.EXPANSION },
  expedition_lost: { text: 'THE EXPEDITION TO {destination} DOES NOT RETURN.', from: Phase.EXPANSION },
  // Story 11.3: how far the survey of a hidden target got, or what came out of the fog (the copy is `MAP_COPY`'s, as on the peek).
  expedition_surveyed: { text: '{destination}: {survey}.', from: Phase.EXPANSION },
  expedition_found: { text: '{destination}: {found}.', from: Phase.EXPANSION },
  // Story 6.5: the return summary's one line for the parties back while away.
  offline_expeditions: { text: 'EXPEDITIONS BACK: {count}. TILES SEEN: {tiles}.', from: Phase.EXPANSION },
  building_built: { text: 'THE {building} STANDS.', from: Phase.EXPANSION },
  building_upgraded: { text: 'THE {building} REACHES LEVEL {level}.', from: Phase.EXPANSION },
  exploration_return: { text: 'SCOUTS RETURN FROM {destination} WITH {loot}.', from: Phase.SPACE },
  exploration_empty: { text: 'SCOUTS RETURN FROM {destination} WITH NOTHING.', from: Phase.SPACE },
  probe_launch: { text: 'A PROBE LEAVES FOR {destination}.', from: Phase.SPACE },
  planet_uncharted: { text: 'PLANET {name} IS UNCHARTED. {requirement}.', from: Phase.SPACE },
  planet_charted: { text: 'PLANET {name}, {type}: {yields}.', from: Phase.SPACE },
} as const satisfies Record<string, ColonyLine>;

export type ColonyLineId = keyof typeof lines;

export const COLONY_LINES: Readonly<Record<ColonyLineId, ColonyLine>> = lines;

/**
 * A colony line with its placeholders filled. Values are upper-cased, and a
 * value's own closing full stop is dropped (the line supplies one).
 */
export function colonyLine(id: ColonyLineId, values: Readonly<Record<string, string | number>> = {}): string {
  return COLONY_LINES[id].text.replace(/\{(\w+)\}/g, (_, key: string) => {
    const v = values[key];
    return v === undefined ? '' : String(v).trim().replace(/\.+$/, '').toUpperCase();
  });
}
