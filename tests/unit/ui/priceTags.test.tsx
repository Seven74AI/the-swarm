/**
 * Story 11.4 (#437): the controls that change who eats show the food it
 * costs. A role's `[+]` moves a free worker, so its tag is the net food
 * change of that move (more food for GATHER, less for any other role: the
 * worker stops bringing in idle food). The maturing larvae show the food the
 * new workers will eat (`+x/M EATEN`). Values come from the rate functions.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/preact';
import '@preact/signals';
import { gameState } from '../../../src/state/gameSignal';
import { Phase } from '../../../src/phases/phases';
import { WorkersTab } from '../../../src/ui/wrkr/WorkersTab';
import { BroodLine } from '../../../src/ui/nest/BroodLine';
import { foodParts } from '../../../src/systems/ResourceSystem';
import { freeRooms } from '../../../src/systems/Brood';
import { moveWorkers, netFoodPerSec } from '../../../src/systems/Workforce';
import { formatSheetRate } from '../../../src/utils/format';
import { PRICE_TAG_COPY } from '../../../src/data/content/verdicts';
import { testActions } from '../helpers/actions';
import { makeState } from '../helpers/makeState';
import { createSheetController } from '../../../src/ui/shell/SheetController';

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
});

const seed = (over: Parameters<typeof makeState>[0] = {}) => {
  gameState.value = makeState({ phase: Phase.COLONY, resources: { workers: 12, food: 500, nestCapacity: 1000 }, ...over });
};

describe("a role's [+] shows the food the move costs (Story 11.4)", () => {
  it('GATHER brings food in, another role costs the food an idle worker would bring', () => {
    seed();
    const s = gameState.value;
    const c = render(<WorkersTab actions={testActions()} />).container;
    const tag = (role: string) => c.querySelector(`[data-role="${role}"] [data-role-food]`);
    const delta = (role: 'gather' | 'dig') => netFoodPerSec(moveWorkers(s, 'free', role, 1)) - netFoodPerSec(s);
    expect(delta('gather')).toBeGreaterThan(0);
    expect(tag('gather')!.textContent).toBe(PRICE_TAG_COPY.role(formatSheetRate(delta('gather'))));
    expect(tag('gather')!.hasAttribute('data-warn')).toBe(false);
    // An idle worker brings in a little food, so any other role costs it.
    expect(delta('dig')).toBeLessThan(0);
    expect(tag('dig')!.textContent).toBe(PRICE_TAG_COPY.role(formatSheetRate(delta('dig'))));
    expect(tag('dig')!.hasAttribute('data-warn')).toBe(true);
  });

  it('shows no tag with no free worker to move', () => {
    seed({ resources: { workers: 4, food: 500, nestCapacity: 1000 }, workersAssigned: { gather: 4 } });
    const c = render(<WorkersTab actions={testActions()} />).container;
    expect(c.querySelector('[data-role-food]')).toBeNull();
  });
});

describe('the maturing larvae show the food they will eat (Story 11.4)', () => {
  it('reads +x/M EATEN for the larvae waiting, from the eater cost the sheet uses', () => {
    seed({ resources: { workers: 12, food: 500, nestCapacity: 1000, larvae: 6 }, larvaPipeline: { count: 6, progress: 0 } });
    const c = render(<BroodLine sheets={createSheetController()} />).container;
    const eats = foodParts(gameState.value).perWorkerEats * 6;
    expect(c.querySelector('[data-brood-eats]')!.textContent).toBe(PRICE_TAG_COPY.larvae(formatSheetRate(eats)));
  });

  it('counts only the larvae the free rooms can take: a full nest adds no eater', () => {
    seed({ resources: { workers: 12, food: 500, nestCapacity: 14, larvae: 6 }, larvaPipeline: { count: 6, progress: 0 } });
    const c = render(<BroodLine sheets={createSheetController()} />).container;
    const rooms = freeRooms(gameState.value);
    expect(rooms).toBeGreaterThan(0);
    expect(rooms).toBeLessThan(6);
    expect(c.querySelector('[data-brood-eats]')!.textContent).toBe(PRICE_TAG_COPY.larvae(formatSheetRate(foodParts(gameState.value).perWorkerEats * rooms)));
    cleanup();
    seed({ resources: { workers: 12, food: 500, nestCapacity: 12, larvae: 6 }, larvaPipeline: { count: 6, progress: 0 } });
    expect(render(<BroodLine sheets={createSheetController()} />).container.querySelector('[data-brood-eats]')).toBeNull();
  });

  it('shows nothing with no larvae waiting', () => {
    seed({ resources: { workers: 12, food: 500, nestCapacity: 1000, larvae: 0 }, larvaPipeline: { count: 0, progress: 0 } });
    expect(render(<BroodLine sheets={createSheetController()} />).container.querySelector('[data-brood-eats]')).toBeNull();
  });
});
