import type { SheetController } from '../shell/SheetController';
import { PeekSheet } from '../shell/Sheet';
import { Sep } from '../primitives/Deco';
import { selectIntruder } from '../../state/selectors';
import { INTRUDER_COPY } from '../../data/content/intruders';
import { formatAway } from './OfflineSummarySheet';
import '../scenes/scenes.css';

/**
 * The intruder's peek (Story 9.23): what it takes, how long it stays and how
 * many guards it faces, from `selectIntruder`. A peek: no scrim, DIG stays
 * live (ADR 0011). Once it leaves the sheet says so.
 *
 * Hooks: `[data-intruder-peek]`, `[data-intruder-fact="takes|stays|guards"]`.
 */
export function IntruderPeekSheet() {
  const i = selectIntruder.value;
  if (!i) {
    return (
      <PeekSheet header="INTRUDER" data-intruder-peek="gone">
        <p class="chamber-peek__line">IT HAS LEFT THE NEST.</p>
      </PeekSheet>
    );
  }
  const c = INTRUDER_COPY[i.kind];
  return (
    <PeekSheet header={c.name} data-intruder-peek={i.kind}>
      <p class="chamber-peek__line">
        <span data-intruder-fact="takes">
          TAKES {i.perMinute} {c.unit} A MINUTE
        </span>
        <Sep />
        <span data-intruder-fact="stays">LEAVES IN {formatAway(i.stayMs).toUpperCase()}</span>
        <Sep />
        <span data-intruder-fact="guards">
          {i.guards} {i.guards === 1 ? 'GUARD' : 'GUARDS'}
        </span>
      </p>
      <p class="chamber-peek__line">MORE GUARDS DRIVE IT OUT SOONER AND CUT WHAT IT TAKES.</p>
    </PeekSheet>
  );
}

/** Open the intruder's peek (a newer peek replaces it); returns its sheet id. */
export function openIntruderPeek(sheets: SheetController): number {
  return sheets.open({ priority: 'peek', render: () => <IntruderPeekSheet /> });
}
