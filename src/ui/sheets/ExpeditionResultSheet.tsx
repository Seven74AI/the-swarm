import { ModalSheet } from '../shell/Sheet';
import type { SheetController } from '../shell/SheetController';
import type { SwarmEvents } from '../../engine/events';
import { RESOURCE_BY_ID, type ResourceId } from '../shell/resourceCatalog';
import { formatFull } from '../../utils/format';
import { MAP_COPY, TERRAIN_NAMES } from '../../data/content/territory';
import type { TileType } from '../../state/GameState';

export type ExpeditionReturn = SwarmEvents['expedition_return'];

const HEADLINE: Record<ExpeditionReturn['result'], string> = {
  success: 'THE EXPEDITION IS BACK',
  partial: 'THE EXPEDITION LIMPS BACK',
  failure: 'THE EXPEDITION IS LOST',
};

/**
 * The expedition's result (Story 6.5, UX-DR45): success, partial or failure,
 * who was lost, what it brought (already added: NFR14, no tap) and the tiles it
 * revealed. Opens when a party comes back during play; one that comes back
 * while away is counted in the return summary instead.
 * Hooks: `[data-expedition-result=<result>]`, `[data-expedition-fact="losses|loot|revealed|survey|found"]` (Story 11.3: how far the survey got).
 */
export function ExpeditionResultSheet({ r }: { r: ExpeditionReturn }) {
  const loot = Object.entries(r.loot ?? {}).filter(([, n]) => (n ?? 0) > 0) as [ResourceId, number][];
  const lost = (r.scoutsLost ?? 0) + (r.warriorsLost ?? 0);
  return (
    <ModalSheet headline={HEADLINE[r.result]} class="expedition-result" data-expedition-result={r.result}>
      <ul class="battle-summary__lines">
        <li>{r.destination}</li>
        <li data-expedition-fact="losses">
          {lost > 0 ? `LOST ${formatFull(r.scoutsLost ?? 0)} SCOUTS, ${formatFull(r.warriorsLost ?? 0)} WARRIORS` : 'NO ONE LOST'}
        </li>
        <li data-expedition-fact="loot">
          {loot.length > 0 ? `BROUGHT ${loot.map(([id, n]) => `${RESOURCE_BY_ID[id].name.toUpperCase()} +${formatFull(n)}`).join(', ')}` : 'BROUGHT NOTHING'}
        </li>
        <li data-expedition-fact="revealed">TILES SEEN {formatFull(r.revealed?.length ?? r.tilesDiscovered)}</li>
        {r.result !== 'failure' && r.survey && <li data-expedition-fact="survey">{MAP_COPY.surveyed(r.survey.points, r.survey.of)}</li>}
        {r.result !== 'failure' && r.found && <li data-expedition-fact="found">{MAP_COPY.found(TERRAIN_NAMES[r.found as TileType] ?? r.found)}</li>}
      </ul>
    </ModalSheet>
  );
}

/** Open the result sheet at modal priority; returns its sheet id. */
export function openExpeditionResult(sheets: SheetController, r: ExpeditionReturn): number {
  return sheets.open({ priority: 'modal', render: () => <ExpeditionResultSheet r={r} /> });
}
