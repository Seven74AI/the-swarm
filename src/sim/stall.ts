/**
 * The reachability stall rule (decision #111). A day is progress when any
 * goal amount rose at any of its check-ins, compared with the reading after
 * the check-in before it (the previous day's last reading for the first one,
 * so overnight income counts). Spending never counts against a day: a buy can
 * drop a held stock below its best (the Space critical path buys with the
 * very resources its goal counts) and the day still counts if income refilled
 * anything. A day where nothing rose at all is a stall.
 *
 * A run that earns but too slowly, or one whose goal amounts rise and fall
 * every day without nearing the goal, is the time ceiling's to catch, not
 * this rule's: it then fails as "not reached" rather than "stalled".
 */
export function dayProgressed(start: readonly number[], readings: readonly (readonly number[])[]): boolean {
  let prev = start;
  for (const now of readings) {
    if (now.length !== start.length) throw new Error(`goal readings changed length: ${start.length} → ${now.length}`);
    if (now.some((v, k) => v > prev[k])) return true;
    prev = now;
  }
  return false;
}
