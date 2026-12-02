import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, cleanup, act, fireEvent } from '@testing-library/preact';
import '@preact/signals';
import { gameState } from '../../../../src/state/gameSignal';
import { Phase } from '../../../../src/phases/phases';
import { NestSceneArea } from '../../../../src/ui/nest/NestSceneArea';
import { createSheetController, type SheetController } from '../../../../src/ui/shell/SheetController';
import { SheetHost } from '../../../../src/ui/shell/SheetHost';
import { sceneBalance } from '../../../../src/data/balance/scene';
import { formatFull } from '../../../../src/utils/format';
import { testActions } from '../../helpers/actions';
import { makeState } from '../../helpers/makeState';
import { spoken, visibleText } from '../../helpers/a11y';

/**
 * NEST's scene area: the nest scene (Story 8.5) in place of the Story 1.22
 * placeholder. After Phase 1 it keeps a secondary LAY EGG so eggs stay
 * producible; each chamber opens a peek sheet with that chamber's counts.
 */

const initial = gameState.value;
let sheets: SheetController;

function area(feed?: () => { readonly ok: boolean }) {
  return render(
    <>
      <NestSceneArea lay={() => ({ ok: true })} feed={feed} sheets={sheets} />
      <SheetHost sheets={sheets} />
    </>,
  ).container;
}

