import { useEffect, useRef, useState } from 'preact/hooks';
import type { ActionResult } from '../../actions';
import { ROLES, rolesForPhase, type RoleDef, type RoleId } from '../../data/content/roles';
import { nextActionBalance } from '../../data/balance/nextAction';
import {
  selectAssignedTotal,
  selectBuildings,
  selectEffectiveNestCapacity,
  selectFoodProductionPerSec,
  selectFoodUpkeepPerSec,
  selectFreeWorkers,
  selectNestCapacity,
  selectOutposts,
  selectOutpostsOpen,
  selectPhase,
  selectPriceTags,
  selectReallocation,
  selectWorkers,
  selectWorkersAssigned,
  selectWorkforceTotal,
  type MoveSource,
  type Reallocation,
} from '../../state/selectors';
import type { Phase } from '../../phases/phases';
import { formatFull, formatSheetRate } from '../../utils/format';
import { PRICE_TAG_COPY } from '../../data/content/verdicts';
import { digBalance } from '../../data/balance/dig';
import { HOUR_MS, MS_PER_SEC } from '../../data/constants';
import { Button } from '../primitives/Button';
import { MultiplierRow, Stepper, type Multiplier } from '../primitives/Stepper';
import { Row } from '../primitives/Row';
import { lockedTarget, type TargetLock } from '../shell/targetLock';
import { roleBar } from './roleBar';
import './wrkr.css';
import { Sep } from '../primitives/Deco';
import { foodLineDecimals, foodLineScaledNet } from '../shell/foodLine';

/** The actions WRKR uses (a subset of `Actions`). */
export interface WorkersActions {
  stepRole(role: RoleId, delta: number): ActionResult;
  moveWorkers(from: MoveSource, to: RoleId, count: number): ActionResult;
}

const NO_FREE = 'no free workers';
/** What a digger does (Story 9.2), read from the balance (never restated): adds to every DIG press, digs slowly alone. */
const DIG_TOOLTIP = `Each digger adds ${digBalance.pressPointsPerDigger} to every DIG press and digs about ${Math.round(digBalance.diggerPointsPerSec * HOUR_MS / MS_PER_SEC)} an hour alone. Tunnels dig faster. Diggers bring in stone.`;

const plural = (n: number, one: string) => (n === 1 ? `one ${one}` : `${n} ${one}s`);

export { foodLineDecimals };

/**
 * Food in, food eaten and the net, all per second (DESIGN.md → Upkeep readout).
 * All three share one precision and the net is worked out from the rounded
 * parts, so the line always adds up; a negative net is in `warn` with ▼.
 */
function UpkeepReadout() {
  const rawUp = selectFoodUpkeepPerSec.value;
  const rawProd = selectFoodProductionPerSec.value;
  const dec = foodLineDecimals(rawProd, rawUp);
  const scale = 10 ** dec;
  const upkeep = Math.round(rawUp * scale);
  const production = Math.round(rawProd * scale);
  const net = foodLineScaledNet(rawProd, rawUp);
  const show = (scaled: number) => (dec === 0 ? formatFull(scaled) : (scaled / scale).toFixed(dec));
  const trend = net < 0 ? 'down' : net > 0 ? 'up' : 'flat';
  const sign = net < 0 ? '−' : net > 0 ? '+' : '';
  return (
    <p class="wrkr-upkeep" data-upkeep="">
      FOOD IN +<span data-production-value="">{show(production)}</span>/S
      <Sep />
      EATEN −<span data-upkeep-value="">{show(upkeep)}</span>/S
      <Sep />
      <span class="wrkr-upkeep__net worker-summary-value" data-net="" data-trend={trend}>
        {trend === 'down' && <span aria-hidden="true">▼ </span>}NET {sign}
        {show(Math.abs(net))}/S
      </span>
    </p>
  );
}

/** `ASSIGNED a / total · FREE f`: Research counts toward the assigned total. */
function AssignedLine() {
  return (
    <p class="wrkr-line" data-assigned="">
      ASSIGNED {formatFull(selectAssignedTotal.value)} / {formatFull(selectWorkforceTotal.value)}
      <Sep />
      <span data-free="">FREE {formatFull(selectFreeWorkers.value)}</span>
    </p>
  );
}

/** Workers against the nest capacity, with the Warehouse's share. Keeps the legacy `.capacity-line`. */
function CapacityLine() {
  void selectBuildings.value;
  const cap = selectEffectiveNestCapacity.value;
  const bonus = cap - selectNestCapacity.value;
  return (
    <p class="wrkr-line capacity-line" data-capacity="">
      NEST {formatFull(selectWorkers.value)} / {formatFull(cap)}
      {bonus > 0 ? ` (+${formatFull(bonus)} WAREHOUSE)` : ''}
    </p>
  );
}

/** `OUTPOSTS <n> WORKERS ON <n> TILES` from Expansion on (Story 6.3): a button to FRONT → MAP, where they are posted. */
function OutpostsLine({ onOpenMap }: { onOpenMap?: () => void }) {
  if (!selectOutpostsOpen.value) return null;
  const o = selectOutposts.value;
  return (
    <p class="wrkr-line" data-outposts="">
      <button type="button" class="food-block__name" data-action="open-map" onClick={() => onOpenMap?.()}>
        OUTPOSTS {formatFull(o.workers)} WORKERS ON {formatFull(o.tiles)} TILES
      </button>
    </p>
  );
}

