/**
 * What digging can turn up (Story 9.22, FR68): the find kinds and their lines.
 * The amounts and odds are in `data/balance/finds.ts`. Never a combat drop:
 * silk, chitin and venom stay battle-only (GDD *Level Progression*).
 */
export const FIND_KINDS = ['seed_cache', 'stone_seam', 'nectar_pocket', 'old_root'] as const;
export type FindKind = (typeof FIND_KINDS)[number];

/** One find (Story 9.22): its kind, its whole amount, and the room (from 0) that turned it up. */
export interface Find {
  readonly kind: FindKind;
  readonly amount: number;
  readonly room: number;
  /** A food find that met a full store (Story 9.15): its food was lost. */
  readonly lost?: boolean;
}

/** Each kind's name (in its line) and the resource it gives, as the line names it. */
export const FIND_COPY: Readonly<Record<FindKind, { readonly name: string; readonly resource: string }>> = {
  seed_cache: { name: 'A SEED CACHE', resource: 'FOOD' },
  stone_seam: { name: 'A STONE SEAM', resource: 'STONE' },
  nectar_pocket: { name: 'A NECTAR POCKET', resource: 'NECTAR' },
  old_root: { name: 'AN OLD ROOT', resource: 'WOOD' },
};

/** The event line for a find: `THE DIGGERS FOUND A SEED CACHE. +40 FOOD.` */
export function findLine(kind: FindKind, amount: number, lost = false): string {
  const c = FIND_COPY[kind];
  return lost ? `THE DIGGERS FOUND ${c.name}. THE STORE IS FULL.` : `THE DIGGERS FOUND ${c.name}. +${amount} ${c.resource}.`;
}

/** The return summary's line for the finds of an absence. */
export function findsAwayLine(n: number): string {
  return n === 1 ? '1 FIND WHILE YOU WERE AWAY.' : `${n} FINDS WHILE YOU WERE AWAY.`;
}
