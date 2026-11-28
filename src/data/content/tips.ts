import type { PanelId } from './tabs';

/**
 * First-time lines, the tutorial (Story 9.25, FR70): one line per new thing,
 * written once per save the first time it happens, prefixed `TIP: `, with a
 * jump to the screen that acts on it where one exists. The conditions are
 * state conditions (`systems/Tips.ts`), in this order.
 */
export const TIP_IDS = [
  'first_room',
  'first_find',
  'nest_full',
  'crowded',
  'food_falling',
  'food_at_limit',
  'first_starvation',
  'first_intruder',
  'first_room_job',
  'autodig_offered',
  'first_battle_won',
  'first_battle_lost',
] as const;
export type TipId = (typeof TIP_IDS)[number];

/** `TIP: `, not `TIP · `: the spoken tree reads a lone `·` as decoration (Story 1.32's accessibility check). */
export const TIP_PREFIX = 'TIP: ';

export const TIPS: Readonly<Record<TipId, { readonly text: string; readonly target?: PanelId }>> = {
  first_room: { text: 'A NEW ROOM. EACH ONE HOLDS MORE ANTS; EACH ONE TAKES MORE DIGGING THAN THE LAST.', target: 'phase_indicator' },
  first_find: { text: 'THE DIRT GAVE SOMETHING BACK. SOME ROOMS HOLD A FIND.' },
  nest_full: { text: 'THE NEST IS FULL. LARVAE WAIT IN THE BROOD UNTIL YOU DIG ANOTHER ROOM.', target: 'phase_indicator' },
  crowded: { text: 'TOO MANY ANTS FOR THE ROOMS: A CROWDED NEST WORKS SLOWER. DIG, OR GIVE A ROOM THE GALLERY JOB.', target: 'phase_indicator' },
  food_falling: { text: 'THE COLONY EATS MORE THAN IT GATHERS. PUT MORE WORKERS ON GATHER.', target: 'worker_assignment' },
  food_at_limit: { text: 'THE FOOD STORE IS FULL. WHAT THE GATHERERS BRING NOW IS LOST. A LARDER ROOM HOLDS MORE.', target: 'phase_indicator' },
  first_starvation: { text: 'AN ANT STARVED. THE COLONY SHRINKS UNTIL IT EATS WHAT IT GATHERS.', target: 'worker_assignment' },
  first_intruder: { text: 'SOMETHING GOT IN. WORKERS ON GUARD DRIVE INTRUDERS OUT SOONER.', target: 'worker_assignment' },
  first_room_job: { text: 'A ROOM WITH A JOB WORKS FOR THE WHOLE COLONY. YOU CAN CHANGE IT LATER, FOR STONE.', target: 'phase_indicator' },
  autodig_offered: { text: 'AUTO-DIG IS FOR SALE ON BUILD: THE DIGGERS WILL PRESS DIG FOR YOU.', target: 'building_panel' },
  first_battle_won: { text: 'A WIN. BATTLES DROP SILK, CHITIN AND VENOM: SPEND THEM ON EQUIPMENT AND MUTATIONS.', target: 'battle_panel' },
  first_battle_lost: { text: 'A LOSS COSTS SOLDIERS, NEVER THE COLONY. THE SUMMARY SAYS WHY; CHANGE WHAT IT NAMES.', target: 'battle_panel' },
};
