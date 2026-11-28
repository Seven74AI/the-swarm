import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, render } from '@testing-library/preact';
import '@preact/signals';
import { gameState } from '../../../../src/state/gameSignal';
import { Phase } from '../../../../src/phases/phases';
import { createOverlayController, type OverlayController } from '../../../../src/ui/shell/OverlayController';
import { OverlayHost } from '../../../../src/ui/shell/OverlayHost';
import { createSheetController, type SheetController } from '../../../../src/ui/shell/SheetController';
import { SheetHost } from '../../../../src/ui/shell/SheetHost';
import { NestSceneArea } from '../../../../src/ui/nest/NestSceneArea';
import { openNestCloseUp } from '../../../../src/ui/overlays/NestCloseUp';
import { makeState } from '../../helpers/makeState';
import { testActions } from '../../helpers/actions';

/** Story 9.27 (FR71, UX-DR52): the nest close-up shows everything in the nest. */
const initial = gameState.value;
let overlays: OverlayController;
let sheets: SheetController;

function app() {
  const actions = testActions();
  return render(
    <>
      <NestSceneArea lay={() => ({ ok: true })} feed={() => actions.feed()} roomJobs={actions} sheets={sheets} overlays={overlays} />
      <SheetHost sheets={sheets} />
      <OverlayHost overlays={overlays} />
    </>,
  ).container;
}

const colony = () => {
  const s = makeState({ phase: Phase.COLONY, resources: { workers: 12, eggs: 3, larvae: 4, stone: 1e6 }, workersAssigned: { gather: 5, guard: 2 } });
  return {
    ...s,
    dig: { ...s.dig, roomsDug: 4 },
    roomJobs: { jobs: { ...s.roomJobs.jobs, gallery: 1 }, fresh: 3 },
    finds: { ...s.finds, counts: { ...s.finds.counts, stone_seam: 2 } },
    intruder: { kind: 'beetle' as const, msLeft: 30_000, carry: 0, taken: 0 },
  };
};

describe('the nest close-up', () => {
  beforeEach(() => {
    overlays = createOverlayController();
    sheets = createSheetController();
  });
  afterEach(() => {
    cleanup();
    gameState.value = initial;
  });

  it('VIEW NEST opens it full screen, as an overlay that holds sheets; CLOSE closes it and focus goes back', () => {
    gameState.value = colony();
    const root = app();
    const view = root.querySelector<HTMLButtonElement>('[data-action="view-nest"]')!;
    view.focus();
    act(() => view.click());
    expect(root.querySelector('[data-nest-closeup]')).not.toBeNull();
    expect(overlays.held.value).toBe(true);
    act(() => root.querySelector<HTMLButtonElement>('[data-closeup-close]')!.click());
    expect(root.querySelector('[data-nest-closeup]')).toBeNull();
    // Focus goes back to what opened it.
    expect(document.activeElement?.closest('[data-action="view-nest"]')).not.toBeNull();
  });

  it('every part is a labelled button; each shows its facts in the panel, from the state', () => {
    gameState.value = colony();
    const root = app();
    act(() => root.querySelector<HTMLButtonElement>('[data-action="view-nest"]')!.click());
    const parts = [...root.querySelectorAll<HTMLButtonElement>('button[data-closeup-part]')].map((b) => b.dataset.closeupPart);
    expect(parts).toEqual(['queen', 'brood', 'workers', 'rooms', 'intruder', 'finds']);
    const show = (p: string) => act(() => root.querySelector<HTMLButtonElement>(`button[data-closeup-part="${p}"]`)!.click());
    show('brood');
    expect(root.querySelector('[data-closeup-panel="brood"] [data-closeup-count="larvae"]')!.textContent).toBe('4');
    show('workers');
    expect(root.querySelector('[data-closeup-panel="workers"] [data-closeup-count="guard"]')!.textContent).toBe('2');
    show('rooms');
    expect(root.querySelector('[data-closeup-rooms="gallery"]')!.textContent).toBe('1');
    show('intruder');
    expect(root.querySelector('[data-closeup-panel="intruder"] [data-intruder-fact="guards"]')!.textContent).toBe('2 GUARDS');
    show('finds');
    expect(root.querySelector('[data-closeup-finds="stone_seam"]')!.textContent).toBe('2');
    expect(root.querySelector('button[data-closeup-part="finds"]')!.getAttribute('aria-pressed')).toBe('true');
  });

  it('a room job changes from its own panel, through the action', () => {
    gameState.value = colony();
    const root = app();
    act(() => root.querySelector<HTMLButtonElement>('[data-action="view-nest"]')!.click());
    act(() => root.querySelector<HTMLButtonElement>('button[data-closeup-part="rooms"]')!.click());
    act(() => root.querySelector<HTMLButtonElement>('button[data-closeup-job-add="larder"]')!.click());
    expect(gameState.value.roomJobs.jobs.larder).toBe(1);
  });

  it('the workers chamber and the intruder open it on their part (the peeks are gone)', () => {
    gameState.value = colony();
    const root = app();
    act(() => root.querySelector<HTMLButtonElement>('button[data-chamber="workers"]')!.click());
    expect(root.querySelector('[data-closeup-panel="workers"]')).not.toBeNull();
    expect(sheets.state.value.open).toBeNull();
    act(() => root.querySelector<HTMLButtonElement>('[data-closeup-close]')!.click());
    act(() => root.querySelector<HTMLButtonElement>('.nest-scene button[data-intruder]')!.click());
    expect(root.querySelector('[data-closeup-panel="intruder"]')).not.toBeNull();
    expect(sheets.state.value.open).toBeNull();
  });

  it('the queen tells her eggs, the brood its keep target once laying is automated', () => {
    const s = colony();
    gameState.value = { ...s, automation: { ...s.automation, performed: { ...s.automation.performed, lay: 1_000 } } };
    const root = app();
    act(() => root.querySelector<HTMLButtonElement>('[data-action="view-nest"]')!.click());
    act(() => root.querySelector<HTMLButtonElement>('button[data-closeup-part="queen"]')!.click());
    expect(root.querySelector('[data-closeup-panel="queen"]')!.textContent).toMatch(/QUEEN LAYS/);
  });

  it('a tap on the drawing opens it; Tab stays inside while it is open', () => {
    gameState.value = colony();
    const root = app();
    act(() => root.querySelector<HTMLElement>('[data-nest-scene] .nest-stage')!.click());
    const view = root.querySelector<HTMLElement>('[data-nest-closeup]')!;
    expect(view).not.toBeNull();
    const buttons = [...view.querySelectorAll<HTMLButtonElement>('button')];
    buttons.at(-1)!.focus();
    act(() => void document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true })));
    expect(view.contains(document.activeElement)).toBe(true);
  });

  it('never opens over a modal sheet; an open peek closes first', () => {
    gameState.value = colony();
    sheets.open({ priority: 'decision', render: () => <div data-test-modal="" /> });
    expect(openNestCloseUp(overlays, sheets)).toBeNull();
    expect(overlays.held.value).toBe(false);
    const other = createSheetController();
    other.open({ priority: 'peek', render: () => <div /> });
    expect(openNestCloseUp(overlays, other)).not.toBeNull();
    expect(other.state.value.open).toBeNull();
  });
});