describe('NestSceneArea (Story 1.22, Story 8.5)', () => {
  beforeEach(() => {
    sheets = createSheetController();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    gameState.value = initial;
  });

  it('draws the nest scene in place of the placeholder, with no lay control in Phase 1', () => {
    gameState.value = makeState({ phase: Phase.EGG_LAYING, resources: { eggs: 3, larvae: 2, workers: 0 } });
    const c = area();
    expect(c.querySelector('[data-nest-scene]')).not.toBeNull();
    expect(c.querySelector('[data-nest-scene="placeholder"]')).toBeNull();
    expect(c.querySelector('[data-nest-scene] [data-scene="nest"]')!.getAttribute('aria-label')).toBe('Nest: 0 workers, 3 eggs, 2 larvae');
    expect(c.querySelector('#click-egg')).toBeNull();
  });

  it('holds a secondary LAY EGG after Phase 1, so eggs stay producible', () => {
    gameState.value = makeState({ phase: Phase.COLONY });
    const actions = testActions();
    const c = render(<NestSceneArea lay={() => actions.layEgg()} sheets={sheets} />).container;
    const btn = c.querySelector<HTMLButtonElement>('[data-nest-scene] #click-egg');
    expect(btn).not.toBeNull();
    expect(btn!.dataset.kind).toBe('secondary');
    const before = gameState.value.stats.totalEggsLaid;
    act(() => btn!.click());
    expect(gameState.value.stats.totalEggsLaid).toBeGreaterThan(before);
  });

  it('follows the colony at most every refresh period, never on every write', () => {
    vi.useFakeTimers();
    gameState.value = makeState({ resources: { eggs: 3, larvae: 2, workers: 5 } });
    const c = area();
    const label = () => c.querySelector('[data-scene="nest"]')!.getAttribute('aria-label');
    const s = gameState.value;
    act(() => {
      gameState.value = { ...s, resources: { ...s.resources, workers: 6 } };
    });
    const t = gameState.value;
    act(() => {
      gameState.value = { ...t, resources: { ...t.resources, workers: 7 } };
    });
    expect(label()).not.toContain('7 workers');
    act(() => {
      vi.advanceTimersByTime(sceneBalance.viewRefreshMs);
    });
    expect(label()).toContain('7 workers');
  });

  it("opens a peek sheet with the brood chamber's counts", () => {
    gameState.value = makeState({ resources: { eggs: 1234, larvae: 56, workers: 7 } });
    const c = area();
    act(() => {
      fireEvent.click(c.querySelector('button[data-chamber="brood"]')!);
    });
    const peek = document.querySelector('[data-sheet="peek"][data-chamber-peek="brood"]')!;
    expect(peek).not.toBeNull();
    expect(peek.querySelector('[data-sheet-header]')!.textContent).toMatch(/BROOD/);
    expect(peek.querySelector('[data-chamber-count="queen"]')!.textContent).toBe('1');
    expect(peek.querySelector('[data-chamber-count="eggs"]')!.textContent).toBe(formatFull(1234));
    expect(peek.querySelector('[data-chamber-count="larvae"]')!.textContent).toBe(formatFull(56));
  });

  it('from Colony on, tapping the brood feeds it and opens no peek; it is named "Feed the brood" (Story 9.4)', () => {
    const actions = testActions();
    gameState.value = makeState({ phase: Phase.COLONY, resources: { eggs: 3, larvae: 4, workers: 7, nestCapacity: 20 }, larvaPipeline: { count: 4, progress: 0 } });
    const c = area(actions.feed);
    const brood = c.querySelector<HTMLButtonElement>('button[data-chamber="brood"]')!;
    expect(spoken(brood)).toMatch(/^Feed the brood/);
    expect(brood.getAttribute('aria-disabled')).not.toBe('true');
    // Story 12.6: the label is the short form, FEED eggs·larvae; the full counts are in the brood line.
    expect(visibleText(brood)).toBe('FEED 3\u2009·\u20094');
    expect(c.querySelector('[data-brood-counts]')!.textContent).toMatch(/3 EGGS.*4 LARVAE/);
    act(() => {
      fireEvent.click(brood);
    });
    expect(gameState.value.resources.workers).toBeGreaterThan(7);
    expect(document.querySelector('[data-chamber-peek="brood"]')).toBeNull();
    // The workers chamber keeps its peek.
    act(() => {
      fireEvent.click(c.querySelector('button[data-chamber="workers"]')!);
    });
    expect(document.querySelector('[data-chamber-peek="workers"]')).not.toBeNull();
  });

  it('from Colony on the brood says why it cannot feed: a full nest, or no larvae; DIG stays the move', () => {
    const actions = testActions();
    gameState.value = makeState({ phase: Phase.COLONY, resources: { larvae: 4, workers: 20, nestCapacity: 20 }, larvaPipeline: { count: 4, progress: 0 } });
    let c = area(actions.feed);
    let brood = c.querySelector<HTMLButtonElement>('button[data-chamber="brood"]')!;
    expect(brood.getAttribute('aria-disabled')).toBe('true');
    // Story 12.6: blocked, the button shows only its disabled face; the reason is the brood line's reason line.
    expect(visibleText(brood)).toMatch(/^BROOD \d+\s·\s\d+$/);
    expect(brood.querySelector('[data-feed-reason]')).toBeNull();
    const reason = c.querySelector('[data-brood-feed] [data-reason][data-feed-reason]')!;
    expect(reason.textContent).toBe('nest full');
    expect(spoken(brood)).toMatch(/nest full/);
    const before = gameState.value;
    act(() => {
      fireEvent.click(brood);
    });
    expect(gameState.value).toBe(before);
    expect(document.querySelector('[data-chamber-peek="brood"]')).toBeNull();
    cleanup();
    gameState.value = makeState({ phase: Phase.COLONY, resources: { larvae: 0, workers: 5, nestCapacity: 20 } });
    c = area(actions.feed);
    brood = c.querySelector<HTMLButtonElement>('button[data-chamber="brood"]')!;
    expect(brood.getAttribute('aria-disabled')).toBe('true');
    expect(c.querySelector('[data-brood-feed] [data-reason][data-feed-reason]')!.textContent).toBe('no larvae');
  });

  it('the brood shows the feed prompt only while FEED can act, else BROOD with the reason, never both (#491)', () => {
    const states = [
      makeState({ phase: Phase.COLONY, resources: { eggs: 3, larvae: 4, workers: 7, nestCapacity: 20 }, larvaPipeline: { count: 4, progress: 0 } }),
      makeState({ phase: Phase.COLONY, resources: { larvae: 4, workers: 20, nestCapacity: 20 }, larvaPipeline: { count: 4, progress: 0 } }),
      makeState({ phase: Phase.COLONY, resources: { larvae: 0, workers: 5, nestCapacity: 20 } }),
    ];
    const seen = new Set<boolean>();
    for (const state of states) {
      const actions = testActions();
      gameState.value = state;
      const c = area(actions.feed);
      const brood = c.querySelector<HTMLButtonElement>('button[data-chamber="brood"]')!;
      const prompt = visibleText(brood).startsWith('FEED ');
      const named = spoken(brood).startsWith('Feed the brood');
      const reason = c.querySelector('[data-feed-reason]') !== null;
      // FEED's own Result, from the very state the label was drawn from.
      const acts = actions.feed().ok;
      seen.add(acts);
      expect(prompt).toBe(acts);
      expect(named).toBe(acts);
      expect(reason).toBe(!acts);
      if (!acts) expect(visibleText(brood)).toMatch(/^BROOD \d+\s·\s\d+$/);
      cleanup();
    }
    // Both sides were exercised.
    expect(seen).toEqual(new Set([true, false]));
  });

  it('from Colony on: the brood line under the scene, the laying target in it, and LAY EGG on the queen (Story 9.7)', () => {
    gameState.value = makeState({ phase: Phase.COLONY, resources: { eggs: 4, larvae: 2, workers: 5 }, automation: { performed: { lay: 20 } } });
    const c = render(
      <>
        <NestSceneArea lay={() => ({ ok: true })} automation={testActions()} sheets={sheets} />
        <SheetHost sheets={sheets} />
      </>,
    ).container;
    const line = c.querySelector('[data-brood-feed]')!;
    expect(line.querySelector('[data-brood-counts]')!.textContent).toMatch(/^BROOD\W+4 EGGS\W+2 LARVAE$/);
    expect(line.querySelector('[data-automation="lay"]')).not.toBeNull();
    // Compact: steps of one, no multiplier row.
    expect(line.querySelector('.stepper__multipliers')).toBeNull();
    expect(c.querySelector('[data-queen-tap] #click-egg')).not.toBeNull();
  });

  it('Phase 1 has no brood line and no queen tap: LAY EGG is the primary action', () => {
    gameState.value = makeState({ phase: Phase.EGG_LAYING });
    const c = area();
    expect(c.querySelector('[data-brood-feed]')).toBeNull();
    expect(c.querySelector('[data-queen-tap]')).toBeNull();
  });

  it('Phase 1 keeps the brood peek and has no FEED', () => {
    gameState.value = makeState({ phase: Phase.EGG_LAYING, resources: { larvae: 4, workers: 2 } });
    const c = area(testActions().feed);
    expect(spoken(c.querySelector('button[data-chamber="brood"]')!)).toMatch(/^Brood/);
    expect(c.querySelector('[data-feed-reason]')).toBeNull();
  });

  it("opens a peek sheet with the worker chamber's counts, by role after Phase 1", () => {
    gameState.value = makeState({
      phase: Phase.COLONY,
      resources: { workers: 20 },
      workersAssigned: { gather: 8, tend: 4, dig: 0, guard: 2, researchers: 0 },
    });
    const c = area();
    act(() => {
      fireEvent.click(c.querySelector('button[data-chamber="workers"]')!);
    });
    const peek = document.querySelector('[data-sheet="peek"][data-chamber-peek="workers"]')!;
    expect(peek.querySelector('[data-chamber-count="workers"]')!.textContent).toBe('20');
    expect(peek.querySelector('[data-chamber-count="gather"]')!.textContent).toBe('8');
    expect(peek.querySelector('[data-chamber-count="free"]')).not.toBeNull();
  });

  it('hands the scene its starving flag, so a starving colony thins while the label keeps the count (Story 8.7)', () => {
    gameState.value = makeState({ resources: { eggs: 0, larvae: 0, workers: 30, food: 0 }, workersAssigned: { gather: 0, tend: 30, dig: 0, guard: 0, researchers: 0 } });
    const c = area();
    expect(c.querySelector('[data-scene="nest"]')!.hasAttribute('data-starving')).toBe(true);
    expect(c.querySelector('[data-chamber="workers"]')!.textContent).toContain('30');
  });

  it('hands the scene the rooms dug, so it frames them (Story 9.6)', () => {
    vi.useFakeTimers();
    gameState.value = makeState({ phase: Phase.COLONY, resources: { workers: 5 }, dig: { roomsDug: 2, progress: 0, carry: 0, roomsByHand: 2, auto: false } });
    const c = area();
    expect(c.querySelectorAll('[data-scene-part="room"]')).toHaveLength(2);
    const s = gameState.value;
    act(() => {
      gameState.value = { ...s, dig: { ...s.dig, roomsDug: 3 } };
    });
    act(() => {
      vi.advanceTimersByTime(sceneBalance.viewRefreshMs);
    });
    expect(c.querySelectorAll('[data-scene-part="room"]')).toHaveLength(3);
  });
});

