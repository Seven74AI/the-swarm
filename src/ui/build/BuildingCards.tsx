import { STARVE_ORDERS, STARVE_ORDER_LABELS, type StarveOrder } from '../../data/content/starveOrders';
import { UI_REASONS } from '../../data/content/refusals';
import { selectBuildAction, selectBuildingOpen, selectBuildingUnlocked, selectBuildings, selectCanBuild, selectStarveOrder } from '../../state/selectors';
import { getBuildCost, getEffects, itemKey, type BuildingType } from '../../state/queries';
import { formatFull } from '../../utils/format';
import { Button } from '../primitives/Button';
import { Card } from '../primitives/Card';
import { BUILDING_CARDS, type BuildingCardDef } from './buildCatalog';
import { BUILDING_MAX_LEVEL } from '../../data/content/buildings';
import { PriceText, shortfallOf, cantAfford, missingOf, type Price } from './cost';
import './build.css';

/** The key of BUILD's highlighted card, or null when nothing is affordable (Story 1.24). */
export function highlightedKey(): string | null {
  const pick = selectBuildAction.value;
  return pick.kind === 'act' ? pick.key : null;
}

const pct = (x: number | undefined): number => Math.floor((x ?? 0) * 100);
const whole = (x: number | undefined): string => formatFull(Math.floor(x ?? 0));

/** The effect line: what the next level changes, `now → next`. */
function effectLine(id: BuildingType, level: number): string {
  const now = getEffects(id, level);
  const next = getEffects(id, level + 1);
  switch (id) {
    case 'barracks':
      return `SCOUTS ${whole(now.scoutsCap)} → ${whole(next.scoutsCap)} · WARRIORS ${whole(now.warriorsCap)} → ${whole(next.warriorsCap)}`;
    case 'walls':
      return `DEFENSE +${pct(now.defenseBonus)}% → +${pct(next.defenseBonus)}%`;
    case 'warehouse':
      return `NEST CAPACITY +${whole(now.nestCapacity)} → +${whole(next.nestCapacity)}`;
    case 'fungus_garden':
      return `GATHERER FOOD +${pct(now.gatherFoodBonus)}% → +${pct(next.gatherFoodBonus)}%`;
    case 'tunnels':
      return `DIGGING SPEED +${pct(now.digSpeedBonus)}% → +${pct(next.digSpeedBonus)}%`;
    case 'silk_weaving':
      return level >= 1 ? 'ARMOR UPGRADES UNLOCKED' : 'UNLOCKS ARMOR UPGRADES';
    case 'chitin_armory':
      return level >= 1 ? 'WEAPON UPGRADES UNLOCKED' : 'UNLOCKS WEAPON UPGRADES';
    case 'venom_lab':
      return `POISON LV.${whole(now.venomLabLevel)} → ${whole(next.venomLabLevel)} · USES VENOM IN BATTLE`;
    case 'midden':
      return `CHITIN PER FALLEN SOLDIER ${whole(now.salvagePerFallen)} → ${whole(next.salvagePerFallen)}`;
    case 'mess_hall':
      return level >= 1 ? 'CHOOSE WHO STARVES FIRST' : 'LETS YOU CHOOSE WHO STARVES FIRST';
    case 'waystation':
      return `WORKERS EACH OUTPOST HOLDS +${whole(now.outpostCapBonus)} → +${whole(next.outpostCapBonus)}`;
    case 'trail_network':
      return `EXPEDITION TIME −${pct(now.expeditionTimeCut)}% → −${pct(next.expeditionTimeCut)}%`;
    case 'watchtower':
      return `EXPEDITION RISK −${pct(now.expeditionRiskCut)}% → −${pct(next.expeditionRiskCut)}% · NESTS ${whole(now.raidLevelCut)} → ${whole(next.raidLevelCut)} LEVELS WEAKER`;
    case 'granary':
      return `FOOD LIMIT +${whole(now.foodLimitPerTile)} → +${whole(next.foodLimitPerTile)} PER TILE OWNED`;
    case 'observatory':
      return `EXPLORATION TIME −${pct(now.tripCut)}% → −${pct(next.tripCut)}%`;
    case 'refinery':
      return `CONVERTER RUNS +${pct(now.converterRunBonus)}% → +${pct(next.converterRunBonus)}%`;
    case 'shield_array':
      return `EXPLORATION RISK −${pct(now.explorationRiskCut)}% → −${pct(next.explorationRiskCut)}%`;
    case 'cryo_vault':
      return `LEGACY POINTS PER 1,000 SPACE RESOURCES HELD AT A PRESTIGE ${whole((now.lpPerSpaceResource ?? 0) * 1000)} → ${whole((next.lpPerSpaceResource ?? 0) * 1000)}`;
  }
}

