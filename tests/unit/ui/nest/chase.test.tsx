/**
 * Story 11.5 (#436): a tap on the intruder, in the scene or the close-up,
 * chases it (`actions.chaseIntruder`); its facts stay reachable through the
 * close-up's INTRUDER part. Driving it out writes its line, with the reward.
 */
import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { render, cleanup, act } from '@testing-library/preact';
import '@preact/signals';
import { gameState } from '../../../../src/state/gameSignal';
import { Phase } from '../../../../src/phases/phases';
import { NestSceneArea } from '../../../../src/ui/nest/NestSceneArea';
import { createSheetController, type SheetController } from '../../../../src/ui/shell/SheetController';
import { SheetHost } from '../../../../src/ui/shell/SheetHost';
import { createOverlayController, type OverlayController } from '../../../../src/ui/shell/OverlayController';
import { OverlayHost } from '../../../../src/ui/shell/OverlayHost';
import { openNestCloseUp } from '../../../../src/ui/overlays/NestCloseUp';
import { intruderChasedLine } from '../../../../src/data/content/intruders';
import { EventBus } from '../../../../src/engine/EventBus';
import { EventLog } from '../../../../src/ui/log/EventLog';
import { testActions } from '../../helpers/actions';
import { makeState } from '../../helpers/makeState';

let sheets: SheetController;
let overlays: OverlayController;
const initial = gameState.value;

beforeEach(() => {
  sheets = createSheetController();
  overlays = createOverlayController();
  const s = makeState({ phase: Phase.COLONY, resources: { workers: 10, food: 100, nestCapacity: 100 } });
  gameState.value = { ...s, intruder: { kind: 'beetle', msLeft: 30_000, carry: 0, taken: 0, chaseMs: 0 } };
});
afterEach(() => {
  cleanup();
  document.body.replaceChildren();
  gameState.value = initial;
});

describe('a tap chases the intruder (Story 11.5)', () => {
  it('in the scene: the tap chases it and opens no peek over play', () => {
    let chased = 0;
    const root = render(
      <>
        <NestSceneArea lay={() => ({ ok: true })} chase={() => ((chased += 1), { ok: true })} sheets={sheets} overlays={overlays} />
        <SheetHost sheets={sheets} />
        <OverlayHost overlays={overlays} />
      </>,
    ).container;
    act(() => root.querySelector<HTMLButtonElement>('button[data-intruder][data-intruder-chase]')!.click());
    expect(chased).toBe(1);
    expect(root.querySelector('[data-intruder-peek]')).toBeNull();
    expect(root.querySelector('[data-nest-closeup]')).toBeNull();
  });

  it('through the real action: two taps cut its stay, then the cooldown refuses until it runs out', () => {
    const actions = testActions();
    const before = gameState.value.intruder!.msLeft;
    expect(actions.chaseIntruder().ok).toBe(true);
    expect(gameState.value.intruder!.msLeft).toBeLessThan(before);
    const again = actions.chaseIntruder();
    expect(again).toEqual({ ok: false, reason: 'not_ready' });
  });

  it('its facts have their own control beside VIEW NEST; the intruder button says it chases', () => {
    let chased = 0;
    const root = render(
      <>
        <NestSceneArea lay={() => ({ ok: true })} chase={() => ((chased += 1), { ok: true })} sheets={sheets} overlays={overlays} />
        <SheetHost sheets={sheets} />
        <OverlayHost overlays={overlays} />
      </>,
    ).container;
    expect(root.querySelector('button[data-intruder]')!.getAttribute('aria-label')).toMatch(/^chase it out/);
    const facts = root.querySelector<HTMLButtonElement>('[data-action="intruder-facts"]')!;
    expect(facts).not.toBeNull();
    act(() => {
      facts.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1, button: 0 }));
      facts.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1, button: 0 }));
    });
    expect(root.querySelector('[data-closeup-panel="intruder"]')).not.toBeNull();
    expect(chased).toBe(0);
  });

  it('in the close-up: the tap chases it, and the INTRUDER part still shows its facts', () => {
    let chased = 0;
    const root = render(<OverlayHost overlays={overlays} />).container;
    act(() => void openNestCloseUp(overlays, sheets, { part: 'workers', chase: () => ((chased += 1), { ok: true }) }));
    act(() => root.querySelector<HTMLButtonElement>('[data-nest-closeup] button[data-intruder]')!.click());
    expect(chased).toBe(1);
    expect(root.querySelector('[data-closeup-panel="intruder"]')).not.toBeNull();
    act(() => root.querySelector<HTMLButtonElement>('button[data-closeup-part="intruder"]')!.click());
    expect(root.querySelector('[data-closeup-panel="intruder"]')).not.toBeNull();
    expect(chased).toBe(1);
  });
});

describe('the log says it was chased out (Story 11.5)', () => {
  it('writes the chased-out line with its reward, and nothing for a tap that only hurried it', () => {
    const bus = new EventBus();
    const log = new EventLog(bus);
    const messages = () => log.entries().map((e) => e.message);
    const before = messages().length;
    bus.emit('intruder_chased', { kind: 'beetle', driven: false, reward: 0, taken: 0 });
    expect(messages().length).toBe(before);
    bus.emit('intruder_chased', { kind: 'beetle', driven: true, reward: 60, taken: 0 });
    expect(messages()).toContain(intruderChasedLine('beetle', 60));
  });
});
