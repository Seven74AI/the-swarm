import type { Page } from '@playwright/test';
import { VARIANTS, type AuditPhase } from './seeds';

/**
 * Story 12.1: the views the audit opens per phase: every tab and FRONT view, and
 * every seedable sheet in Epic 12's list (epics.md, Epic 12). Selectors are the
 * game's own `data-*` hooks.
 */
export interface View {
  readonly name: string;
  readonly tab?: string;
  readonly segment?: string;
  /** Opens the view's sheet or part once the tab is shown. */
  readonly act?: (page: Page) => Promise<void>;
  /** Waits for the sheet the act opened. */
  readonly wait?: string;
  /** A different seed for this view. */
  readonly seed?: Record<string, unknown>;
}

async function tap(page: Page, selector: string): Promise<void> {
  const loc = page.locator(selector).first();
  await loc.waitFor({ state: 'attached', timeout: 8000 });
  await loc.evaluate((el) => (el as HTMLElement).scrollIntoView({ block: 'center' }));
  // A pointer-up press (the Button primitive fires on release), then a click for plain buttons.
  await loc.click({ timeout: 4000 }).catch(() => loc.evaluate((el) => (el as HTMLElement).click()));
}

const TABS: Record<AuditPhase, readonly string[]> = {
  egg_laying: [],
  colony: ['wrkr', 'build', 'log'],
  combat: ['wrkr', 'build', 'front:war', 'log'],
  expansion: ['wrkr', 'build', 'front:war', 'front:map', 'log'],
  space: ['wrkr', 'build', 'front:war', 'front:map', 'front:stars', 'log'],
  transcendence: ['wrkr', 'build', 'front:war', 'front:map', 'front:stars', 'log'],
};

export function viewsFor(phase: AuditPhase): View[] {
  const views: View[] = [{ name: 'nest' }];
  for (const t of TABS[phase]) {
    const [tab, segment] = t.split(':');
    views.push({ name: segment ? `front-${segment}` : tab, tab, segment });
  }
  views.push({ name: 'resource-sheet', act: (p) => tap(p, '[data-resource-strip]'), wait: '[data-resource-sheet]' });
  views.push({
    name: 'settings',
    act: async (p) => {
      await tap(p, '[data-resource-strip]');
      await tap(p, '[data-resource-sheet] [data-action="settings"]');
    },
    wait: '[data-settings-sheet]',
  });
  if (phase === 'egg_laying') views.push({ name: 'brood-peek', act: (p) => tap(p, '[data-scene="nest"] button[data-chamber="brood"]'), wait: '[data-sheet="peek"]' });
  if (phase === 'colony') {
    views.push({ name: 'room-choice', act: (p) => tap(p, '[data-nest-primary="dig"] button'), wait: '[data-room-job-choice]' });
    views.push({ name: 'room-jobs-sheet', act: (p) => tap(p, '[data-room-jobs-assign]'), wait: '[data-room-jobs-sheet]' });
    views.push({ name: 'decision', seed: VARIANTS.colony_decision, wait: '#decision-popup' });
    views.push({
      name: 'intruder-part',
      act: async (p) => {
        await tap(p, '[data-action="view-nest"]');
        await tap(p, 'button[data-closeup-part="intruder"]');
      },
      wait: '[data-closeup-panel="intruder"]',
    });
  }
  if (phase !== 'egg_laying') views.push({ name: 'nest-closeup', act: (p) => tap(p, '[data-action="view-nest"]'), wait: '[data-nest-closeup]' });
  if (phase === 'combat') {
    views.push({
      name: 'battle-summary',
      tab: 'front',
      segment: 'war',
      act: async (p) => {
        await tap(p, '[data-primary-for="front"] [data-action="fight"]');
        await p.clock.runFor(15_000);
      },
      wait: '[data-sheet]',
    });
  }
  if (phase === 'expansion' || phase === 'space' || phase === 'transcendence') {
    views.push({ name: 'tile-peek', tab: 'front', segment: 'map', act: (p) => tap(p, '[data-tile][data-x="1"][data-y="0"]'), wait: '[data-sheet="peek"]' });
  }
  if (phase === 'space' || phase === 'transcendence') {
    views.push({ name: 'planet-peek', tab: 'front', segment: 'stars', act: (p) => tap(p, '[data-planet="MARS"]'), wait: '[data-sheet="peek"]' });
  }
  return views;
}

export async function openTab(page: Page, tab: string, segment?: string): Promise<void> {
  await tap(page, `[data-tab="${tab}"]`);
  if (segment) await tap(page, `[data-segment="${segment}"]`);
}
