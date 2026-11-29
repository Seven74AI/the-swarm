/**
 * Intruders (Story 9.23, FR68): what can slip into the nest while the game is
 * open, what each takes, and the lines that tell it. Rates and stays are in
 * `data/balance/intruders.ts`.
 */
export const INTRUDER_KINDS = ['beetle', 'centipede', 'rival_scout'] as const;
export type IntruderKind = (typeof INTRUDER_KINDS)[number];

/** What an intruder takes: food from the stores, larvae from the brood, or dig points from the dig face. */
export type IntruderTarget = 'food' | 'larvae' | 'dig';

export const INTRUDER_COPY: Readonly<Record<IntruderKind, { readonly name: string; readonly where: string; readonly takes: string; readonly unit: string }>> = {
  beetle: { name: 'A BEETLE', where: 'IS IN THE STORES', takes: 'ATE', unit: 'FOOD' },
  centipede: { name: 'A CENTIPEDE', where: 'IS IN THE BROOD', takes: 'TOOK', unit: 'LARVAE' },
  rival_scout: { name: 'A RIVAL SCOUT', where: 'IS AT THE DIG FACE', takes: 'UNDID', unit: 'DIG POINTS' },
};

/** `A BEETLE IS IN THE STORES. GUARDS DRIVE IT OUT.` */
export function intruderArrivedLine(kind: IntruderKind): string {
  const c = INTRUDER_COPY[kind];
  return `${c.name} ${c.where}. GUARDS DRIVE IT OUT.`;
}

/** Story 11.5: `THE BEETLE IS CHASED OUT. +60 FOOD.` (or `THE BEETLE IS CHASED OUT.` with nothing to give). */
export function intruderChasedLine(kind: IntruderKind, reward: number, taken = 0): string {
  const c = INTRUDER_COPY[kind];
  const the = c.name.replace(/^AN? /, 'THE ');
  const harm = taken > 0 ? ` IT ${c.takes} ${taken} ${c.unit}.` : '';
  return reward > 0 ? `${the} IS CHASED OUT.${harm} +${reward} FOOD.` : `${the} IS CHASED OUT.${harm}`;
}

/** `THE BEETLE ATE 40 FOOD.` (or `… LEFT. IT TOOK NOTHING.`) */
export function intruderLeftLine(kind: IntruderKind, taken: number): string {
  const c = INTRUDER_COPY[kind];
  const the = c.name.replace(/^AN? /, 'THE ');
  return taken > 0 ? `${the} ${c.takes} ${taken} ${c.unit}.` : `${the} LEFT. IT TOOK NOTHING.`;
}
