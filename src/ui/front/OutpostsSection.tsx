import type { ActionResult } from '../../actions';
import { selectFreeWorkers, selectOutpostRows, type OutpostRow } from '../../state/selectors';
import { TERRAIN_NAMES } from '../../data/content/territory';
import type { TileType } from '../../state/GameState';
import { formatFull } from '../../utils/format';
import { Stepper } from '../primitives/Stepper';

/** The action OUTPOSTS calls (a subset of `Actions`). */
export interface OutpostActions {
  postWorkers(tile: { readonly x: number; readonly y: number }, delta: number): ActionResult;
}

const plural = (n: number) => (n === 1 ? 'one worker' : `${n} workers`);

function Row({ row, actions }: { row: OutpostRow; actions: OutpostActions }) {
  const free = selectFreeWorkers.value;
  const name = TERRAIN_NAMES[row.type as TileType];
  const where = `${name} ${row.x + 1},${row.y + 1}`;
  return (
    <li class="wrkr-role outpost-row" data-outpost={`${row.x},${row.y}`}>
      <div class="wrkr-role__info">
        <span class="wrkr-role__label">{where}</span>
        <span class="wrkr-role__effect">
          +{row.perWorkerPerSec}/S {row.resource.toUpperCase()} A WORKER, UP TO {formatFull(row.cap)}
        </span>
      </div>
      <span class="role-controls">
        <Stepper
          value={row.posted}
          available={Math.min(row.cap, row.posted + free)}
          onStep={(delta) => actions.postWorkers({ x: row.x, y: row.y }, delta)}
          addLabel={(n) => `Post ${plural(n)} to the ${where}`}
          removeLabel={(n) => `Call back ${plural(n)} from the ${where}`}
          addDisabled={row.posted >= row.cap ? 'outpost full' : 'no free workers'}
          removeDisabled="no workers posted"
          valueClass="stat-value"
          data-outpost-stepper={`${row.x},${row.y}`}
        />
      </span>
    </li>
  );
}

/**
 * OUTPOSTS on FRONT → MAP (Story 6.3, FR48): one row per claimed tile other
 * than home that brings something in, with a stepper for its workers (the
 * tile's peek takes it over in Story 6.4). Hooks: `[data-outposts-section]`,
 * `[data-outpost="x,y"]`, `[data-outpost-stepper="x,y"]`.
 */
export function OutpostsSection({ actions }: { actions: OutpostActions }) {
  const rows = selectOutpostRows.value;
  return (
    <section class="war-section outposts-section" data-outposts-section="" aria-label="Outposts">
      <h2 class="panel-title">OUTPOSTS</h2>
      {rows.length === 0 ? (
        <p class="war-line">CLAIM A MEADOW, FOREST OR ROCK TO POST WORKERS THERE.</p>
      ) : (
        <ul class="wrkr-roles">
          {rows.map((r) => (
            <Row key={`${r.x},${r.y}`} row={r} actions={actions} />
          ))}
        </ul>
      )}
    </section>
  );
}
