import type { ComponentChildren } from 'preact';
import type { ActionResult, RefusalReason } from '../../actions';
import type { TilePeek } from '../../state/selectors';
import { selectExpeditionPlan, selectFreeWorkers, selectSoldiers } from '../../state/selectors';
import { useState } from 'preact/hooks';
import { formatDuration } from '../../utils/format';
import { formatFull } from '../../utils/format';
import { Button } from '../primitives/Button';
import { Sep } from '../primitives/Deco';
import { Stepper } from '../primitives/Stepper';
import { REFUSAL_TEXT } from '../panels/refusal';

/** The actions a tile's peek can call (a subset of `Actions`). */
export interface TileActions {
  claimTile(x: number, y: number): ActionResult;
  postWorkers(tile: { readonly x: number; readonly y: number }, delta: number): ActionResult;
  startExpedition(scouts: number, warriors: number, tile: { readonly x: number; readonly y: number }): ActionResult;
}

/** A refusal as a button's reason (lower case, like every other `disabled` reason). */
const why = (r: string | null): string | false => (r ? (REFUSAL_TEXT[r as RefusalReason] ?? r).toLowerCase() : false);

/**
 * One action a tile's peek lists (Story 6.4): shown when it applies to the
 * tile, with its price or the reason it can't be done: EXPEDITION (Story
 * 6.5), CLAIM, the outpost stepper; Story 6.6 adds RAID.
 */
export interface TileActionDef {
  readonly id: string;
  readonly applies: (peek: TilePeek) => boolean;
  readonly render: (peek: TilePeek, actions: TileActions) => ComponentChildren;
}

const plural = (n: number) => (n === 1 ? 'one worker' : `${n} workers`);
const many = (n: number, one: string) => (n === 1 ? `one ${one}` : `${n} ${one}s`);

/**
 * EXPEDITION (Story 6.5, UX-DR45): steppers for the scouts and warriors to
 * send, bounded by those at home, then SEND with how long it takes and its
 * risk. The party is session UI state; nothing leaves until SEND.
 */
function ExpeditionAction({ p, actions }: { p: TilePeek; actions: TileActions }) {
  const held = selectSoldiers.value;
  const [scouts, setScouts] = useState(Math.min(1, held.scouts));
  const [warriors, setWarriors] = useState(0);
  const sc = Math.min(scouts, held.scouts);
  const wa = Math.min(warriors, held.warriors);
  const index = p.y * 8 + p.x;
  const plan = selectExpeditionPlan(index, sc, wa).value;
  const step = (set: (n: number) => void, cur: number, max: number) => (delta: number) => {
    const next = cur + delta;
    if (!Number.isInteger(delta) || next < 0 || next > max) return { ok: false };
    set(next);
    return { ok: true };
  };
  return (
    <div class="tile-peek__expedition" data-tile-expedition="">
      <div class="tile-peek__party">
        <span class="tile-peek__line">SCOUTS</span>
        <Stepper
          value={sc}
          available={held.scouts}
          onStep={step(setScouts, sc, held.scouts)}
          addLabel={(n) => `Send ${many(n, 'more scout')}`}
          removeLabel={(n) => `Send ${many(n, 'fewer scout')}`}
          addDisabled="no more scouts at home"
          removeDisabled="none chosen"
          valueClass="stat-value"
          data-party="scouts"
        />
        <span class="tile-peek__line">WARRIORS</span>
        <Stepper
          value={wa}
          available={held.warriors}
          onStep={step(setWarriors, wa, held.warriors)}
          addLabel={(n) => `Send ${many(n, 'more warrior')}`}
          removeLabel={(n) => `Send ${many(n, 'fewer warrior')}`}
          addDisabled="no more warriors at home"
          removeDisabled="none chosen"
          valueClass="stat-value"
          data-party="warriors"
        />
      </div>
      <Button
        verb="SEND"
        target="EXPEDITION"
        onPress={() => actions.startExpedition(sc, wa, { x: p.x, y: p.y })}
        disabled={why(plan.refusal)}
        cost={
          <>
            BACK IN {formatDuration(plan.durationMs).toUpperCase()}
            <Sep />
            RISK {plan.riskPercent}%
          </>
        }
        data-action="send-expedition"
      />
    </div>
  );
}

export const TILE_ACTIONS: readonly TileActionDef[] = [
  {
    id: 'expedition',
    // Any tile not yet claimed, hidden or seen (Story 6.5).
    applies: (p) => p.state !== 'home' && p.state !== 'claimed',
    render: (p, actions) => <ExpeditionAction key={`${p.x},${p.y}`} p={p} actions={actions} />,
  },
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