describe('NestSceneArea: the starving line (Story 9.16)', () => {
  beforeEach(() => {
    sheets = createSheetController();
  });
  afterEach(() => {
    cleanup();
    gameState.value = initial;
  });

  it('reads the starving verdict in warn while the colony starves, and nothing otherwise', async () => {
    const { verdictText, getVerdict } = await import('../../../../src/systems/Verdict');
    gameState.value = makeState({ phase: Phase.COLONY, resources: { workers: 20, food: 0, nestCapacity: 100 }, workersAssigned: { tend: 20 } });
    const line = area().querySelector('[data-starving-line]')!;
    expect(line.textContent).toBe(verdictText(getVerdict(gameState.value)));
    expect(line.hasAttribute('data-warn')).toBe(true);
    cleanup();
    gameState.value = makeState({ phase: Phase.COLONY, resources: { workers: 20, food: 5_000, nestCapacity: 100 }, workersAssigned: { gather: 20 } });
    expect(area().querySelector('[data-starving-line]')).toBeNull();
  });
});

describe('a find in the scene (Story 9.22)', () => {
  beforeEach(() => {
    sheets = createSheetController();
  });
  afterEach(() => {
    cleanup();
    gameState.value = initial;
  });
  const at = (last: { kind: 'stone_seam'; room: number } | null, rooms: number) =>
    makeState({
      phase: Phase.COLONY,
      dig: { roomsDug: rooms, progress: 0, carry: 0, roomsByHand: 0, auto: false, mandibles: 0, reinforced: 0, crowdedThisRun: false },
      finds: { counts: { seed_cache: 0, stone_seam: last ? 1 : 0, nectar_pocket: 0, old_root: 0 }, last },
    });

  it('marks the room of the newest find while it is the newest room', () => {
    gameState.value = at({ kind: 'stone_seam', room: 2 }, 3);
    const mark = area().querySelector('svg [data-scene-part="find"]');
    expect(mark?.getAttribute('data-find')).toBe('stone_seam');
  });

  it('the mark goes once the next room opens, and there is none without a find', () => {
    gameState.value = at({ kind: 'stone_seam', room: 2 }, 4);
    expect(area().querySelector('svg [data-scene-part="find"]')).toBeNull();
    cleanup();
    gameState.value = at(null, 4);
    expect(area().querySelector('svg [data-scene-part="find"]')).toBeNull();
  });
});

