/**
 * The game-feel table (Story 8.9, FR41, UX-DR37), from EXPERIENCE.md → Game
 * Feel & Juice, as data: one row per trigger, with all three channels.
 *
 * - `visual`: what shows on screen, and the UI hooks that draw it. Every row
 *   has one, so a vibration or a sound is never the only feedback
 *   (`tests/unit/platform/gameFeel.test.ts` checks each hook exists in src/ui).
 * - `haptic`: a pattern, a win/loss pair, or `none`. The haptics service
 *   checks the haptics setting at every play.
 * - `sound`: the cues the row's events play (Story 8.8's `SOUND_EVENTS`), or
 *   `none`. Sound is off by default.
 * - `events`: what fires the row. `press` rows vibrate at pointer-down on a
 *   hold-repeat button (`[data-feel="press"]`), once per press, not once per repeat.
 *
 * `bindHapticFeedback` (feedback.ts) plays the haptics from this table. The
 * Transcendence ending's row is left to the ending (Epic 7): it needs a
 * "one long" pattern that no other moment uses.
 */
import type { SwarmEvents } from '../engine/events';
import type { SoundCue } from './audio';
import type { HapticPattern } from './haptics';

export const FEEL_TRIGGERS = [
  'lay-egg',
  'hatch',
  'newly-affordable',
  'press-buy',
  'battle-result',
  'decision',
  'phase-change',
  'room-open',
  'dig',
  // Story 6.12: Expansion's moments.
  'claim',
  'expedition-return',
  'raid-result',
  // Story 7.11: the endgame's moments.
  'exploration-return',
  'probe-return',
  'entropy-warn',
  'transcend',
  // Story 11.5: chasing an intruder out by hand.
  'chase',
] as const;

export type FeelTrigger = (typeof FEEL_TRIGGERS)[number];

export type FeelHaptic = HapticPattern | 'none' | { readonly win: HapticPattern; readonly loss: HapticPattern };

export interface FeelRow {
  readonly trigger: FeelTrigger;
  readonly visual: { readonly description: string; readonly hooks: readonly string[] };
  readonly haptic: FeelHaptic;
  readonly sound: readonly SoundCue[] | 'none';
  readonly events: readonly (keyof SwarmEvents)[];
  /** The haptic plays at pointer-down on a `[data-feel="press"]` button, not on the events. */
  readonly press?: true;
}

const row = (r: FeelRow): FeelRow => Object.freeze(r);

