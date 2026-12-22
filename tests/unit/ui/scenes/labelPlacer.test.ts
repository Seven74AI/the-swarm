import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { placeLabels, MIN_HIT_PX, type PlacerInput, type Placement } from '../../../../src/ui/scenes/labelPlacer';

/**
 * Story 12.6 (UX-DR57, #491): the nest scene's chamber labels are placed by a
 * pure function. Each label's plate sits inside its chamber; its hit area may
 * reach past the chamber but never overlaps another control's hit area or
 * another label's. A label that can't fit in its long form uses its short
 * form; one whose short form can't fit goes to the text line under the scene.
 * A label is never dropped.
 */

type Box = { x: number; y: number; w: number; h: number };
const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const insideEllipse = (b: Box, e: { cx: number; cy: number; rx: number; ry: number }) =>
  [
    [b.x, b.y],
    [b.x + b.w, b.y],
    [b.x, b.y + b.h],
    [b.x + b.w, b.y + b.h],
  ].every(([x, y]) => ((x - e.cx) / e.rx) ** 2 + ((y - e.cy) / e.ry) ** 2 <= 1 + 1e-9);

function check(input: PlacerInput, out: readonly Placement[]): void {
  // Never dropped: one placement per label, in order.
  expect(out.map((p) => p.id)).toEqual(input.labels.map((l) => l.id));
  const placed = out.filter((p): p is Extract<Placement, { form: 'long' | 'short' }> => p.form !== 'line');
  for (const p of placed) {
    const l = input.labels.find((x) => x.id === p.id)!;
    expect(insideEllipse(p.plate, l.chamber), `${p.id}'s plate inside its chamber`).toBe(true);
    expect(p.plate.w).toBe(l[p.form].w);
    expect(p.hit.w).toBeGreaterThanOrEqual(Math.max(MIN_HIT_PX, p.plate.w));
    expect(p.hit.h).toBeGreaterThanOrEqual(Math.max(MIN_HIT_PX, p.plate.h));
    for (const c of input.controls) expect(overlaps(p.hit, c), `${p.id} clear of a control`).toBe(false);
    if (input.stage) {
      const st = input.stage;
      expect(p.hit.x >= st.x && p.hit.y >= st.y && p.hit.x + p.hit.w <= st.x + st.w && p.hit.y + p.hit.h <= st.y + st.h, `${p.id}'s hit area inside the stage`).toBe(true);
    }
    for (const q of placed) if (q !== p) expect(overlaps(p.hit, q.hit), `${p.id} clear of ${q.id}`).toBe(false);
  }
}

const big = { cx: 200, cy: 150, rx: 150, ry: 90 };

describe('placeLabels', () => {
  it('places a label that fits in its long form inside its chamber', () => {
    const input: PlacerInput = {
      labels: [{ id: 'brood', chamber: big, long: { w: 120, h: 20 }, short: { w: 60, h: 20 } }],
      controls: [],
    };
    const out = placeLabels(input);
    expect(out[0].form).toBe('long');
    check(input, out);
  });

  it('uses the short form when the long one cannot fit, and the line when neither can', () => {
    const small = { cx: 100, cy: 100, rx: 60, ry: 30 };
    const input: PlacerInput = {
      labels: [
        { id: 'a', chamber: small, long: { w: 200, h: 20 }, short: { w: 60, h: 20 } },
        { id: 'b', chamber: { cx: 400, cy: 100, rx: 20, ry: 10 }, long: { w: 200, h: 20 }, short: { w: 100, h: 20 } },
      ],
      controls: [],
    };
    const out = placeLabels(input);
    expect(out.map((p) => p.form)).toEqual(['short', 'line']);
    check(input, out);
  });

  it('moves a label off a control: its hit area never covers LAY EGG or the intruder', () => {
    const control = { x: 150, y: 130, w: 100, h: 44 };
    const input: PlacerInput = {
      labels: [{ id: 'brood', chamber: big, long: { w: 120, h: 20 }, short: { w: 60, h: 20 } }],
      controls: [control],
    };
    const out = placeLabels(input);
    expect(out[0].form).not.toBe('line');
    check(input, out);
  });

  it('two labels in one chamber area never overlap each other', () => {
    const input: PlacerInput = {
      labels: [
        { id: 'brood', chamber: big, long: { w: 120, h: 20 }, short: { w: 60, h: 20 } },
        { id: 'workers', chamber: big, long: { w: 120, h: 20 }, short: { w: 60, h: 20 } },
      ],
      controls: [],
    };
    check(input, placeLabels(input));
  });

  it('keeps a hit area inside the stage: a label at the stage edge moves in, or gives way', () => {
    // A chamber hugging the stage's top edge: a centred 44 px hit area would poke out above it.
    const input: PlacerInput = {
      labels: [{ id: 'edge', chamber: { cx: 100, cy: 12, rx: 80, ry: 12 }, long: { w: 60, h: 14 }, short: { w: 30, h: 14 } }],
      controls: [],
      stage: { x: 0, y: 0, w: 300, h: 200 },
    };
    check(input, placeLabels(input));
  });

  it('a label alone in a roomy chamber with nothing around is placed, in its long form, never sent to the line', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 8, max: 120 }), fc.integer({ min: 8, max: 30 }), (w, h) => {
        // Roomy: the chamber holds the plate and its 44 px hit area with room to spare.
        const chamber = { cx: 300, cy: 200, rx: w + 60, ry: h + 40 };
        const input: PlacerInput = { labels: [{ id: 'a', chamber, long: { w, h }, short: { w: Math.ceil(w / 2), h } }], controls: [], stage: { x: 0, y: 0, w: 600, h: 400 } };
        const out = placeLabels(input);
        expect(out[0].form).toBe('long');
        check(input, out);
      }),
      { numRuns: 100 },
    );
  });

  it('over random chambers, labels and controls: never dropped, plates inside, hit areas clear', async () => {
    const ellipse = fc.record({
      cx: fc.integer({ min: 0, max: 400 }),
      cy: fc.integer({ min: 0, max: 300 }),
      rx: fc.integer({ min: 4, max: 200 }),
      ry: fc.integer({ min: 4, max: 120 }),
    });
    const size = fc.record({ w: fc.integer({ min: 8, max: 260 }), h: fc.integer({ min: 8, max: 60 }) });
    const label = fc.tuple(ellipse, size, size).map(([chamber, a, b]) => ({
      chamber,
      long: a.w >= b.w ? a : b,
      short: a.w >= b.w ? b : a,
    }));
    const box = fc.record({ x: fc.integer({ min: -50, max: 400 }), y: fc.integer({ min: -50, max: 300 }), w: fc.integer({ min: 1, max: 160 }), h: fc.integer({ min: 1, max: 80 }) });
    await fc.assert(
      fc.property(fc.array(label, { minLength: 1, maxLength: 4 }), fc.array(box, { maxLength: 3 }), (ls, controls) => {
        const input: PlacerInput = { labels: ls.map((l, i) => ({ id: `l${i}`, ...l })), controls, stage: { x: 0, y: 0, w: 420, h: 320 } };
        check(input, placeLabels(input));
      }),
      { numRuns: 300 },
    );
  });
});