function RoleRow({ role, multiplier, actions }: { role: RoleDef; multiplier: Multiplier; actions: WorkersActions }) {
  const assigned = selectWorkersAssigned.value;
  const value = role.id === 'research' ? assigned.researchers : assigned[role.id];
  const free = selectFreeWorkers.value;
  const bar = roleBar(value, selectWorkforceTotal.value);
  // Story 11.4: what one more here does to the food, while a free worker can move.
  const tag = selectPriceTags.value.roles[role.id];
  return (
    <Row
      as="li"
      class="wrkr-role worker-role-row"
      data-role={role.id}
      data-tooltip={role.id === 'dig' ? DIG_TOOLTIP : undefined}
      // Story 12.3: the [+]'s reason on the row's line (the [−]'s says itself on a tap).
      reason={free === 0 ? NO_FREE : false}
      info={
        <>
          <span class="wrkr-role__label worker-role-label">{role.label}</span>
          <span class="wrkr-role__bar" data-role-bar="" aria-hidden="true">
            <span data-filled="">{'█'.repeat(bar.filled)}</span>
            <span class="wrkr-role__empty">{'·'.repeat(bar.empty)}</span>
          </span>
          <span class="wrkr-role__effect worker-role-desc">{role.effect}</span>
          {tag !== undefined && (
            <span class="wrkr-role__food" data-role-food="" data-warn={tag < 0 ? '' : undefined}>
              {PRICE_TAG_COPY.role(formatSheetRate(tag))}
            </span>
          )}
        </>
      }
      controls={
        <span class="role-controls">
          <Stepper
            value={value}
            available={value + free}
            multiplier={multiplier}
            onStep={(delta) => actions.stepRole(role.id, delta)}
            addLabel={(n) => `Add ${plural(n, role.worker)}`}
            removeLabel={(n) => `Remove ${plural(n, role.worker)}`}
            addDisabled={NO_FREE}
            removeDisabled={`no ${role.worker}s`}
            valueClass="stat-value role-count"
            data-role-stepper={role.id}
          />
        </span>
      }
    />
  );
}

/**
 * The WRKR tab (Story 1.23, UX-DR15): the upkeep readout, the assigned and
 * nest lines, one `×1 ×10 ×MAX` row, and one role row per role in the role
 * data (`data/content/roles.ts`). Every step applies at once through an
 * action; the readout follows on the same render. Hooks: `[data-role]`,
 * `.role-count` (kept from WorkerAssignment), `[data-role-bar]`, `[data-upkeep]`,
 * `[data-net][data-trend]`, `[data-assigned]`, `[data-free]`, `.capacity-line`, `[data-outposts]`.
 */
export function WorkersTab({ actions, onOpenMap }: { actions: WorkersActions; onOpenMap?: () => void }) {
  // Session UI state: the step size survives tab switches, not reloads.
  const [multiplier, setMultiplier] = useState<Multiplier>(1);
  const roles = rolesForPhase(selectPhase.value as Phase);
  return (
    <div class="wrkr" data-wrkr="">
      <h2 class="panel-title">WORKERS</h2>
      <UpkeepReadout />
      <AssignedLine />
      <CapacityLine />
      <OutpostsLine onOpenMap={onOpenMap} />
      <MultiplierRow value={multiplier} onChange={setMultiplier} />
      <ul class="wrkr-roles">
        {roles.map((r) => (
          <RoleRow key={r.id} role={r} multiplier={multiplier} actions={actions} />
        ))}
      </ul>
    </div>
  );
}

const labelOf = (id: RoleId) => ROLES.find((r) => r.id === id)?.label ?? id.toUpperCase();
const keyOf = (r: Reallocation | null) => (r ? `move:${r.from}:${r.to}` : 'none');

/**
 * WRKR's primary action (Story 1.23): the single most useful reallocation,
 * `> MOVE 4 TO GATHER`, or nothing. Like the next-action button (Story 1.21),
 * its target never changes under the thumb: it holds while pressed and for
 * the target-lock window after the last touch.
 */
export function WorkersPrimary({ actions, now = () => Date.now() }: { actions: WorkersActions; now?: () => number }) {
  const latest = selectReallocation.value;
  const shownRef = useRef<{ key: string; r: Reallocation | null } | null>(null);
  const lock = useRef<TargetLock>({ holding: false, lastTouchMs: null });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [, setWake] = useState(0);
  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );

  const shown = lockedTarget(shownRef.current, { key: keyOf(latest), r: latest }, lock.current, now(), nextActionBalance.targetLockMs);
  shownRef.current = shown;

  function touch(holding: boolean): void {
    lock.current = { holding, lastTouchMs: now() };
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = holding
      ? null
      : setTimeout(() => {
          timer.current = null;
          setWake((n) => n + 1);
        }, nextActionBalance.targetLockMs);
  }

  const r = shown.r;
  if (!r) return null;
  const from = r.from === 'free' ? 'the free workers' : labelOf(r.from).toLowerCase();
  return (
    <div
      class="wrkr-primary"
      data-reallocate={r.rule}
      onPointerDownCapture={() => touch(true)}
      onPointerUpCapture={() => touch(false)}
      onPointerCancelCapture={() => touch(false)}
      onPointerLeave={() => {
        if (lock.current.holding) touch(false);
      }}
    >
      <Button
        variant="primary"
        verb="MOVE"
        target={`${formatFull(r.count)} TO ${labelOf(r.to)}`}
        // Short: the count and where they go, one word (`12→DIG`), so a cut never loses the destination.
        shortTarget={`${formatFull(r.count)}→${labelOf(r.to)}`}
        label={`Move ${r.count} from ${from} to ${labelOf(r.to).toLowerCase()}`}
        onPress={() => actions.moveWorkers(r.from, r.to, r.count)}
        data-action="reallocate"
        data-reallocate-from={r.from}
        data-reallocate-to={r.to}
      />
    </div>
  );
}
