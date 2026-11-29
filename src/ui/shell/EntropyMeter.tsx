import { selectEntropyView } from '../../state/selectors';
import { Meter } from '../primitives/Meter';
import { Sep } from '../primitives/Deco';
import './entropy.css';

/**
 * The entropy meter (Story 7.4, UX-DR45): shown from Space on once entropy is
 * above 0, on NEST and under the strip. It reads `warn` above 75 % and says
 * how much production entropy cuts. Hooks: `[data-entropy-meter][data-warn]`,
 * `[data-entropy-cut]`.
 */
export function EntropyMeter({ where }: { where: 'strip' | 'nest' }) {
  const e = selectEntropyView.value;
  if (!e.shown) return null;
  return (
    <div class="entropy-meter" data-entropy-meter={where} data-warn={e.warn ? '' : undefined}>
      <span class="entropy-meter__label">ENTROPY</span>
      <Meter label="Entropy" value={e.percent} max={100} warn={e.warn} valueText={`Entropy ${e.percent} percent${e.cutPercent > 0 ? `, production cut by ${e.cutPercent} percent` : ''}`} />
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
