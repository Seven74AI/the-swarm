/**
 * The reachability stall rule (decision #111, owner-approved test change): a
 * simulated day counts as progress when any goal amount rose at any check-in
 * that day, against the reading just before it. Spending (a buy that drops a
 * held stock) is not a stall, as long as something was earned that day; a
 * day where nothing rose at all is.
 */
import { describe, expect, it } from 'vitest';
import { dayProgressed } from '../../src/sim/stall';

describe('the stall rule', () => {
  it('a day where nothing rises is a stall', () => {
    expect(dayProgressed([5, 5], [[5, 5], [5, 5], [5, 5]])).toBe(false);
  });

  it('a day that only spends is a stall', () => {
    expect(dayProgressed([200, 40], [[100, 40], [10, 40], [10, 40]])).toBe(false);
  });

  it('a buy that drops the stock below its best is progress when income adds to it again that day', () => {
    // The Space critical path: buys spend the goal stock, income refills it, no new best all day.
    expect(dayProgressed([200, 40], [[100, 40], [125, 40], [11, 40], [33, 41]])).toBe(true);
  });

  it('a rise in any one goal amount is progress', () => {
    expect(dayProgressed([3, 7], [[3, 7], [3, 8]])).toBe(true);
  });

  it('a day with no check-ins is not progress', () => {
    expect(dayProgressed([1], [])).toBe(false);
  });
});
