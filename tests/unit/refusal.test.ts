import { describe, expect, it } from 'vitest';
import { REFUSAL_REASONS } from '../../src/actions';
import { REFUSAL_TEXT, refusalReason } from '../../src/ui/front/refusalText';

describe('refusals have words (Story 1.6; moved to the shell, Story 7.3)', () => {
  it('has words for every refusal reason', () => {
    for (const reason of REFUSAL_REASONS) expect(REFUSAL_TEXT[reason]?.length ?? 0).toBeGreaterThan(0);
  });

  it('a refusal reads as a lower-case button reason; none reads as no reason', () => {
    expect(refusalReason('slots_full')).toBe(REFUSAL_TEXT.slots_full.toLowerCase());
    expect(refusalReason(null)).toBe(false);
  });
});
