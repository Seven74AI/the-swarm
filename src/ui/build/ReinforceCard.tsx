import { selectCanBuyReinforcement, selectReinforceLevel, selectReinforceShown } from '../../state/selectors';
import { UI_REASONS } from '../../data/content/refusals';
import { getReinforceCost, itemKey } from '../../state/queries';
import { reinforceBalance } from '../../data/balance/reinforce';
import { Button } from '../primitives/Button';
import { Card } from '../primitives/Card';
import { REINFORCE_GLYPH } from './buildCatalog';
import { PriceText, shortfallOf, cantAfford } from './cost';
import { highlightedKey } from './BuildingCards';

/**
 * Reinforced rooms (Story 9.21, FR67) on BUILD, beside the mandibles: offered
 * once the nest has been crowded this run, a level at a time, paid in stone;
 * each level adds `+n% ROOM SPACE` (crowding bites later; capacity is the
 * same). At the last level the card reads MAX. Hooks: `[data-reinforce]`,
 * `[data-action="reinforce-rooms"]`.
 */
export function ReinforceCard({ buy }: { buy: () => { readonly ok: boolean } }) {
  if (!selectReinforceShown.value) return null;
  const level = selectReinforceLevel.value;
  const maxed = level >= reinforceBalance.maxLevel;
  const affordable = selectCanBuyReinforcement.value;
  const price = getReinforceCost(level);
  return (
    <div class="build-item" data-reinforce={maxed ? 'max' : String(level)}>
      <Card
        id="reinforce"
        glyph={<REINFORCE_GLYPH />}
        title={level > 0 ? `REINFORCED ROOMS LV.${level}` : 'REINFORCED ROOMS'}
        effect={`+${reinforceBalance.perLevel}% ROOM SPACE`}
        cost={maxed ? 'MAX' : <PriceText price={price} />}
        affordable={!maxed && affordable}
        shortfall={maxed ? undefined : shortfallOf(price)}
        selected={!maxed && highlightedKey() === itemKey({ kind: 'reinforce' })}
        action={
          <Button
            variant="secondary"
            verb="BUY"
            target={`REINFORCED ROOMS LV.${Math.min(level + 1, reinforceBalance.maxLevel)}`}
            disabled={maxed ? UI_REASONS.atTopLevel : affordable ? false : cantAfford(price)}
            onPress={buy}
            data-action="reinforce-rooms"
          />
        }
      />
    </div>
  );
}
