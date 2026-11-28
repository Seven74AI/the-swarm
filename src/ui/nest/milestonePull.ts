import { signal } from '@preact/signals';

/**
 * Milestone pull-backs (Story 9.26): a UI signal only, never game state. The
 * milestone watcher bumps it; the nest scene plays one pull-back per new value.
 */
export const milestonePull = signal(0);

export function pullBack(): void {
  milestonePull.value += 1;
}
