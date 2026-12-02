import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import type { OverlayController } from '../shell/OverlayController';
import { isModal, type SheetController } from '../shell/SheetController';
import { NestScene } from '../scenes/NestScene';
import { Button } from '../primitives/Button';
import { Sep } from '../primitives/Deco';
import { useThrottledSignal } from '../primitives/throttledSignal';
import {
  selectAutoEggRate,
  selectAutomationShown,
  selectAutomationTarget,
  selectFinds,
  selectFreeWorkers,
  selectIntruder,
  selectIntruderMark,
  selectNestView,
  selectNewestFind,
  selectPhase,
  selectRoomJobRows,
  selectWorkersAssigned,
} from '../../state/selectors';
import { Phase } from '../../phases/phases';
import { rolesForPhase, type RoleId } from '../../data/content/roles';
import { ROOM_JOBS, roomJobReason } from '../../data/content/roomJobs';
import { INTRUDER_COPY } from '../../data/content/intruders';
import { FIND_COPY, FIND_KINDS } from '../../data/content/finds';
import { sceneBalance } from '../../data/balance/scene';
import { formatFull } from '../../utils/format';
import { formatAway } from '../sheets/OfflineSummarySheet';
import type { RoomJobActions } from '../sheets/RoomJobSheet';
import { selectResources, type RoomJobChange } from '../../state/selectors';
import './NestCloseUp.css';

/** The parts of the nest the close-up shows (Story 9.27). */
export type NestPart = 'queen' | 'brood' | 'workers' | 'rooms' | 'intruder' | 'finds';

const PART_LABELS: Readonly<Record<NestPart, string>> = {
  queen: 'QUEEN',
  brood: 'BROOD',
  workers: 'WORKERS',
  rooms: 'ROOMS',
  intruder: 'INTRUDER',
  finds: 'FINDS',
};

function Line({ children }: { children: ComponentChildren }) {
  return <p class="nest-closeup__line">{children}</p>;
}

function QueenFacts() {
  const perMin = Math.floor(selectAutoEggRate.value * 60);
  return (
    <Line>
      {perMin > 0 ? (
        <>
          THE QUEEN LAYS <span data-closeup-count="eggs-a-minute">{formatFull(perMin)}</span> EGGS A MINUTE
        </>
      ) : (
        <>THE QUEEN LAYS AN EGG EACH TIME YOU TAP HER</>
      )}
    </Line>
  );
}

function BroodFacts() {
  const v = selectNestView.value;
  const shown = selectAutomationShown('lay').value;
  const keep = selectAutomationTarget('lay').value;
  return (
    <Line>
      <span data-closeup-count="eggs">{formatFull(v.eggs)}</span> EGGS
      <Sep />
      <span data-closeup-count="larvae">{formatFull(v.larvae)}</span> LARVAE
      {shown && (
        <>
          <Sep />
          KEEP <span data-closeup-count="keep">{formatFull(keep)}</span>
        </>
      )}
    </Line>
  );
}

function WorkerFacts() {
  const v = selectNestView.value;
  const phase = selectPhase.value as Phase;
  const assigned = selectWorkersAssigned.value;
  const onRole = (id: RoleId): number => (id === 'research' ? assigned.researchers : (assigned[id] ?? 0));
  const roles = phase === Phase.EGG_LAYING ? [] : rolesForPhase(phase);
  return (
    <>
      <Line>
        <span data-closeup-count="workers">{formatFull(v.workers)}</span> WORKERS
      </Line>
      {roles.length > 0 && (
        <Line>
          {roles.map((r) => (
            <span key={r.id}>
              {r.label} <span data-closeup-count={r.id}>{formatFull(onRole(r.id))}</span>
              <Sep />
            </span>
          ))}
          FREE <span data-closeup-count="free">{formatFull(selectFreeWorkers.value)}</span>
        </Line>
      )}
    </>
  );
}

