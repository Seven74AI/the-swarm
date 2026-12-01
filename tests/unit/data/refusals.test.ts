/**
 * Story 12.3 (#639, UX-DR55): one copy table for every refusal. Each reason has
 * a line; every line starts with `needs`, `no` or `at`; a shortfall names the
 * resource and the amount missing.
 */
import { describe, it, expect } from 'vitest';
import { REFUSAL_REASONS } from '../../../src/actions/result';
import { REFUSAL_COPY, UI_REASONS, refusalReason, needsMore } from '../../../src/data/content/refusals';
import { ROOM_JOB_REFUSALS } from '../../../src/data/content/roomJobs';
import { formatFull } from '../../../src/utils/format';

const PREFIX = /^(needs|no|at)\b/;

describe('the refusal copy (Story 12.3)', () => {
  it('has a line for every refusal reason, each starting with needs, no or at', () => {
    for (const r of REFUSAL_REASONS) {
      const line = REFUSAL_COPY[r]({});
      expect(line, r).toMatch(PREFIX);
      expect(line, r).not.toMatch(/[A-Z]{3,}/);
    }
  });

  it('a shortfall names each resource and the amount missing', () => {
    const line = REFUSAL_COPY.cannot_afford({ missing: [{ resource: 'food', amount: 60 }, { resource: 'wood', amount: 3 }] });
    expect(line).toContain('needs 60 more food');
    expect(line).toContain('3 more wood');
    expect(line).toMatch(PREFIX);
    expect(needsMore([{ resource: 'stone', amount: 1200 }])).toBe(`needs ${formatFull(1200)} more stone`);
  });

  it('a lock names what it waits for when it knows', () => {
    expect(REFUSAL_COPY.locked({ what: 'Accelerated Hatching' })).toBe('needs Accelerated Hatching first');
  });

  it('refusalReason gives false with no refusal, and the line otherwise', () => {
    expect(refusalReason(null)).toBe(false);
    expect(refusalReason('no_free_workers')).toBe('no free workers');
  });

  it('the UI-only reasons and the room-job refusals follow the same rule', () => {
    for (const [k, v] of Object.entries(UI_REASONS)) {
      const line = typeof v === 'function' ? (v as (x: string) => string)('x') : v;
      expect(line, k).toMatch(PREFIX);
    }
    for (const [k, v] of Object.entries(ROOM_JOB_REFUSALS)) expect(v, k).toMatch(PREFIX);
  });
});
