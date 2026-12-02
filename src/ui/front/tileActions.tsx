import type { ComponentChildren } from 'preact';
import type { ActionResult } from '../../actions';
import type { BattleResult } from '../../state/queries';
import { MATCHUP_LINES } from '../../data/content/enemies';
import type { TilePeek } from '../../state/selectors';
import { selectExpeditionPlan, selectExpeditionRows, selectForayCharges, selectForayPlan, selectForayPool, selectFreeWorkers, selectSoldiers } from '../../state/selectors';
import { useState } from 'preact/hooks';
import { formatDuration } from '../../utils/format';
import { formatFull } from '../../utils/format';
import { Button } from '../primitives/Button';
import { Sep } from '../primitives/Deco';
import { Stepper } from '../primitives/Stepper';
import { Row } from '../primitives/Row';
import { backIn } from './ExpeditionsSection';
import { refusalReason } from '../../data/content/refusals';

/** The actions a tile's peek can call (a subset of `Actions`). */
export interface TileActions {
  claimTile(x: number, y: number): ActionResult;
  postWorkers(tile: { readonly x: number; readonly y: number }, delta: number): ActionResult;
  startExpedition(scouts: number, warriors: number, tile: { readonly x: number; readonly y: number }): ActionResult;
  raidNest(tile: { readonly x: number; readonly y: number }): ActionResult<BattleResult>;
  sendForay(tile: { readonly x: number; readonly y: number }, party: number): ActionResult;
}

/** What the peek shows after a raid (Story 6.6): the battle summary, opened by the map's host. */
export type OnRaid = (result: BattleResult, enemyName: string) => void;

/** A refusal as a control's reason (Story 12.3's copy table). */
const why = (r: string | null): string | false => refusalReason(r);

/** Every slot out (Story 12.3): `no free slots · back in 14m`, the soonest party's return. */
function slotsFullReason(): string {
  const soonest = Math.min(...selectExpeditionRows.peek().map((r) => r.backInSec));
  return Number.isFinite(soonest) ? `${refusalReason('slots_full')} · ${backIn(soonest).toLowerCase()}` : (refusalReason('slots_full') as string);
}

/**
 * One action a tile's peek lists (Story 6.4): shown when it applies to the
 * tile, with its price or the reason it can't be done: EXPEDITION (Story
 * 6.5), RAID (Story 6.6), CLAIM, the outpost stepper.
 */
