import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ReadonlySignal } from '@preact/signals';
import { ENDING_COPY, ENDING_LINES } from '../../data/content/ending';
import { endingBalance as B } from '../../data/balance/ending';
import { territoryBalance } from '../../data/balance/territory';
import type { OverlayController } from '../shell/OverlayController';
import './Ending.css';

/**
 * The ending (Story 6.10, FR51, UX-DR53): once the surface is won, a full
 * screen overlay (its own kind, ADR 0014) closes the main game. The map fills
 * with the colony's colour a tile at a time, outward from home; the scene
 * pulls back; the lines close the story. The first line shows from the start,
 * and from then on SKIP (or Enter, Space, Esc) jumps to the last frame, where
 * CONTINUE ends it. Under reduced motion it is a still frame of every line.
 * The overlay layer holds every sheet and decision while it plays.
 * Hooks: `[data-overlay="ending"][data-stage="fill|pull|lines|end"]`,
 * `[data-ending-tile]`, `[data-ending-line]`, `[data-ending-skip]`, `[data-action="end-ending"]`.
 */

export type EndingStage = 'fill' | 'pull' | 'lines' | 'end';

const GRID = 8;
const HOME = territoryBalance.home;
/** Tiles in fill order: nearest home first (8-directional steps), then map order. */
const FILL_ORDER: readonly number[] = Array.from({ length: GRID * GRID }, (_, i) => i).sort((a, b) => {
  const d = (i: number) => Math.max(Math.abs((i % GRID) - HOME.x), Math.abs(Math.floor(i / GRID) - HOME.y));
  return d(a) - d(b) || a - b;
});

/** When each stage starts, from the ending's first frame (ms). */
export const ENDING_TIMES = {
  pull: FILL_ORDER.length * B.tileMs,
  lines: FILL_ORDER.length * B.tileMs + B.pullBackMs,
  end: FILL_ORDER.length * B.tileMs + B.pullBackMs + (ENDING_LINES.length - 1) * B.lineMs,
} as const;

const ACT_KEYS = new Set(['Enter', ' ', 'Spacebar', 'Escape']);

export function Ending({ reducedMotion, done }: { reducedMotion: boolean; done: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<EndingStage>(reducedMotion ? 'end' : 'fill');
  const [filled, setFilled] = useState(reducedMotion ? FILL_ORDER.length : 0);
  const [line, setLine] = useState(reducedMotion ? ENDING_LINES.length - 1 : 0);
  const stageRef = useRef(stage);
  stageRef.current = stage;
  const ended = useRef(false);

  const toEnd = () => {
    stageRef.current = 'end';
    setFilled(FILL_ORDER.length);
    setLine(ENDING_LINES.length - 1);
    setStage('end');
  };
  const finish = () => {
    if (ended.current) return;
    ended.current = true;
    done();
  };
  const act = useRef({ toEnd, finish });
  act.current = { toEnd, finish };

  useLayoutEffect(() => root.current?.focus(), []);

  // The fill, the pull back, the lines: timers from the first frame drawn.
  useLayoutEffect(() => {
    if (reducedMotion) return;
    const timers = [
      ...FILL_ORDER.map((_, k) => setTimeout(() => setFilled((n) => Math.max(n, k + 1)), k * B.tileMs)),
      setTimeout(() => stageRef.current !== 'end' && setStage('pull'), ENDING_TIMES.pull),
      setTimeout(() => stageRef.current !== 'end' && setStage('lines'), ENDING_TIMES.lines),
      ...ENDING_LINES.slice(1).map((_, k) => setTimeout(() => setLine((n) => Math.max(n, k + 1)), ENDING_TIMES.lines + k * B.lineMs)),
      setTimeout(() => act.current.toEnd(), ENDING_TIMES.end),
    ];
    return () => timers.forEach(clearTimeout);
  }, [reducedMotion]);

  // Swallows every key; Enter, Space and Esc skip to the end, then close.
  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat || !ACT_KEYS.has(e.key)) return;
      if (stageRef.current === 'end') act.current.finish();
      else act.current.toEnd();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const shown = new Set(FILL_ORDER.slice(0, filled));
  // The lines so far: the first from the start (with the fill), then one more each hold.
  const lines = ENDING_LINES.slice(0, stage === 'fill' || stage === 'pull' ? 1 : line + 1);
  return (
    <div
      ref={root}
      class="ending"
      role="dialog"
      aria-modal="true"
      aria-label={ENDING_COPY.title}
      tabIndex={-1}
      data-overlay="ending"
      data-palette="expansion"
      data-stage={stage}
      data-reduced={reducedMotion ? '' : undefined}
      onClick={(e) => e.stopPropagation()}
    >
      <div class="ending__scene" aria-hidden="true">
        <div class="ending__map">
          {Array.from({ length: GRID * GRID }, (_, i) => (
            <span key={i} class="ending__tile" data-ending-tile={shown.has(i) ? 'filled' : 'empty'} />
          ))}
        </div>
      </div>
      <div class="ending__lines" aria-live="polite">
        {lines.map((l) => (
          <p key={l} class="ending__line" data-ending-line="">
            {l}
          </p>
        ))}
      </div>
      {stage === 'end' ? (
        <button type="button" class="ending__close" data-action="end-ending" onClick={finish}>
          <span aria-hidden="true">[ </span>
          {ENDING_COPY.close}
          <span aria-hidden="true"> ]</span>
        </button>
      ) : (
        <button type="button" class="ending__skip" data-ending-skip="" onClick={toEnd}>
          {ENDING_COPY.skip}
        </button>
      )}
    </div>
  );
}

export interface EndingDeps {
  overlays: OverlayController;
  reducedMotion: ReadonlySignal<boolean>;
  /** Whether this save has had its ending (`lifetime.endingSeen`). */
  seen: () => boolean;
  /** Records that it played (`actions.markEndingSeen`), as it starts. */
  markSeen: () => void;
  /** Runs once the ending closes (Story 6.11: the choice to prestige or keep playing). */
  afterEnd?: () => void;
  /** Subscribe to the victory (the bus's `victory`); returns the unsubscribe. */
  onVictory: (run: () => void) => () => void;
}

/**
 * Plays the ending on the victory, once per save (marked as it starts, so an
 * ending left mid-way never replays). The mark is an action, run after the
 * event's delivery (a microtask): a listener never writes state (AR18).
 */
export function bindEnding(deps: EndingDeps): () => void {
  return deps.onVictory(() => {
    queueMicrotask(() => {
      if (deps.seen()) return;
      deps.markSeen();
      deps.overlays.show({ kind: 'ending', render: (done) => <Ending reducedMotion={deps.reducedMotion.peek()} done={done} />, onEnd: deps.afterEnd });
    });
  });
}
