/**
 * Short names for the primary zone (Story 12.7): a primary is one line, and
 * when an item's full target doesn't fit, it shows this short form. At most
 * `SHORT_MAX` characters with its level (`LV.99` counted), so a short name of
 * an item with levels is at most 10 characters. A name missing here is its own
 * short form (it is short enough already).
 */

export const SHORT_MAX = 16;

export const SHORT_NAMES: Readonly<Record<string, string>> = {
  // Upgrades and buildings (with levels).
  'LEAN RATIONS': 'RATIONS',
  'SIDE CHAMBER': 'SIDE ROOM',
  "QUEEN'S CHAMBER": 'QUEEN ROOM',
  'FUNGUS GARDEN': 'FUNGUS',
  'SILK WEAVING': 'SILK',
  'CHITIN ARMORY': 'ARMORY',
  'TRAIL NETWORK': 'TRAILS',
  'SHIELD ARRAY': 'SHIELDS',
  'SHARPER MANDIBLES': 'SHARP JAWS',
  'REINFORCED ROOMS': 'BRACING',
  'CLICK POWER': 'CLICK',
  OBSERVATORY: 'LOOKOUT',
  // Research (no levels).
  "QUEEN'S PHEROMONES": 'PHEROMONES',
  'THERMAL REGULATION': 'THERMAL CONTROL',
  'GENETIC OPTIMIZATION': 'GENETICS',
  'EFFICIENT GATHERERS': 'GATHERERS',
  'ACCELERATED HATCHING': 'HATCHING',
  'REINFORCED MANDIBLES': 'TOUGH JAWS',
  'VOID CRYSTAL SYNTHESIS': 'VOID SYNTHESIS',
  'ANTIMATTER CONTAINMENT': 'CONTAINMENT',
  'DARK MATTER DETECTION': 'DARK DETECTION',
};

/** An item's target in its short form: its short name, its level kept (`FUNGUS GARDEN LV.3` → `FUNGUS LV.3`). */
export function shortTarget(target: string): string {
  const m = /^(.*?)( LV\.\d+)?$/.exec(target)!;
  const base = m[1];
  return (SHORT_NAMES[base] ?? base) + (m[2] ?? '');
}
