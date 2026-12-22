import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { foodLineDecimals, foodLineScaledNet } from '../../../../src/ui/shell/foodLine';

/**
 * The food line's precision (#494, found again by the strip property in CI):
 * while the colony eats more than it makes the net reads falling, even when
 * both rates are large and only a fraction apart.
 */
describe('the food line', () => {
  it('property: the shown net has the sign of the real one whenever they are at least 0.001 a second apart', async () => {
    await fc.assert(
      fc.property(fc.double({ min: 0, max: 1e6, noNaN: true }), fc.double({ min: 0.001, max: 50, noNaN: true }), fc.boolean(), (base, gap, falling) => {
        const [production, upkeep] = falling ? [base, base + gap] : [base + gap, base];
        const net = foodLineScaledNet(production, upkeep);
        expect(Math.sign(net)).toBe(falling ? -1 : 1);
      }),
    );
  });

  it('the line still adds up: the net is the rounded production minus the rounded upkeep', () => {
    for (const [p, u] of [[150.4, 150.6], [12.3, 4.56], [2_000, 1_999.2]]) {
      const scale = 10 ** foodLineDecimals(p, u);
      expect(foodLineScaledNet(p, u)).toBe(Math.round(p * scale) - Math.round(u * scale));
    }
  });

  it('big rates a whole unit or more apart keep whole numbers', () => {
    expect(foodLineDecimals(500, 300)).toBe(0);
    expect(foodLineDecimals(150.2, 150.4)).toBeGreaterThan(0);
  });
});