export const GAME_FEEL: readonly FeelRow[] = Object.freeze([
  row({
    trigger: 'lay-egg',
    visual: { description: 'An egg appears beside the queen; +1 types in next to EGG', hooks: ['click-particle', 'data-arrive', 'data-type-in'] },
    haptic: 'light',
    sound: ['key'],
    events: ['egg_clicked'],
  }),
  row({
    trigger: 'hatch',
    visual: { description: 'Egg, then larva, then a worker that walks into a chamber', hooks: ['data-arrive'] },
    haptic: 'none',
    sound: ['hatch'],
    events: ['larvae_changed', 'workers_changed'],
  }),
  row({
    trigger: 'newly-affordable',
    visual: { description: 'The card border glows for 2 s; a dot on the tab', hooks: ['data-highlight', 'data-tab-dot'] },
    haptic: 'none',
    sound: 'none',
    events: [],
  }),
  row({
    trigger: 'press-buy',
    visual: {
      description: 'The button goes inverse until release; the value counts down; +N floats at most 8 a second',
      hooks: ['data-pressed', 'data-float'],
    },
    haptic: 'light',
    sound: ['key'],
    events: ['upgrade_purchased', 'building_complete', 'mutation_purchased', 'weapon_upgraded', 'armor_upgraded'],
    press: true,
  }),
  row({
    trigger: 'battle-result',
    visual: { description: 'The summary sheet; the headline types in', hooks: ['data-battle-summary', 'data-type-in'] },
    haptic: { win: 'medium', loss: 'double' },
    sound: ['victory', 'defeat', 'draw'],
    events: ['battle_completed'],
  }),
  row({
    trigger: 'decision',
    visual: { description: 'The sheet rises; the headline types in', hooks: ['data-decision', 'data-type-in'] },
    haptic: 'light',
    sound: ['decision'],
    events: ['decision_spawned'],
  }),
  row({
    trigger: 'phase-change',
    visual: { description: 'The palette cross-fades; the phase name; one line types in', hooks: ['phase-reveal', 'data-reveal-line'] },
    haptic: 'heavy',
    sound: ['phase'],
    events: ['phase_committed'],
  }),
  // Story 9.6: a room opening took over the camera pull-back's moment; Story 9.8 adds its sound and haptic.
  row({
    trigger: 'room-open',
    visual: { description: 'Dirt falls and the new room appears, under 1 s', hooks: ['data-arrive="room"', '--room-open-ms'] },
    // Story 9.8: where `navigator.vibrate` works (not iPhone Safari, where the sound and the shake carry it).
    haptic: 'medium',
    // A find (Story 9.22) adds the discovery cue.
    sound: ['breakthrough', 'discovery'],
    events: ['room_opened'],
  }),
  // Story 9.8: each DIG press digs visibly and audibly; no haptic, so a hold does not buzz 8 times a second.
  row({
    trigger: 'dig',
    visual: { description: 'A dirt puff at the dig face and a small shake, within 100 ms', hooks: ['data-dig-puff', 'data-dig-shake'] },
    haptic: 'none',
    // In rhythm (Story 9.20) the crunch is the higher beat.
    sound: ['crunch', 'beat'],
    events: ['dig_pressed'],
  }),
  // Story 6.12: a claimed tile shows its claimed border on the map; a stake goes in.
  row({
    trigger: 'claim',
    visual: { description: 'The tile turns claimed on the map (solid edge), the shallow tiles of its ring revealed (Story 11.6)', hooks: ['data-state'] },
    haptic: 'none',
    sound: ['claim'],
    events: ['tile_claimed'],
  }),
  // A party back during play: its result sheet, and a horn.
  row({
    trigger: 'expedition-return',
    visual: { description: 'The expedition result sheet: outcome, losses, loot, tiles seen', hooks: ['data-expedition-result'] },
    haptic: 'none',
    sound: ['expedition'],
    events: ['expedition_return'],
  }),
  // A raid's result: the battle summary carries the win or loss (battle-result row); a nest taken adds the drums.
  row({
    trigger: 'raid-result',
    visual: { description: 'The battle summary after a raid; a taken nest turns claimed on the map', hooks: ['data-tile-raid', 'data-battle-summary'] },
    haptic: 'none',
    sound: ['conquest'],
    events: ['nest_raided'],
  }),
  // Story 7.11: a ship home shows its result sheet; a signal comes in from far off.
  row({
    trigger: 'exploration-return',
    visual: { description: 'The exploration result sheet: the planet, the outcome, what it brought', hooks: ['data-exploration-result'] },
    haptic: 'none',
    sound: ['exploration'],
    events: ['exploration_return'],
  }),
  // A probe home leaves the list of what is out; two pings.
  row({
    trigger: 'probe-return',
    visual: { description: 'The probe leaves the list of what is out on STARS; its planet is discovered', hooks: ['data-stars-out', 'data-planet'] },
    haptic: 'none',
    sound: ['probe'],
    events: ['probe_return'],
  }),
  // Entropy past 75 %: the meter turns warn; a low warble.
  row({
    trigger: 'entropy-warn',
    visual: { description: 'The entropy meter turns warn on NEST and under the strip', hooks: ['data-entropy-meter'] },
    haptic: 'none',
    sound: ['entropy'],
    events: ['entropy_warn'],
  }),
  // The transcendence: its ending overlay, and the colony's triad climbing out of hearing.
  row({
    trigger: 'transcend',
    visual: { description: 'The Transcendence ending: the colony breaks into characters and scatters', hooks: ['data-overlay'] },
    haptic: 'none',
    sound: ['transcend'],
    events: ['transcended'],
  }),
  // Story 11.5: each tap makes the intruder flinch and crunches; the tap that drives it out breaks through. No haptic, so a run of taps doesn't buzz.
  row({
    trigger: 'chase',
    visual: { description: 'The intruder flinches under each press; driven out, it is gone from the scene', hooks: ['data-intruder-chase'] },
    haptic: 'none',
    sound: ['crunch', 'breakthrough'],
    events: ['intruder_chased'],
  }),
]);

/** The pattern a row plays for one event's payload, or null for none. A draw is not a win. */
export function hapticFor(r: FeelRow, payload: unknown): HapticPattern | null {
  if (r.haptic === 'none') return null;
  if (typeof r.haptic === 'string') return r.haptic;
  const won = typeof payload === 'object' && payload !== null && (payload as { victory?: unknown }).victory === true;
  return won ? r.haptic.win : r.haptic.loss;
}
