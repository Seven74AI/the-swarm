import type { FindKind } from '../content/finds';

/**
 * Finds (Story 9.22, FR68): each room that opens rolls once, from a stream
 * keyed by the seed, the run and the room number, so any step length (a
 * press, the diggers, catch-up) gives the same finds. With `chancePercent` a
 * room turns up one find, picked by `weight`; its amount is
 * `floor(base × (1 + perRoom × room))`, so later rooms give more. Added at
 * once (no claim, NFR14). Read by `systems/Finds.ts`; tests import these.
 */
export type FindResource = 'food' | 'stone' | 'nectar' | 'wood';

export const findBalance = {
  chancePercent: 25,
  kinds: {
    seed_cache: { resource: 'food', weight: 3, base: 60 },
    stone_seam: { resource: 'stone', weight: 3, base: 20 },
    nectar_pocket: { resource: 'nectar', weight: 2, base: 10 },
    old_root: { resource: 'wood', weight: 2, base: 30 },
  } as Readonly<Record<FindKind, { readonly resource: FindResource; readonly weight: number; readonly base: number }>>,
  /** Share of `base` each room number adds. */
  perRoom: 0.02,
  /** The whole amount a find of `kind` in room `room` (from 0) gives. */
  amount(kind: FindKind, room: number): number {
    return Math.max(1, Math.floor(this.kinds[kind].base * (1 + this.perRoom * Math.max(0, room))));
  },
} as const;
