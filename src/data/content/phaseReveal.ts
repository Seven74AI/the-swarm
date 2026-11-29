import { Phase } from '../../phases/phases';
import { NARRATIVE_BEATS } from './narrative';

/**
 * The one event line each phase reveal types in (Story 1.20, UX-DR27).
 * A colony line (upper case, present tense; Story 1.33), no later phase named: each line is shown only once its
 * own phase has been committed. The MVP phases type their entry beat (`./narrative.ts`, Story 4.9), which
 * the log writes too.
 */
export const REVEAL_LINES: Readonly<Record<Phase, string>> = {
  [Phase.EGG_LAYING]: NARRATIVE_BEATS[Phase.EGG_LAYING].entry.text,
  [Phase.COLONY]: NARRATIVE_BEATS[Phase.COLONY].entry.text,
  [Phase.COMBAT]: NARRATIVE_BEATS[Phase.COMBAT].entry.text,
  [Phase.EXPANSION]: NARRATIVE_BEATS[Phase.EXPANSION].entry.text,
  [Phase.SPACE]: NARRATIVE_BEATS[Phase.SPACE].entry.text,
  [Phase.TRANSCENDENCE]: 'ALL BOUNDARIES DISSOLVE.',
};

/**
 * Each phase's name on the phase line and in the reveal (kept from
 * PhaseIndicator; E2E specs read it). A phase's name is shown only once the
 * phase has been entered (UX-DR42).
 */
export const PHASE_TITLES: Readonly<Record<Phase, string>> = {
  [Phase.EGG_LAYING]: 'The Lonely Queen',
  [Phase.COLONY]: 'The Colony',
  [Phase.COMBAT]: 'The War',
  [Phase.EXPANSION]: 'The Expansion',
  [Phase.SPACE]: 'The Space Age',
  [Phase.TRANSCENDENCE]: 'Transcendence',
};

/**
 * The CONTINUE primary's verb, by phase (Story 7.7, UX-DR46): Space's goal is
 * the final goal, so its CONTINUE reads `TRANSCEND`. A phase not listed reads
 * `CONTINUE`.
 */
export const CONTINUE_VERBS: Readonly<Partial<Record<Phase, string>>> = {
  [Phase.SPACE]: 'TRANSCEND',
};