type Buy = (id: BuildingType) => { readonly ok: boolean };
type SetStarveOrder = (order: StarveOrder) => { readonly ok: boolean };

/**
 * The mess hall's choice (Story 9.24, FR69): who starves first, three
 * buttons under its card once it is built; the one in force is pressed.
 * Hooks: `[data-starve-orders]`, `button[data-starve-order=<order>]` (`aria-pressed`).
 */
function StarveOrderChoice({ set }: { set: SetStarveOrder }) {
  const now = selectStarveOrder.value;
  return (
    <div class="starve-orders" role="group" aria-label="Who starves first" data-starve-orders="">
      <span class="starve-orders__label">WHO STARVES FIRST</span>
      {STARVE_ORDERS.map((o) => (
        <button key={o} type="button" class="starve-orders__opt" data-starve-order={o} aria-pressed={o === now ? 'true' : 'false'} onClick={() => set(o)}>
          {STARVE_ORDER_LABELS[o]}
        </button>
      ))}
    </div>
  );
}

/** A level whose price names a resource nothing makes yet (was `NOT YET`): what it waits for. */
function notYet(price: Price): string {
  const first = missingOf(price)[0]?.resource ?? 'its resources';
  return UI_REASONS.needsFirst(`a source of ${first}`);
}

function BuildingCard({ def, selected, buy, setStarveOrder }: { def: BuildingCardDef; selected: boolean; buy: Buy; setStarveOrder?: SetStarveOrder }) {
  const level = selectBuildings.value[def.id].level;
  const affordable = selectCanBuild(def.id).value;
  // A level whose price names a resource nothing makes yet waits (Story 3.5).
  const open = selectBuildingOpen(def.id).value;
  const price = getBuildCost(def.id, level + 1);
  // A workshop stops at the level that opens its equipment (Story 4.8).
  const maxed = level >= (BUILDING_MAX_LEVEL[def.id] ?? Infinity);
  return (
    <div class="build-item" data-building={def.id}>
      <Card
        id={def.id}
        glyph={<def.glyph />}
        title={def.name}
        level={maxed ? `LV.${level} · MAX` : `LV.${level} → ${level + 1}`}
        effect={effectLine(def.id, level)}
        cost={maxed ? 'BUILT' : <PriceText price={price} />}
        affordable={affordable}
        shortfall={maxed ? undefined : shortfallOf(price)}
        selected={selected}
        action={
          <Button
            variant="secondary"
            verb="BUY"
            target={`${def.name} LV.${level + 1}`}
            repeat
            gain={{ unit: 'LV' }}
            disabled={affordable ? false : maxed ? UI_REASONS.atTopLevel : open ? cantAfford(price) : notYet(price)}
            onPress={() => buy(def.id)}
            data-action="buy-building"
          />
        }
      />
      {def.id === 'mess_hall' && level >= 1 && setStarveOrder && <StarveOrderChoice set={setStarveOrder} />}
    </div>
  );
}

/**
 * BUILD's building cards (Story 1.24, UX-DR17), drawn into the `#building-panel` host:
 * only the buildings open in this phase (Story 3.5, `data/content/buildings.ts`).
 * Hooks kept from the legacy BuildingPanel: `[data-building=<id>]`; each holds a Card
 * (`[data-card=<id>]`) and its BUY button (`[data-action="buy-building"]`).
 */
export function BuildingCards({ buy, setStarveOrder, only }: { buy: Buy; setStarveOrder?: SetStarveOrder; only?: readonly string[] }) {
  const selected = highlightedKey();
  return (
    <>
      {BUILDING_CARDS.filter((def) => selectBuildingUnlocked(def.id).value && (!only || only.includes(def.id))).map((def) => (
        <BuildingCard key={def.id} def={def} selected={selected === itemKey({ kind: 'building', id: def.id })} buy={buy} setStarveOrder={setStarveOrder} />
      ))}
    </>
  );
}
