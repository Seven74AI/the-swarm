import { describe, it, expect } from 'vitest';
import { listItems, itemTarget } from '../../../src/systems/NextAction';
import { createInitialState } from '../../../src/state/GameState';
import { shortTarget, SHORT_MAX } from '../../../src/data/content/shortNames';
import { fitTarget } from '../../../src/ui/primitives/fitTarget';

/**
 * Story 12.7: a primary is one line. When its full target doesn't fit, it
 * shows the item's short name (at most 16 characters, `data/content`), and a
 * target is never cut inside a word.
 */
describe('short names', () => {
  it('every buyable item has a target of at most 16 characters in its short form, even at level 99', () => {
    const s = createInitialState();
    for (const ref of listItems()) {
      const t = itemTarget(s, ref).replace(/ LV\.\d+$/, ' LV.99');
      expect(shortTarget(t).length, t).toBeLessThanOrEqual(SHORT_MAX);
    }
  });

  it('keeps the level and a name already short', () => {
    expect(shortTarget('FUNGUS GARDEN LV.3')).toMatch(/ LV\.3$/);
    expect(shortTarget('WALLS LV.2')).toBe('WALLS LV.2');
  });
});

describe('fitTarget', () => {
  const room = (n: number) => (t: string) => t.length <= n;

  it('keeps the full target while it fits', () => {
    expect(fitTarget('FUNGUS GARDEN LV.3', 'FUNGUS LV.3', room(40))).toBe('FUNGUS GARDEN LV.3');
  });

  it('falls back to the short name', () => {
    expect(fitTarget('FUNGUS GARDEN LV.3', 'FUNGUS LV.3', room(12))).toBe('FUNGUS LV.3');
  });

  it('then drops whole words from the end, with no ellipsis, never cutting inside one', () => {
    const out = fitTarget('VOID CRYSTAL SYNTHESIS', 'VOID SYNTHESIS', room(6));
    expect(out).toBe('VOID');
    expect(out).not.toContain('…');
  });

  it('shows no target at all when not even its first word fits (the verb alone, never a cut word)', () => {
    expect(fitTarget('ACCELERATED HATCHING', 'HATCHING', room(2))).toBe('');
  });

  it('whatever it returns fits, or is empty', () => {
    for (const n of [0, 3, 5, 8, 12, 20, 40]) {
      const out = fitTarget('ANTIMATTER CONTAINMENT', 'CONTAINMENT', room(n));
      expect(out === '' || out.length <= n, `${n}: ${out}`).toBe(true);
    }
  });
});
