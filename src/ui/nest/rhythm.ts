import { signal } from '@preact/signals';
import { rhythmBalance } from '../../data/balance/rhythm';

/**
 * The DIG rhythm (Story 9.20): a session store in the UI, never game state and
 * never saved: a reload starts from zero, and hiding the page or returning to
 * it drops it (`main.tsx`'s lifecycle binding), so it counts foreground time only. `DigButton` asks for the
 * step a press lands on (`pressRhythm`) and passes it to `actions.dig`, whose
 * system clamps it to the cap.
 */

/**
 * The step a press lands on: one more than `step` when it comes inside the
 * window after the last press (`lastAt`), up to the cap; zero for the first
 * press, a press too soon (mashing) or too late (a pause). Pure.
 */
export function nextRhythmStep(step: number, lastAt: number | null, now: number): number {
  if (lastAt === null) return 0;
  const gap = now - lastAt;
  if (gap < rhythmBalance.windowMs.min || gap > rhythmBalance.windowMs.max) return 0;
  return Math.min(rhythmBalance.maxSteps, Math.max(0, Math.floor(step)) + 1);
}

/** The rhythm now: what the hint shows (`RHYTHM ×n`). */
export const rhythm = signal(0);
let lastAt: number | null = null;

/** Foreground time in ms. */
const now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

let lapse: ReturnType<typeof setTimeout> | null = null;

/** A press of the player's own: advances the rhythm and returns the step the press lands on. Once the window passes with no press, the hint drops it. */
export function pressRhythm(at: number = now()): number {
  rhythm.value = nextRhythmStep(rhythm.value, lastAt, at);
  lastAt = at;
  if (lapse !== null) clearTimeout(lapse);
  lapse = rhythm.value > 0 ? setTimeout(() => resetRhythm(), rhythmBalance.windowMs.max + 1) : null;
  return rhythm.value;
}

/** Drop the rhythm (a refused press, a hidden page or a return, the beat lapsing, tests). */
export function resetRhythm(): void {
  if (lapse !== null) clearTimeout(lapse);
  lapse = null;
  rhythm.value = 0;
  lastAt = null;
}
