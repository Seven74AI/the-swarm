/**
 * The target a one-line primary shows (Story 12.7): the full target while it
 * fits, then the item's short form, then the short form with whole words
 * dropped from the end, and, when not even its first word fits, no target (the
 * verb alone). Never cut inside a word, and no ellipsis (Epic 12 proposal
 * B.10). The full target stays the button's accessible name (`Button`).
 */
export function fitTarget(full: string, short: string | undefined, fits: (text: string) => boolean): string {
  if (fits(full)) return full;
  const base = short ?? full;
  if (fits(base)) return base;
  const words = base.split(' ');
  for (let n = words.length - 1; n >= 1; n--) {
    const cut = words.slice(0, n).join(' ');
    if (fits(cut)) return cut;
  }
  return '';
}
