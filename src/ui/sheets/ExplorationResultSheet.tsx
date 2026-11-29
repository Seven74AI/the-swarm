import { ModalSheet } from '../shell/Sheet';
import type { SheetController } from '../shell/SheetController';
import type { SwarmEvents } from '../../engine/events';
import { RESOURCE_BY_ID, type ResourceId } from '../shell/resourceCatalog';
import { formatFull } from '../../utils/format';

export type ExplorationReturn = SwarmEvents['exploration_return'];

const HEADLINE: Record<ExplorationReturn['result'], string> = {
  success: 'THE SHIP IS BACK',
  partial: 'THE SHIP LIMPS BACK',
  failure: 'THE SHIP CAME BACK EMPTY',
};

/** What a return brought, in the order the strip lists the space resources. */
const LOOT: readonly ResourceId[] = ['food', 'voidCrystals', 'antimatter', 'darkMatter'];

/**
 * An exploration's result (Story 7.2, UX-DR45), like an expedition's: the
 * planet, success / partial / failure and what it brought (already added:
 * NFR14, no tap). Opens when a ship comes back during play.
 * Hooks: `[data-exploration-result=<result>]`, `[data-exploration-fact="loot"]`.
 */
export function ExplorationResultSheet({ r }: { r: ExplorationReturn }) {
  const loot = LOOT.map((id) => [id, (r as unknown as Record<string, number | undefined>)[id] ?? 0] as const).filter(([, n]) => n > 0);
  return (
    <ModalSheet headline={HEADLINE[r.result]} class="expedition-result" data-exploration-result={r.result}>
      <ul class="battle-summary__lines">
        <li>{r.destination}</li>
        <li data-exploration-fact="loot">
          {loot.length > 0 ? `BROUGHT ${loot.map(([id, n]) => `${RESOURCE_BY_ID[id].name.toUpperCase()} +${formatFull(n)}`).join(', ')}` : 'BROUGHT NOTHING'}
        </li>
      </ul>
    </ModalSheet>
  );
}

/** Open the result sheet at modal priority; returns its sheet id. */
export function openExplorationResult(sheets: SheetController, r: ExplorationReturn): number {
  return sheets.open({ priority: 'modal', render: () => <ExplorationResultSheet r={r} /> });
}
