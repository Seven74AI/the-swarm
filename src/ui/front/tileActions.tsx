import type { ComponentChildren } from 'preact';
import type { ActionResult, RefusalReason } from '../../actions';
import type { TilePeek } from '../../state/selectors';
import { selectFreeWorkers } from '../../state/selectors';
import { formatFull } from '../../utils/format';
import { Button } from '../primitives/Button';
import { Sep } from '../primitives/Deco';
import { Stepper } from '../primitives/Stepper';
import { REFUSAL_TEXT } from '../panels/refusal';

/** The actions a tile's peek can call (a subset of `Actions`). */
export interface TileActions {
  claimTile(x: number, y: number): ActionResult;
  postWorkers(tile: { readonly x: number; readonly y: number }, delta: number): ActionResult;
}

/** A refusal as a button's reason (lower case, like every other `disabled` reason). */
const why = (r: string | null): string | false => (r ? (REFUSAL_TEXT[r as RefusalReason] ?? r).toLowerCase() : false);

/**
 * One action a tile's peek lists (Story 6.4): shown when it applies to the
 * tile, with its price or the reason it can't be done. Story 6.5 adds
 * EXPEDITION and Story 6.6 RAID to this table.
 */
export interface TileActionDef {
  readonly id: string;
  readonly applies: (peek: TilePeek) => boolean;
  readonly render: (peek: TilePeek, actions: TileActions) => ComponentChildren;
}

const plural = (n: number) => (n === 1 ? 'one worker' : `${n} workers`);

export const TILE_ACTIONS: readonly TileActionDef[] = [
  {
    id: 'claim',
    applies: (p) => p.claim !== null,
    render: (p, actions) => (
      <Button
        verb="CLAIM"
        target="TILE"
        onPress={() => actions.claimTile(p.x, p.y)}
        disabled={why(p.claim!.refusal)}
        cost={
          <>
            {formatFull(p.claim!.food)} FOOD
            <Sep />
            {formatFull(p.claim!.wood)} WOOD
          </>
        }
        data-action="claim-tile"
      />
    ),
  },
  {
    id: 'outpost',
    applies: (p) => p.outpost !== null,
    render: (p, actions) => {
      const o = p.outpost!;
      const free = selectFreeWorkers.value;
      return (
        <div class="tile-peek__outpost" data-tile-outpost="">
          <span class="tile-peek__line">
            OUTPOST {formatFull(o.posted)} OF {formatFull(o.cap)} WORKERS
          </span>
          <Stepper
            value={o.posted}
            available={Math.min(o.cap, o.posted + free)}
            onStep={(delta) => actions.postWorkers({ x: p.x, y: p.y }, delta)}
            addLabel={(n) => `Post ${plural(n)} here`}
            removeLabel={(n) => `Call back ${plural(n)}`}
            addDisabled={why(o.addRefusal) || 'outpost full'}
            removeDisabled={why(o.removeRefusal) || 'no workers posted'}
            valueClass="stat-value"
            data-outpost-stepper={`${p.x},${p.y}`}
          />
        </div>
      );
    },
  },
];
