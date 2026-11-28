/** The milestone lines (Story 9.26): the count in words, as a beat. */
const WORDS: Readonly<Record<number, string>> = { 1_000: 'ONE THOUSAND', 10_000: 'TEN THOUSAND' };

/** `ONE THOUSAND ANTS.` (a count without words falls back to its digits). */
export function milestoneLine(ants: number): string {
  return `${WORDS[ants] ?? String(ants)} ANTS.`;
}

/** The chronicle's once-per-run id for a milestone. */
export function milestoneId(ants: number): string {
  return `ants_${ants}`;
}
