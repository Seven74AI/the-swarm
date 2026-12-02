/**
 * Story 12.9: a control says a line in the polite live region by raising it as a
 * bubbling DOM event, the way a refusal is raised (`refused.ts`, Story 12.3); the
 * shell's announcer says it (`bindAnnouncements`). A primitive needs no announcer.
 */
export const SAY_EVENT = 'swarm-say';

export interface SayDetail {
  readonly line: string;
}

/** Say `line` from `el`. */
export function say(el: Element, line: string): void {
  el.dispatchEvent(new CustomEvent<SayDetail>(SAY_EVENT, { bubbles: true, detail: { line } }));
}
