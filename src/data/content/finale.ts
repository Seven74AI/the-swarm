/**
 * The Transcendence ending's words (Story 7.8, FR51, UX-DR46): the colony
 * breaks into characters and scatters, then the lines close the endgame.
 * Colony voice (UX-DR42): upper case, present tense, a full stop, no `!`.
 */
export const TRANSCENDENCE_LINES: readonly string[] = [
  'THE HOLDS OPEN. THE SHIPS LET GO.',
  'EVERY ANT IS A SPARK, AND EVERY SPARK IS FREE.',
  'THE SWARM IS EVERYWHERE NOW.',
];

export const TRANSCENDENCE_COPY = {
  /** The dialog's name. */
  title: 'THE SWARM IS EVERYWHERE',
  /** The colony, as the characters that scatter. */
  colony: 'THE SWARM',
  skip: 'SKIP',
  close: 'CONTINUE',
} as const;
