import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, cleanup, act } from '@testing-library/preact';
import { ExplorationResultSheet } from '../../../../src/ui/sheets/ExplorationResultSheet';
import { createSheetController, type SheetController } from '../../../../src/ui/shell/SheetController';
import { SheetHost } from '../../../../src/ui/shell/SheetHost';

/** Story 7.2 (UX-DR45): an exploration's result sheet, like an expedition's. */
describe('ExplorationResultSheet', () => {
  let sheets: SheetController;
  beforeEach(() => {
    sheets = createSheetController();
  });
  afterEach(() => cleanup());

  function show(r: Parameters<typeof ExplorationResultSheet>[0]['r']) {
    render(<SheetHost sheets={sheets} />);
    act(() => void sheets.open({ priority: 'modal', render: () => <ExplorationResultSheet r={r} /> }));
    return document.querySelector(`[data-exploration-result="${r.result}"]`)!;
  }

  it('names the planet and lists what came back', () => {
    const sheet = show({ destination: 'EUROPA', result: 'success', voidCrystals: 6, antimatter: 0, darkMatter: 0, food: 10 });
    expect(sheet.textContent).toContain('EUROPA');
    const loot = sheet.querySelector('[data-exploration-fact="loot"]')!.textContent!;
    expect(loot).toMatch(/VOID CRYSTALS \+6/);
    expect(loot).not.toMatch(/ANTIMATTER/);
  });

  it('a failure says it brought nothing', () => {
    const sheet = show({ destination: 'MARS', result: 'failure', voidCrystals: 0, antimatter: 0, darkMatter: 0, food: 0 });
    expect(sheet.querySelector('[data-exploration-fact="loot"]')!.textContent).toBe('BROUGHT NOTHING');
  });
});
