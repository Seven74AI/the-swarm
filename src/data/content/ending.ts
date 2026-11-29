/**
 * The ending's words (Story 6.10, FR51, UX-DR53): the lines that close the
 * main game once the surface is won. Colony voice (UX-DR42): upper case,
 * present tense, a full stop, no `!`, and no later phase named.
 */
export const ENDING_LINES: readonly string[] = [
  "THE RIVAL QUEEN'S NEST FALLS SILENT.",
  'FROM THE TUNNELS TO THE TREE LINE, THE GROUND IS OURS.',
  'ONE QUEEN LAID ONE EGG. NOW A NATION WALKS IN THE SUN.',
  'THE SWARM HOLDS THE SURFACE.',
];

export const ENDING_COPY = {
  /** The dialog's name. */
  title: 'THE SURFACE IS WON',
  skip: 'SKIP',
  close: 'CONTINUE',
} as const;