export interface TileActionDef {
  readonly id: string;
  readonly applies: (peek: TilePeek) => boolean;
  readonly render: (peek: TilePeek, actions: TileActions, onRaid?: OnRaid) => ComponentChildren;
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
        <Row
          class="tile-peek__party-row"
          reason={sc >= held.scouts ? 'no more scouts at home' : false}
          info={<span class="tile-peek__line">SCOUTS</span>}
          controls={
            <Stepper
              value={sc}
              available={held.scouts}
              onStep={step(setScouts, sc, held.scouts)}
              addLabel={(n) => `Send ${many(n, 'more scout')}`}
              removeLabel={(n) => `Send ${many(n, 'fewer scout')}`}
              addDisabled="no more scouts at home"
              removeDisabled="no one chosen"
              valueClass="stat-value"
              data-party="scouts"
            />
          }
        />
        <Row
          class="tile-peek__party-row"
          reason={wa >= held.warriors ? 'no more warriors at home' : false}
          info={<span class="tile-peek__line">WARRIORS</span>}
          controls={
            <Stepper
              value={wa}
              available={held.warriors}
              onStep={step(setWarriors, wa, held.warriors)}
              addLabel={(n) => `Send ${many(n, 'more warrior')}`}
              removeLabel={(n) => `Send ${many(n, 'fewer warrior')}`}
              addDisabled="no more warriors at home"
              removeDisabled="no one chosen"
              valueClass="stat-value"
              data-party="warriors"
            />
          }
        />
      </div>
      <Button
        verb="SEND"
        target="EXPEDITION"
        onPress={() => actions.startExpedition(sc, wa, { x: p.x, y: p.y })}
        disabled={plan.refusal === 'slots_full' ? slotsFullReason() : why(plan.refusal)}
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

/**
 * FORAY (Story 10.3, decisions #95–#96): a party from this outpost on a short
 * trip. A `[−] N [+]` stepper for the party (up to the workers posted), then
 * SEND with what it would bring, its risk and the charges left. The party is
 * session UI state; nothing leaves until SEND.
 */
function ForayAction({ p, actions }: { p: TilePeek; actions: TileActions }) {
  const posted = p.outpost?.posted ?? 0;
  // Null until the player steps it: then one worker, as soon as the outpost has one.
  const [party, setParty] = useState<number | null>(null);
  const n = Math.max(0, Math.min(party ?? 1, posted));
  const index = p.y * 8 + p.x;
  const plan = selectForayPlan(index, n).value;
  const left = selectForayCharges.value;
  const charges = left === 1 ? '1 CHARGE' : `${formatFull(left)} CHARGES`;
  // No charge: say when the next one comes (the pool line has it too).
  const reason = plan.refusal === 'not_ready' ? `no charge, next in ${formatDuration(selectForayPool.peek().nextInMs ?? 0)}` : why(plan.refusal);
  const brings = `+${formatFull(plan.loot)} ${(plan.resource ?? '').toUpperCase()}`;
  return (
    <div class="tile-peek__foray" data-tile-foray="">
      <div class="tile-peek__party">
        <Row
          class="tile-peek__party-row"
          reason={n >= posted ? 'no more posted here' : false}
          info={<span class="tile-peek__line">FORAY PARTY</span>}
          controls={
            <Stepper
              value={n}
              available={posted}
              onStep={(delta) => {
              const next = n + delta;
              if (!Number.isInteger(delta) || next < 0 || next > posted) return { ok: false };
              setParty(next);
              return { ok: true };
              }}
              addLabel={(k) => `Send ${plural(k)} more`}
              removeLabel={(k) => `Send ${plural(k)} fewer`}
              addDisabled="no more posted here"
              removeDisabled="no one chosen"
              valueClass="stat-value"
              data-party="foray"
            />
          }
        />
      </div>
      {reason && (
        // While SEND gives its reason (the button then hides its cost), the plan stays in view.
        <p class="tile-peek__line" data-foray-plan="">
          {brings}
          <Sep />
          RISK {plan.riskPercent}%
        </p>
      )}
      <Button
        verb="SEND"
        target="FORAY"
        onPress={() => actions.sendForay({ x: p.x, y: p.y }, n)}
        disabled={reason}
        cost={
          <>
            {brings}
            <Sep />
            RISK {plan.riskPercent}%
            <Sep />
            {charges}
          </>
        }
        data-action="send-foray"
      />
    </div>
  );
}

export const TILE_ACTIONS: readonly TileActionDef[] = [
  {
    id: 'raid',
    // A seen enemy nest not yet taken (Story 6.6): its enemy, its trait and the read of the fight, before the raid.
    applies: (p) => p.raid !== null,
    render: (p, actions, onRaid) => {
      const r = p.raid!;
      return (
        <div class="tile-peek__raid" data-tile-raid={r.rival ? 'rival' : 'nest'}>
          <p class="tile-peek__line" data-raid-enemy="">
            {r.rival ? 'THE RIVAL QUEEN: ' : ''}
            {r.title}
          </p>
          <p class="tile-peek__line">{r.traitLine}</p>
          <p class="tile-peek__line" data-raid-matchup={r.matchup}>
            {MATCHUP_LINES[r.matchup]}
          </p>
          <Button
            verb="RAID"
            target="NEST"
            onPress={() => {
              const res = actions.raidNest({ x: p.x, y: p.y });
              if (res.ok && res.value) onRaid?.(res.value, r.title);
              return res;
            }}
            disabled={why(r.refusal)}
            cost={`${formatFull(r.soldiers)} SOLDIERS`}
            data-action="raid-nest"
          />
        </div>
      );
    },
  },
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
    id: 'foray',
    // A worked or workable outpost (Story 10.3): from Expansion on, the peek only exists then.
    applies: (p) => p.outpost !== null,
    render: (p, actions) => <ForayAction key={`${p.x},${p.y}`} p={p} actions={actions} />,
  },
  {
    id: 'outpost',
    applies: (p) => p.outpost !== null,
    render: (p, actions) => {
      const o = p.outpost!;
      const free = selectFreeWorkers.value;
      return (
        <Row
          class="tile-peek__outpost"
          data-tile-outpost=""
          reason={o.posted >= Math.min(o.cap, o.posted + free) ? why(o.addRefusal) || 'at capacity' : false}
          info={
            <span class="tile-peek__line">
              OUTPOST {formatFull(o.posted)} OF {formatFull(o.cap)} WORKERS
            </span>
          }
          controls={
            <Stepper
              value={o.posted}
              available={Math.min(o.cap, o.posted + free)}
              onStep={(delta) => actions.postWorkers({ x: p.x, y: p.y }, delta)}
              addLabel={(n) => `Post ${plural(n)} here`}
              removeLabel={(n) => `Call back ${plural(n)}`}
              addDisabled={why(o.addRefusal) || 'at capacity'}
              removeDisabled={why(o.removeRefusal) || 'no workers posted'}
              valueClass="stat-value"
              data-outpost-stepper={`${p.x},${p.y}`}
            />
          }
        />
      );
    },
  },
];
