// @vitest-environment node
/**
 * Story 9.22: no find is ever needed. The reachability suite (Story 3.8) runs
 * again with finds switched off through a balance override, and every phase
 * guard must still be reached.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/data/balance/finds', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/data/balance/finds')>();
  return { ...real, findBalance: { ...real.findBalance, chancePercent: 0 } };
});

describe('reachability with no finds (Story 9.22)', () => {
  it('the override is in force: no room turns up a find', async () => {
    const { findBalance } = await import('../../src/data/balance/finds');
    const { rollFind } = await import('../../src/systems/Finds');
    const { createInitialState } = await import('../../src/state/GameState');
    expect(findBalance.chancePercent).toBe(0);
    for (let room = 0; room < 500; room++) expect(rollFind(createInitialState(), room)).toBeNull();
  });
});

// The same suite, every guard, with the override above.
await import('./reachability.test');
