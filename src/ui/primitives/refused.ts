/**
 * Story 12.3 (UX-DR55): a tap on a disabled control raises its reason as a
 * bubbling DOM event. The row around it shows that reason on its reason line and
 * flashes it (`Row`); the shell says it in the polite live region
 * (`bindAnnouncements`). The control itself fires no action (Story 1.11).
 */
export const REFUSED_EVENT = 'swarm-refused';

export interface RefusedDetail {
  readonly reason: string;
}

/** Raise a disabled control's reason from `el`. */
export function raiseRefused(el: Element, reason: string): void {
  el.dispatchEvent(new CustomEvent<RefusedDetail>(REFUSED_EVENT, { bubbles: true, detail: { reason } }));
}
