import { selectCanBuyMandibles, selectMandibleLevel, selectMandiblesShown } from '../../state/selectors';
import { UI_REASONS } from '../../data/content/refusals';
import { getMandibleCost, itemKey } from '../../state/queries';
import { mandibleBalance } from '../../data/balance/mandibles';
import { Button } from '../primitives/Button';
import { Card } from '../primitives/Card';
import { MANDIBLES_GLYPH } from './buildCatalog';
import { PriceText, shortfallOf, cantAfford } from './cost';
import { highlightedKey } from './BuildingCards';

/**
 * Sharper mandibles (Story 9.19, FR67) on BUILD, beside auto-dig: offered once
 * enough rooms were opened by hand, a level at a time, paid in stone; each
 * level adds `+n PER PRESS` to the player's own DIG presses. At the last level
 * the card reads MAX. Hooks: `[data-mandibles]`, `[data-action="buy-mandibles"]`.
 */
export function MandiblesCard({ buy }: { buy: () => { readonly ok: boolean } }) {
  if (!selectMandiblesShown.value) return null;
  const level = selectMandibleLevel.value;
  const maxed = level >= mandibleBalance.maxLevel;
  const affordable = selectCanBuyMandibles.value;
  const price = getMandibleCost(level);
  return (
    <div class="build-item" data-mandibles={maxed ? 'max' : String(level)}>
      <Card
        id="mandibles"
        glyph={<MANDIBLES_GLYPH />}
        title={level > 0 ? `SHARPER MANDIBLES LV.${level}` : 'SHARPER MANDIBLES'}
        effect={`+${mandibleBalance.perLevel} PER PRESS`}
        cost={maxed ? 'MAX' : <PriceText price={price} />}
        affordable={!maxed && affordable}
        shortfall={maxed ? undefined : shortfallOf(price)}
        selected={!maxed && highlightedKey() === itemKey({ kind: 'mandibles' })}
        action={
          <Button
            variant="secondary"
            verb="BUY"
            target={`SHARPER MANDIBLES LV.${Math.min(level + 1, mandibleBalance.maxLevel)}`}
            disabled={maxed ? UI_REASONS.atTopLevel : affordable ? false : cantAfford(price)}
            onPress={buy}
            data-action="buy-mandibles"
          />
        }
      />
    </div>
  );
}
