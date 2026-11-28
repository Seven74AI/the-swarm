import { selectExpeditionRows, selectSoldiers, type ExpeditionRow } from '../../state/selectors';
import { MAX_ACTIVE_EXPEDITIONS as EXPEDITION_SLOTS } from '../../state/queries';
import type { ReadonlySignal } from '@preact/signals';
import type { SegmentId } from '../../data/content/tabs';
import { formatDuration, formatFull } from '../../utils/format';
import { Sep } from '../primitives/Deco';

const party = (r: ExpeditionRow): string =>
  [r.scouts > 0 ? `${r.scouts} ${r.scouts === 1 ? 'SCOUT' : 'SCOUTS'}` : '', r.warriors > 0 ? `${r.warriors} ${r.warriors === 1 ? 'WARRIOR' : 'WARRIORS'}` : '']
    .filter(Boolean)
    .join(' AND ');

/** `BACK IN 14M` (whole seconds), `BACK NOW` once due. */
export const backIn = (sec: number): string => (sec <= 0 ? 'BACK NOW' : `BACK IN ${formatDuration(sec * 1000).toUpperCase()}`);

/**
 * EXPEDITIONS on FRONT → MAP (Story 6.5, UX-DR45): the soldiers at home and
 * every party out, soonest back first. A party is sent from a tile's peek.
 * Hooks: `#expedition-panel`, `[data-expeditions-home]`, `.expedition-row[data-expedition=<id>]`.
 */
export function ExpeditionsSection() {
  const rows = selectExpeditionRows.value;
  const home = selectSoldiers.value;
  return (
    <section class="war-section expeditions-section" aria-label="Expeditions">
      <h2 class="panel-title">EXPEDITIONS</h2>
      <p class="war-line" data-expeditions-home="">
        AT HOME: {formatFull(home.scouts)} SCOUTS
        <Sep />
        {formatFull(home.warriors)} WARRIORS
        <Sep />
        {rows.length} OF {EXPEDITION_SLOTS} OUT
      </p>
      {rows.length === 0 ? (
        <p class="war-line">TAP A TILE ON THE MAP TO SEND A PARTY THERE.</p>
      ) : (
        <ul class="expedition-list">
          {rows.map((r) => (
            <li key={r.id} class="expedition-row war-line" data-expedition={r.id}>
              {r.destination}
              <Sep />
              {party(r)}
              <Sep />
              {backIn(r.backInSec)}
              <Sep />
              RISK {r.riskPercent}%
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** FRONT's primary on MAP (UX-DR45): `<n> of 3 out · back in 14m` while any party is out. */
export function MapPrimary({ segment }: { segment: ReadonlySignal<SegmentId | null> }) {
  if (segment.value !== 'map') return null;
  const rows = selectExpeditionRows.value;
  if (rows.length === 0) return null;
  return (
    <p class="map-primary war-line" data-map-primary="" aria-live="polite">
      {rows.length} of {EXPEDITION_SLOTS} out · {backIn(rows[0].backInSec).toLowerCase()}
    </p>
  );
}
