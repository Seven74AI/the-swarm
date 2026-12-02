import { PeekSheet } from '../shell/Sheet';
import { Sep } from '../primitives/Deco';
import { selectTilePeek } from '../../state/selectors';
import { MAP_COPY, TERRAIN_NAMES } from '../../data/content/territory';
import type { TileType } from '../../state/GameState';
import { TILE_ACTIONS, type OnRaid, type TileActions } from '../front/tileActions';

/** A tile's name in the peek and on its button: `FOREST 5,4`, `UNKNOWN 1,2` (coordinates from 1). */
export function tileName(type: string | null, x: number, y: number): string {
  return `${type ? TERRAIN_NAMES[type as TileType] : MAP_COPY.hiddenName} ${x + 1},${y + 1}`;
}

/**
 * A tile's peek (Story 6.4, UX-DR44): terrain, state, yield and risk, then
 * every action of `TILE_ACTIONS` that applies, each with its price or why it
 * can't be done. A peek: no scrim, the map stays live, and tapping another
 * tile replaces it. Hooks: `[data-tile-peek="<index>"]`, `[data-tile-fact="state|yield|risk|survey"]`,
 * `[data-tile-action="<id>"]`.
 */
export function TilePeekSheet({ index, actions, onRaid }: { index: number; actions: TileActions; onRaid?: OnRaid }) {
  const p = selectTilePeek(index).value;
  const state = p.state === 'claimed' && p.outpost && p.outpost.posted > 0 ? `${MAP_COPY.states.claimed}, ${p.outpost.posted} POSTED` : MAP_COPY.states[p.state];
  return (
    <PeekSheet header={tileName(p.type, p.x, p.y)} data-tile-peek={String(index)}>
      <p class="tile-peek__line">
        <span data-tile-fact="state">{state}</span>
        <Sep />
        <span data-tile-fact="yield">
          {p.yield ? (
            <>
              {`+${p.yield.perWorkerPerSec}/S ${p.yield.resource.toUpperCase()} `}
              {/* Story 12.9: the dot is drawn, not read (`+0.5/S WOOD PER WORKER`). */}
              <span aria-hidden="true">·</span> PER WORKER
            </>
          ) : p.state === 'hidden' ? (
            MAP_COPY.risks.unknown
          ) : (
            MAP_COPY.noYield
          )}
        </span>
        <Sep />
        <span data-tile-fact="risk">RISK: {MAP_COPY.risks[p.risk]}</span>
      </p>
      {p.survey && (
        <p class="tile-peek__line" data-tile-fact="survey">
          {MAP_COPY.surveyed(p.survey.points, p.survey.of)}
        </p>
      )}
      <ul class="tile-peek__actions">
        {TILE_ACTIONS.filter((a) => a.applies(p)).map((a) => (
          <li key={a.id} data-tile-action={a.id}>
            {a.render(p, actions, onRaid)}
          </li>
        ))}
      </ul>
    </PeekSheet>
  );
}