describe('an intruder in the scene (Story 9.23)', () => {
  beforeEach(() => {
    sheets = createSheetController();
  });
  afterEach(() => {
    cleanup();
    gameState.value = initial;
  });
  const withIntruder = (kind: 'beetle' | 'centipede' | 'rival_scout' | null, guards = 2) => {
    const s = makeState({ phase: Phase.COLONY, resources: { workers: 10 }, workersAssigned: { guard: guards } });
    return { ...s, intruder: kind ? { kind, msLeft: 30_000, carry: 0, taken: 0 } : null };
  };

  it('draws it as a labelled button where it raids; none without one', () => {
    gameState.value = withIntruder('centipede');
    const btn = area().querySelector<HTMLButtonElement>('button[data-intruder="centipede"]');
    expect(btn).not.toBeNull();
    expect(btn!.getAttribute('aria-label')).toMatch(/centipede/);
    cleanup();
    gameState.value = withIntruder(null);
    expect(area().querySelector('[data-intruder]')).toBeNull();
  });

  it('a tap opens its peek: what it takes, when it leaves, the guards it faces; DIG stays live (a peek)', () => {
    gameState.value = withIntruder('beetle', 3);
    const root = area();
    act(() => root.querySelector<HTMLButtonElement>('button[data-intruder]')!.click());
    const peek = root.querySelector('[data-intruder-peek="beetle"]');
    expect(peek).not.toBeNull();
    expect(peek!.querySelector('[data-intruder-fact="takes"]')!.textContent).toMatch(/FOOD/);
    expect(peek!.querySelector('[data-intruder-fact="stays"]')!.textContent).toMatch(/^LEAVES IN /);
    expect(peek!.querySelector('[data-intruder-fact="guards"]')!.textContent).toBe('3 GUARDS');
  });
});

