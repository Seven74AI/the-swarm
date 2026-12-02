import { formatFull, formatSheetRate } from '../../utils/format';
import { RESOURCE_BY_ID } from '../shell/resourceCatalog';
import type { ResourceRow } from '../shell/resourceFeed';
import { selectResourceFlows } from '../../state/selectors';
import { Sep } from '../primitives/Deco';

/**
 * One row of the resource sheet (Story 9.10; out of `ResourceSheet.tsx` since
 * Story 12.9, so the register check reads it alone). Two short lines: glyph,
 * name in capitals (Story 12.9: the shell's register), NEW, the cap meter and
 * the exact amount; then, dim and sentence case, the rate, the source and the
 * sparkline, shown only once the amount has moved (no placeholder line). The
 * row is its peek's disclosure button (`aria-expanded`).
 */

const METER_CELLS = 6;

function CapMeter({ row }: { row: ResourceRow }) {
  const cap = row.cap ?? 0;
  const pct = cap > 0 ? Math.min(100, Math.floor((row.amount * 100) / cap)) : 0;
  const filled = Math.round((pct * METER_CELLS) / 100);
  return (
    <span class="resource-row__cap" data-col="cap">
      <span aria-hidden="true">
        {'█'.repeat(filled)}
        {'·'.repeat(METER_CELLS - filled)} {pct}%
      </span>
      <span class="visually-hidden">
        {pct} percent of {formatFull(cap)}
      </span>
    </span>
  );
}

export function ResourceRowView({ row, isNew, open, onToggle }: { row: ResourceRow; isNew: boolean; open: boolean; onToggle: () => void }) {
  const def = RESOURCE_BY_ID[row.id];
  const flows = open ? selectResourceFlows(row.id).value : null;
  return (
    <li class="resource-row" data-resource-row={row.id} data-capped={String(row.capped)} data-new={isNew ? '' : undefined}>
      <button type="button" class="resource-row__open" aria-expanded={open ? 'true' : 'false'} data-action="resource-peek" onClick={onToggle}>
        <span class="resource-row__line" data-line="1">
          <span class="resource-row__glyph" data-glyph="" aria-hidden="true">
            <def.glyph />
          </span>
          <span class="resource-row__name" data-col="name">
            {def.name.toUpperCase()}
          </span>
          {isNew && (
            <span class="resource-row__new" data-new-mark="">
              NEW
            </span>
          )}
          {row.cap !== null && <CapMeter row={row} />}
          <span class="resource-row__amount" data-col="amount">
            {formatFull(row.amount)}
          </span>
        </span>
        <span class="resource-row__line resource-row__line--dim" data-line="2">
          <span class="resource-row__rate" data-col="rate" data-trend={row.ratePerSec > 0 ? 'up' : row.ratePerSec < 0 ? 'down' : 'flat'}>
            {formatSheetRate(row.ratePerSec)}
          </span>
          <Sep />
          <span class="resource-row__source" data-col="source">
            {def.source}
          </span>
          {row.spark && (
            <>
              <Sep />
              <span class="resource-row__spark" data-col="spark" aria-hidden="true">
                {row.spark}
              </span>
            </>
          )}
        </span>
      </button>
      {flows && (
        <div class="resource-row__peek" data-resource-peek={row.id}>
          <p>
            COMES FROM: <span data-peek="from">{flows.from.join(', ') || 'NOTHING YET'}</span>
          </p>
          <p>
            SPENT ON: <span data-peek="spent">{flows.spentOn.join(', ') || 'NOTHING YET'}</span>
          </p>
        </div>
      )}
    </li>
  );
}

