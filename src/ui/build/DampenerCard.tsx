import { selectDampenerCard } from '../../state/selectors';
import { Button } from '../primitives/Button';
import { Card } from '../primitives/Card';
import { refusalReason } from '../../data/content/refusals';
import { PriceText, shortfallOf, cantAfford } from './cost';
import { PARTICLE_LAB_GLYPH } from './buildCatalog';

/**
 * The Entropy Dampener as a BUILD card (Story 7.4), in the Space converter
 * section: its level, how much each level slows entropy's rise, and its next
 * level's price or why not. Hooks: `[data-dampener]`, `[data-action="build-dampener"]`.
 */
export function DampenerCard({ build }: { build: () => { readonly ok: boolean } }) {
  const c = selectDampenerCard.value;
  const top = c.cost === null;
  return (
    <div class="build-item" data-dampener="">
      <Card
        id="entropy_dampener"
        glyph={PARTICLE_LAB_GLYPH}
        title="ENTROPY DAMPENER"
        level={top ? `LV.${c.level} · TOP LEVEL` : `LV.${c.level} → ${c.level + 1}`}
        effect={`EACH LEVEL SLOWS ENTROPY'S RISE BY ${c.slowsPercent}%`}
        cost={c.cost ? <PriceText price={c.cost} /> : undefined}
        affordable={c.refusal === null}
        shortfall={c.cost ? (shortfallOf(c.cost) ?? undefined) : undefined}
        action={
          top ? null : (
            <Button
              variant="secondary"
              verb={c.level === 0 ? 'BUILD' : 'UPGRADE'}
              target="DAMPENER"
              disabled={c.refusal === 'cannot_afford' && c.cost ? cantAfford(c.cost) : refusalReason(c.refusal)}
              onPress={build}
              data-action="build-dampener"
            />
          )
        }
      />
    </div>
  );
}
