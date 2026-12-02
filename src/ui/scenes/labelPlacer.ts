/**
 * The nest scene's label placer (Story 12.6, UX-DR57, ADR 0055): a pure
 * function from the chambers, the other controls and each label's measured
 * sizes to where each label goes. No DOM, no state: `NestScene` measures and
 * draws, this decides.
 *
 * Rules (each label in order, so earlier labels win the space):
 * - its visible plate sits inside its chamber (all four corners in the ellipse);
 * - its hit area (the plate, grown to at least 44 × 44 px, centred on it, or
 *   shifted to stay inside the stage while still holding the plate) may reach
 *   past the chamber, but never overlaps another control's hit area or a label
 *   placed before it;
 * - the long form first, then the short form; when neither fits, the label goes
 *   to the text line under the scene. A label is never dropped.
 *
 * Positions are tried from the chamber's centre outwards, so a label that fits
 * there stays where the player expects it.
 */

/** A tap target is at least this big (WCAG 2.5.5 / UX-DR11), in px. */
export const MIN_HIT_PX = 44;

/** A box in the stage's px, from its top-left corner. */
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** A chamber as drawn: an ellipse in the stage's px. */
export interface ChamberEllipse {
  readonly cx: number;
  readonly cy: number;
  readonly rx: number;
  readonly ry: number;
}

export interface Size {
  readonly w: number;
  readonly h: number;
}

export interface LabelInput {
  readonly id: string;
  readonly chamber: ChamberEllipse;
  /** The plate's measured size in its long form and its short form. */
  readonly long: Size;
  readonly short: Size;
}

export interface PlacerInput {
  readonly labels: readonly LabelInput[];
  /** The other controls' hit areas (the queen's LAY EGG, the intruder), in the stage's px. */
  readonly controls: readonly Box[];
  /** The stage: a hit area stays inside it, so all of a 44 px target can be tapped. */
  readonly stage?: Box;
}

export type Placement =
  | { readonly id: string; readonly form: 'long' | 'short'; readonly plate: Box; readonly hit: Box }
  | { readonly id: string; readonly form: 'line' };

/** How many steps across each axis of a chamber positions are tried at. */
const STEPS = 16;

const overlaps = (a: Box, b: Box): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

const inEllipse = (x: number, y: number, e: ChamberEllipse): boolean => ((x - e.cx) / e.rx) ** 2 + ((y - e.cy) / e.ry) ** 2 <= 1;

const plateInside = (b: Box, e: ChamberEllipse): boolean =>
  inEllipse(b.x, b.y, e) && inEllipse(b.x + b.w, b.y, e) && inEllipse(b.x, b.y + b.h, e) && inEllipse(b.x + b.w, b.y + b.h, e);

const centred = (cx: number, cy: number, s: Size): Box => ({ x: cx - s.w / 2, y: cy - s.h / 2, w: s.w, h: s.h });

/** One axis of a hit area moved into the stage, if it can be while still holding the plate; null if not. */
function fitAxis(start: number, size: number, plateStart: number, plateSize: number, lo: number, hi: number): number | null {
  const min = Math.max(lo, plateStart + plateSize - size);
  const max = Math.min(hi - size, plateStart);
  if (min > max) return null;
  return Math.min(Math.max(start, min), max);
}

/** The hit area, inside the stage (when given) and around the plate; null when it can't be both. */
function hitFor(plate: Box, hit: Box, stage: Box | undefined): Box | null {
  if (!stage) return hit;
  const x = fitAxis(hit.x, hit.w, plate.x, plate.w, stage.x, stage.x + stage.w);
  const y = fitAxis(hit.y, hit.h, plate.y, plate.h, stage.y, stage.y + stage.h);
  return x === null || y === null ? null : { x, y, w: hit.w, h: hit.h };
}

/** Plate centres to try, inside the chamber, nearest its centre first. */
function candidates(e: ChamberEllipse): { x: number; y: number }[] {
  const out: { x: number; y: number; d: number }[] = [];
  for (let i = 0; i <= STEPS; i++) {
    for (let j = 0; j <= STEPS; j++) {
      const x = e.cx - e.rx + (2 * e.rx * i) / STEPS;
      const y = e.cy - e.ry + (2 * e.ry * j) / STEPS;
      if (!inEllipse(x, y, e)) continue;
      out.push({ x, y, d: ((x - e.cx) / e.rx) ** 2 + ((y - e.cy) / e.ry) ** 2 });
    }
  }
  return out.sort((a, b) => a.d - b.d);
}

/** Where each label goes, one placement per label, in the labels' order. */
export function placeLabels(input: PlacerInput): Placement[] {
  const taken: Box[] = [...input.controls];
  return input.labels.map((label) => {
    const spots = candidates(label.chamber);
    for (const form of ['long', 'short'] as const) {
      const size = label[form];
      const hitSize = { w: Math.max(MIN_HIT_PX, size.w), h: Math.max(MIN_HIT_PX, size.h) };
      for (const c of spots) {
        const plate = centred(c.x, c.y, size);
        if (!plateInside(plate, label.chamber)) continue;
        const hit = hitFor(plate, centred(c.x, c.y, hitSize), input.stage);
        if (!hit || taken.some((t) => overlaps(hit, t))) continue;
        taken.push(hit);
        return { id: label.id, form, plate, hit };
      }
    }
    return { id: label.id, form: 'line' };
  });
}
