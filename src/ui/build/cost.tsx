import { selectCombatResources, selectResources } from '../../state/selectors';
import { formatFull } from '../../utils/format';
import type { Shortfall } from '../primitives/Card';
import { Abbr, Sep } from '../primitives/Deco';
import { RESOURCE_BY_ID, type ResourceId } from '../shell/resourceCatalog';
import { needsMore } from '../../data/content/refusals';

/** A resource's glyph inline in text: drawn for the eye, its full name for a screen reader (`400 [drop]` reads "400 Food"). */
export function ResourceGlyph({ id }: { id: ResourceId }) {
  const def = RESOURCE_BY_ID[id];
  return <Abbr shown={<def.glyph />} full={def.name} />;
}

/** A price: resource id → amount (zero and unknown entries are skipped). */
export type Price = { readonly [resource: string]: number | undefined } | object;

/** The priced resources, in the order the price lists them. */
export function priceEntries(price: Price): [ResourceId, number][] {
  const out: [ResourceId, number][] = [];
  for (const [id, amount] of Object.entries(price) as [string, number | undefined][]) {
    if (amount === undefined || !(amount > 0) || !(id in RESOURCE_BY_ID)) continue;
    out.push([id as ResourceId, amount]);
  }
  return out;
}

/** The player's stock of a resource (a component reading it re-renders on that slice). */
export function stockOf(id: ResourceId): number {
  const def = RESOURCE_BY_ID[id];
  const store = def.store === 'combatResources' ? selectCombatResources.value : selectResources.value;
  return (store as unknown as Record<string, number>)[id] ?? 0;
}

/** Every resource short of the price, by name and whole amount (Story 12.3: `needs 60 more food`). */
export function missingOf(price: Price): { resource: string; amount: number }[] {
  const out: { resource: string; amount: number }[] = [];
  for (const [id, need] of priceEntries(price)) {
    const short = Math.ceil(need - stockOf(id));
    if (short > 0) out.push({ resource: RESOURCE_BY_ID[id].name.toLowerCase(), amount: short });
  }
  return out;
}

/** A price the player can't pay yet, as a reason: `needs 60 more food · 3 more wood`. */
export const cantAfford = (price: Price): string => needsMore(missingOf(price));

/** The first resource short of the price, as the Card's shortfall (`needs 60 more [stone]`), or null. */
export function shortfallOf(price: Price): Shortfall | null {
  for (const [id, need] of priceEntries(price)) {
    const short = Math.ceil(need - stockOf(id));
    if (short > 0) return { amount: short, glyph: <ResourceGlyph id={id} /> };
  }
  return null;
}

/** `400 [food] · 40 [wood]`: whole amounts with inline glyphs. */
export function PriceText({ price, sign = '' }: { price: Price; sign?: string }) {
  const entries = priceEntries(price);
  return (
    <>
      {entries.map(([id, amount], i) => (
        <span key={id} data-price={id}>
          {i > 0 ? <Sep /> : ''}
          {sign}
          {formatFull(Math.floor(amount))} <ResourceGlyph id={id} />
        </span>
      ))}
    </>
  );
}
