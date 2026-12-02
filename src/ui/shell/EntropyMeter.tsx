import { selectEntropyView } from '../../state/selectors';
import { Meter } from '../primitives/Meter';
import { Sep } from '../primitives/Deco';
import './entropy.css';
import { gridClass, useGridCols } from '../primitives/charGrid';
import { useLargeText } from './ResourceStrip';

/**
 * The entropy meter (Story 7.4, UX-DR45): shown from Space on once entropy is
 * above 0: the meter on NEST, saying how much production entropy cuts, and
 * one short line under the strip. Both read `warn` above 75 %. Hooks: `[data-entropy-meter][data-warn]`,
 * `[data-entropy-cut]`.
 */
/** NEST's entropy meter's cells on the narrow grid (Story 12.8). */
const NARROW_NEST_CELLS = 5;

export function EntropyMeter({ where }: { where: 'strip' | 'nest' }) {
  const e = selectEntropyView.value;
  const large = useLargeText();
  const narrow = gridClass(useGridCols()) === 'narrow';
  if (!e.shown) return null;
  // The strip has room for one short line, and none when it narrows (large text or a narrow grid, as the strip's own cells
  // do): the percent and the warn. NEST has the meter, and the resource sheet the line, in every layout.
  if (where === 'strip' && (large || narrow)) return null;
  if (where === 'strip')
    return (
      <p class="entropy-meter entropy-meter--strip" data-entropy-meter="strip" data-warn={e.warn ? '' : undefined}>
        <span class="entropy-meter__label">ENTROPY {e.percent}%</span>
      </p>
    );
  return (
    <div class="entropy-meter" data-entropy-meter={where} data-warn={e.warn ? '' : undefined}>
      <span class="entropy-meter__label">ENTROPY</span>
      {/* Story 12.8: on the narrow grid fewer cells, so ENTROPY and its meter share one line without clipping. */}
      <Meter label="Entropy" value={e.percent} max={100} warn={e.warn} cells={narrow ? NARROW_NEST_CELLS : undefined} valueText={`Entropy ${e.percent} percent${e.cutPercent > 0 ? `, production cut by ${e.cutPercent} percent` : ''}`} />
      {e.cutPercent > 0 && (
        <span class="entropy-meter__cut" data-entropy-cut="">
          <Sep />
          PRODUCTION −{e.cutPercent}%
        </span>
      )}
    </div>
  );
}

/** The resource sheet's entropy line (Story 7.4): what entropy does to every production line above. Hook: `[data-entropy-line]`. */
export function EntropyLine() {
  const e = selectEntropyView.value;
  if (!e.shown) return null;
  return (
    <p class="resource-sheet__entropy" data-entropy-line="" data-warn={e.warn ? '' : undefined}>
      ENTROPY {e.percent}%
      <Sep />
      {e.cutPercent > 0 ? `EVERY PRODUCTION RATE −${e.cutPercent}%` : 'NO CUT YET'}
    </p>
  );
}
