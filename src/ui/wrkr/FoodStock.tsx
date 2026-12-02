import { selectResources } from '../../state/selectors';
import { formatFull } from '../../utils/format';

/**
 * WRKR's food stock line (Story 1.36, replacing the legacy FoodDisplay). Its
 * rates live in the resource strip and sheet (Story 1.16) and its upkeep in
 * WRKR's readout (Story 1.23). The `food_display` panel (`#food-display`) holds it.
 * In the shell's register since Story 12.9 (`FOOD`, `STOCK`).
 */
export function FoodStock() {
  return (
    <>
      <h2 class="panel-title">FOOD</h2>
      <div class="stat-row">
        <span class="stat-label">STOCK</span>
        <span class="stat-value">{formatFull(selectResources.value.food)}</span>
      </div>
    </>
  );
}
