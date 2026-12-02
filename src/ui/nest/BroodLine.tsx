import { selectNestView, selectPriceTags } from '../../state/selectors';
import { PRICE_TAG_COPY } from '../../data/content/verdicts';
import { formatFull, formatSheetRate } from '../../utils/format';
import { Sep } from '../primitives/Deco';
import { AutomationRow, type AutomationRowActions } from '../shell/AutomationRow';
import type { SheetController } from '../shell/SheetController';

const count = (n: number, one: string, many: string): string => `${formatFull(n)} ${n === 1 ? one : many}`;

/**
 * The brood control (Story 9.7, UX-DR48; DESIGN.md "Brood control"): NEST's
 * one line from Colony on, `BROOD 4 EGGS · 2 LARVAE` then the laying target
 * as a sentence on its own line under them, `KEEP 10 IN THE BROOD ▸ [AUTO]`
 * (the compact automation row, Story 12.5; its tap opens the rule sheet). The brood in the
 * scene is the FEED button (Story 9.4); this line carries its counts.
 *
 * Hook: `[data-brood-feed]` (the line), `[data-brood-counts]`, `[data-brood-eats]` (Story 11.4: what the larvae the rooms can take will eat).
 */
export function BroodLine({ automation, sheets }: { automation?: AutomationRowActions; sheets: SheetController }) {
  const v = selectNestView.value;
  // Story 11.4: what the larvae waiting will eat as workers.
  const eats = selectPriceTags.value.larvaeEatPerSec;
  return (
    <div class="brood-line" data-brood-feed="">
      <span class="brood-line__counts" data-brood-counts="">
        BROOD
        <Sep />
        {count(v.eggs, 'EGG', 'EGGS')}
        <Sep />
        {count(v.larvae, 'LARVA', 'LARVAE')}
      </span>
      {eats > 0 && (
        <span class="brood-line__eats" data-brood-eats="">
          {PRICE_TAG_COPY.larvae(formatSheetRate(eats))}
        </span>
      )}
      {automation && <AutomationRow verb="lay" actions={automation} sheets={sheets} compact />}
    </div>
  );
}