const refusal = (c: RoomJobChange): string | false => roomJobReason(c, selectResources.peek().stone);
const costOf = (c: RoomJobChange): string => (c.stone === 0 ? 'FREE' : `${formatFull(c.stone)} STONE`);

/** Room groups by job, and the job change of Story 9.14 done here (sheets wait while an overlay is up). */
function RoomFacts({ actions }: { actions?: RoomJobActions }) {
  const rows = selectRoomJobRows.value;
  return (
    <>
      <Line>
        {rows.jobs.map((r) => (
          <span key={r.id}>
            <span data-closeup-rooms={r.id}>{formatFull(r.rooms)}</span> {ROOM_JOBS.find((j) => j.id === r.id)?.label ?? r.id.toUpperCase()}
            <Sep />
          </span>
        ))}
        <span data-closeup-rooms="plain">{formatFull(rows.plain)}</span> PLAIN
      </Line>
      {actions && (
        <div class="nest-closeup__jobs">
          {rows.jobs.map((r) => {
            const label = ROOM_JOBS.find((j) => j.id === r.id)?.label ?? r.id.toUpperCase();
            return (
              <div key={r.id} class="nest-closeup__job" data-closeup-job={r.id}>
                <Button verb="+" target={label} cost={costOf(r.add)} disabled={refusal(r.add)} data-closeup-job-add={r.id} onPress={() => actions.setRoomJob('plain', r.id)} />
                <Button verb="−" target={label} cost={costOf(r.remove)} disabled={refusal(r.remove)} data-closeup-job-remove={r.id} onPress={() => actions.setRoomJob(r.id, 'plain')} />
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

function IntruderFacts() {
  const i = selectIntruder.value;
  if (!i) return <Line>NO INTRUDER IN THE NEST.</Line>;
  const c = INTRUDER_COPY[i.kind];
  return (
    <>
      <Line>
        {c.name} {c.where}
      </Line>
      <Line>
        <span data-intruder-fact="takes">
          TAKES {i.perMinute} {c.unit} A MINUTE
        </span>
        <Sep />
        <span data-intruder-fact="stays">LEAVES IN {formatAway(i.stayMs).toUpperCase()}</span>
        <Sep />
        <span data-intruder-fact="guards">
          {i.guards} {i.guards === 1 ? 'GUARD' : 'GUARDS'}
        </span>
      </Line>
      <Line>MORE GUARDS DRIVE IT OUT SOONER AND CUT WHAT IT TAKES.</Line>
    </>
  );
}

function FindFacts() {
  const counts = selectFinds.value;
  return (
    <Line>
      {FIND_KINDS.map((k, i) => (
        <span key={k}>
          {i > 0 && <Sep />}
          <span data-closeup-finds={k}>{formatFull(counts[k])}</span> {FIND_COPY[k].name.replace(/^AN? /, '')}
        </span>
      ))}
    </Line>
  );
}

export interface NestCloseUpProps {
  readonly done: () => void;
  readonly initial?: NestPart;
  readonly roomJobs?: RoomJobActions;
  /** Story 11.5: a tap on the intruder chases it; its INTRUDER part button keeps its facts. */
  readonly chase?: () => { readonly ok: boolean };
}

/**
 * The nest close-up (Story 9.27, FR71, UX-DR52): a full-screen view of the nest
 * in the overlay layer, the scene drawn larger (scrollable when taller than
 * the screen) with every part a labelled button; the part's facts show in the
 * panel at the bottom, from the selectors. The game runs on underneath. CLOSE
 * sits in the thumb zone; the close shortcut (Escape) closes it too. Focus
 * stays inside while it is open and goes back to what opened it.
 *
 * Hooks: `[data-nest-closeup]`, `button[data-closeup-part=<part>]`
 * (`aria-pressed`), `[data-closeup-panel=<part>]`, `[data-closeup-close]`.
 */
export function NestCloseUp({ done, initial = 'workers', roomJobs, chase }: NestCloseUpProps) {
  const [part, setPart] = useState<NestPart>(initial);
  const view = useThrottledSignal(selectNestView, sceneBalance.viewRefreshMs);
  const intruder = selectIntruderMark.value;
  const phase1 = selectPhase.value === Phase.EGG_LAYING;
  const closeRef = useRef<HTMLButtonElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  // Focus (ADR 0023): into the view on open, kept inside it (Tab wraps), back to what opened it on close.
  // Escape goes through the close shortcut (`ui/shell/shortcuts.ts`, ADR 0021).
  useEffect(() => {
    const back = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // The game behind it can't be reached while it is open (it keeps running).
    const shell = document.querySelector<HTMLElement>('[data-shell]');
    const wasInert = shell?.hasAttribute('inert') ?? false;
    shell?.setAttribute('inert', '');
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || !rootRef.current) return;
      const items = [...rootRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), [tabindex]:not([tabindex="-1"])')];
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (shell && !wasInert) shell.removeAttribute('inert');
      if (back?.isConnected) back.focus();
    };
  }, []);
  const parts: NestPart[] = ['queen', 'brood', 'workers', ...(phase1 ? [] : (['rooms'] as NestPart[])), ...(intruder ? (['intruder'] as NestPart[]) : []), ...(phase1 ? [] : (['finds'] as NestPart[]))];
  return (
    <div class="nest-closeup" role="dialog" aria-modal="true" aria-label="The nest, close up" data-nest-closeup="" ref={rootRef}>
      <div class="nest-closeup__scroll">
        <NestScene
          defs={false}
          view={view.value}
          onChamber={(id) => setPart(id)}
          find={selectNewestFind.value}
          intruder={phase1 ? null : intruder}
          intruderChases={!!chase}
          onIntruder={() => {
            if (chase) chase();
            setPart('intruder');
          }}
        />
      </div>
      <div class="nest-closeup__parts" role="group" aria-label="Parts of the nest">
        {parts.map((p) => (
          <button
            key={p}
            type="button"
            class="nest-closeup__part"
            data-closeup-part={p}
            aria-pressed={p === part ? 'true' : 'false'}
            onClick={() => setPart(p)}
            ref={(el) => {
              // The selected part stays in view in the one scrolling row (Story 12.4).
              if (el && p === part) el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
            }}
          >
            {PART_LABELS[p]}
          </button>
        ))}
      </div>
      <div class="nest-closeup__panel" data-closeup-panel={part}>
        <p class="nest-closeup__head">{PART_LABELS[part]}</p>
        {part === 'queen' && <QueenFacts />}
        {part === 'brood' && <BroodFacts />}
        {part === 'workers' && <WorkerFacts />}
        {part === 'rooms' && <RoomFacts actions={roomJobs} />}
        {part === 'intruder' && <IntruderFacts />}
        {part === 'finds' && <FindFacts />}
      </div>
      <button ref={closeRef} type="button" class="nest-closeup__close" data-closeup-close="" onClick={done}>
        CLOSE
      </button>
    </div>
  );
}

/**
 * Open the close-up (Story 9.27) on `part`: never over a modal sheet (a
 * decision waits for no one, so the close-up doesn't open); an open peek
 * closes first; other sheets wait while it is up (the overlay hold, ADR 0014).
 * Returns the overlay id, or null when it can't open now.
 */
export function openNestCloseUp(
  overlays: OverlayController,
  sheets: SheetController,
  opts: { part?: NestPart; roomJobs?: RoomJobActions; chase?: () => { readonly ok: boolean } } = {},
): number | null {
  const open = sheets.state.peek().open;
  if (open && isModal(open.priority)) return null;
  if (open) sheets.close(open.id);
  return overlays.show({ kind: 'nest-closeup', render: (done) => <NestCloseUp done={done} initial={opts.part} roomJobs={opts.roomJobs} chase={opts.chase} /> });
}
