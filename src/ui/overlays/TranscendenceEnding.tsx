import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ReadonlySignal } from '@preact/signals';
import { TRANSCENDENCE_COPY, TRANSCENDENCE_LINES } from '../../data/content/finale';
import { transcendenceEndingBalance as B } from '../../data/balance/finale';
import type { OverlayController } from '../shell/OverlayController';
import './Finale.css';

/**
 * The Transcendence ending (Story 7.8, FR51, UX-DR46): on the commit into
 * Transcendence, a full-screen overlay of its own kind (ADR 0014). The colony,
 * drawn as its name's characters, breaks apart and scatters; then the lines
 * close the endgame on `THE SWARM IS EVERYWHERE NOW.`. The first line shows
 * from the start, and from then on SKIP (or Enter, Space, Esc) jumps to the
 * last frame, where CONTINUE ends it. Under reduced motion it is a still frame
 * of every line. The overlay layer holds every sheet and decision while it
 * plays. It never replays the Expansion victory and writes nothing.
 * Hooks: `[data-overlay="transcendence"][data-stage="hold|scatter|lines|end"]`,
 * `[data-transcend-char]`, `[data-transcend-line]`, `[data-transcend-skip]`,
 * `[data-action="end-transcendence"]`.
 */

export type TranscendenceStage = 'hold' | 'scatter' | 'lines' | 'end';

/** When each stage starts, from the ending's first frame (ms). */
export const TRANSCENDENCE_TIMES = {
  scatter: B.holdMs,
  lines: B.holdMs + B.scatterMs,
  end: B.holdMs + B.scatterMs + (TRANSCENDENCE_LINES.length - 1) * B.lineMs,
} as const;

const ACT_KEYS = new Set(['Enter', ' ', 'Spacebar', 'Escape']);
const CHARS = [...TRANSCENDENCE_COPY.colony];

/** Where character `i` flies: a fixed direction per character, so the scatter is the same every time. */
function flight(i: number): { readonly dx: string; readonly dy: string } {
  const angle = (i / CHARS.length) * 2 * Math.PI + i;
  return { dx: `${(Math.cos(angle) * B.scatterRem).toFixed(2)}rem`, dy: `${(Math.sin(angle) * B.scatterRem).toFixed(2)}rem` };
}

export function TranscendenceEnding({ reducedMotion, done }: { reducedMotion: boolean; done: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<TranscendenceStage>(reducedMotion ? 'end' : 'hold');
  const [line, setLine] = useState(reducedMotion ? TRANSCENDENCE_LINES.length - 1 : 0);
  const stageRef = useRef(stage);
  stageRef.current = stage;
  const ended = useRef(false);

  const toEnd = () => {
    stageRef.current = 'end';
    setLine(TRANSCENDENCE_LINES.length - 1);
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

  useLayoutEffect(() => {
    if (reducedMotion) return;
    const timers = [
      setTimeout(() => stageRef.current !== 'end' && setStage('scatter'), TRANSCENDENCE_TIMES.scatter),
      setTimeout(() => stageRef.current !== 'end' && setStage('lines'), TRANSCENDENCE_TIMES.lines),
      ...TRANSCENDENCE_LINES.slice(1).map((_, k) => setTimeout(() => setLine((n) => Math.max(n, k + 1)), TRANSCENDENCE_TIMES.lines + k * B.lineMs)),
      setTimeout(() => act.current.toEnd(), TRANSCENDENCE_TIMES.end),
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

  const lines = TRANSCENDENCE_LINES.slice(0, stage === 'hold' || stage === 'scatter' ? 1 : line + 1);
  return (
    <div
      ref={root}
      class="transcend"
      role="dialog"
      aria-modal="true"
      aria-label={TRANSCENDENCE_COPY.title}
      tabIndex={-1}
      data-overlay="transcendence"
      data-palette="transcendence"
      data-stage={stage}
      data-reduced={reducedMotion ? '' : undefined}
      onClick={(e) => e.stopPropagation()}
    >
      <div class="transcend__scene" aria-hidden="true">
        {CHARS.map((ch, i) => {
          const f = flight(i);
          return (
            <span key={i} class="transcend__char" data-transcend-char="" style={{ '--dx': f.dx, '--dy': f.dy }}>
              {ch === ' ' ? ' ' : ch}
            </span>
          );
        })}
      </div>
      <div class="transcend__lines" aria-live="polite">
        {lines.map((l) => (
          <p key={l} class="transcend__line" data-transcend-line="">
            {l}
          </p>
        ))}
      </div>
      {stage === 'end' ? (
        <button type="button" class="transcend__close" data-action="end-transcendence" onClick={finish}>
          <span aria-hidden="true">[ </span>
          {TRANSCENDENCE_COPY.close}
          <span aria-hidden="true"> ]</span>
        </button>
      ) : (
        <button type="button" class="transcend__skip" data-transcend-skip="" onClick={toEnd}>
          {TRANSCENDENCE_COPY.skip}
        </button>
      )}
    </div>
  );
}

export interface TranscendenceDeps {
  overlays: OverlayController;
  reducedMotion: ReadonlySignal<boolean>;
  /** Subscribe to the commit into Transcendence; returns the unsubscribe. */
  onTranscend: (run: () => void) => () => void;
  /** Runs once the ending closes: LOG → LEGACY, with prestige offered (decision #66). */
  afterEnd?: () => void;
}

/**
 * Plays the Transcendence ending on every commit into Transcendence (it is a
 * loop: each one earns its ending), after the event's delivery (a
 * microtask, AR18). It writes no state: no victory, no flag.
 */
export function bindTranscendence(deps: TranscendenceDeps): () => void {
  return deps.onTranscend(() => {
    queueMicrotask(() => {
      deps.overlays.show({
        kind: 'transcendence',
        render: (done) => <TranscendenceEnding reducedMotion={deps.reducedMotion.peek()} done={done} />,
        onEnd: deps.afterEnd,
      });
    });
  });
}
