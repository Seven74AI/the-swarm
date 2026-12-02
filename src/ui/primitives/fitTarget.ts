/**
 * The target a one-line primary shows (Story 12.7): the full target while it
 * fits, then the item's short form, then the short form with whole words
 * dropped from the end (`VOID…`). Never cut inside a word; the first word
 * always stays.
 */
export function fitTarget(full: string, short: string | undefined, fits: (text: string) => boolean): string {
  if (fits(full)) return full;
  const base = short ?? full;
  if (fits(base)) return base;
  const words = base.split(' ');
  for (let n = words.length - 1; n >= 1; n--) {
    const cut = `${words.slice(0, n).join(' ')}…`;
    if (fits(cut)) return cut;
  }
  return words[0];
}