describe('the intruder peek never blocks play (Story 9.23)', () => {
  beforeEach(() => {
    sheets = createSheetController();
  });
  afterEach(() => {
    cleanup();
    gameState.value = initial;
  });
  it('with its peek open, the brood still feeds and no scrim covers the nest', () => {
    const s = makeState({ phase: Phase.COLONY, resources: { workers: 2, nestCapacity: 50, larvae: 5 }, larvaPipeline: { count: 5, progress: 0 } });
    gameState.value = { ...s, intruder: { kind: 'rival_scout', msLeft: 30_000, carry: 0, taken: 0 } };
    let fed = 0;
    const root = area(() => {
      fed += 1;
      return { ok: true };
    });
    act(() => root.querySelector<HTMLButtonElement>('button[data-intruder]')!.click());
    expect(root.querySelector('[data-intruder-peek]')).not.toBeNull();
    expect(root.querySelector('.sheet-scrim, [data-scrim]')).toBeNull();
    act(() => root.querySelector<HTMLButtonElement>('button[data-chamber="brood"]')!.click());
    expect(fed).toBe(1);
  });
});

describe('a milestone pull-back (Story 9.26)', () => {
  beforeEach(() => {
    sheets = createSheetController();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    gameState.value = initial;
  });

  it('a new pull marks the stage while it plays, then lets go; the nest stays usable', async () => {
    vi.useFakeTimers();
    const { milestonePull, pullBack } = await import('../../../../src/ui/nest/milestonePull');
    const { milestoneBalance } = await import('../../../../src/data/balance/milestones');
    gameState.value = makeState({ phase: Phase.COLONY, resources: { workers: 5 } });
    const root = area();
    const stage = () => root.querySelector<HTMLElement>('.nest-stage')!;
    expect(stage().dataset.pullBack).toBeUndefined();
    act(() => pullBack());
    expect(stage().dataset.pullBack).toBe(String(milestonePull.value));
    expect(root.querySelector('button[data-chamber="brood"]')).not.toBeNull();
    act(() => {
      vi.advanceTimersByTime(milestoneBalance.pullMs + milestoneBalance.holdMs + milestoneBalance.returnMs + 1);
    });
    expect(stage().dataset.pullBack).toBeUndefined();
  });
});

describe('a milestone pull-back under reduced motion (Story 9.26)', () => {
  beforeEach(() => {
    sheets = createSheetController();
  });
  afterEach(() => {
    cleanup();
    delete document.documentElement.dataset.reducedMotion;
    delete (HTMLElement.prototype as { animate?: unknown }).animate;
    gameState.value = initial;
  });

  it('moves nothing: the stage holds (marked) but never animates; with motion it does', async () => {
    const { pullBack } = await import('../../../../src/ui/nest/milestonePull');
    const animate = vi.fn(() => ({ cancel: () => {} }));
    (HTMLElement.prototype as { animate?: unknown }).animate = animate;
    gameState.value = makeState({ phase: Phase.COLONY, resources: { workers: 5 } });
    document.documentElement.dataset.reducedMotion = 'true';
    const root = area();
    act(() => pullBack());
    expect(root.querySelector<HTMLElement>('.nest-stage')!.dataset.pullBack).toBeDefined();
    expect(animate.mock.calls.some((c) => JSON.stringify(c).includes('scale('))).toBe(false);
    delete document.documentElement.dataset.reducedMotion;
    act(() => pullBack());
    expect(animate.mock.calls.some((c) => JSON.stringify(c).includes('scale('))).toBe(true);
  });
});
