/**
 * Story 12.9 (#645): one visual language. LOG → LEGACY, the prestige tree, the
 * Transcendence panel, the resource sheet rows and WRKR's food stock use the
 * shell's register (DESIGN.md → Typography): upper-case interface copy,
 * sentence-case cost and aside lines, the `Button` primitive for actions.
 *
 * Two checks: a grep of the components' source (no raw `<button>` that does an
 * action, no mixed-case label typed into the markup), and their rendered text
 * (no lower-case letter outside the lines that are sentence case by rule).
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, cleanup, act } from '@testing-library/preact';
import '@preact/signals';
import { gameState } from '../../../src/state/gameSignal';
import { createInitialState, type GameState } from '../../../src/state/GameState';
import { Phase } from '../../../src/phases/phases';
import { PrestigeCard, PrestigeTree } from '../../../src/ui/log/Prestige';
import { LegacySection } from '../../../src/ui/log/LegacySection';
import { Transcendence } from '../../../src/ui/endgame/Transcendence';
import { FoodStock } from '../../../src/ui/wrkr/FoodStock';
import { ResourceRowView } from '../../../src/ui/sheets/ResourceRow';
import { RESOURCES } from '../../../src/ui/shell/resourceCatalog';
import { PRESTIGE_UPGRADES } from '../../../src/data/prestigeTree';
import { testActions } from '../helpers/actions';
import { sparkline } from '../../../src/utils/format';
import { confirmSettings } from '../helpers/confirm';

const COMPONENTS = [
  'src/ui/log/Prestige.tsx',
  'src/ui/log/LegacySection.tsx',
  'src/ui/endgame/Transcendence.tsx',
  'src/ui/sheets/ResourceRow.tsx',
  'src/ui/wrkr/FoodStock.tsx',
] as const;

const source = (file: string): string =>
  readFileSync(resolve(__dirname, '../../..', file), 'utf8')
    // Comments say what they like.
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');

describe('the late-game panels in the shell register: source (Story 12.9)', () => {
  it.each(COMPONENTS)('%s has no raw <button> doing an action: actions use the Button primitive', (file) => {
    // A raw button is allowed only as a disclosure (it opens and closes what follows it: aria-expanded).
    // The tag runs to the first `>` that isn't an arrow's (`=>`), so attribute order doesn't matter.
    const raw = [...source(file).matchAll(/<button\b(?:=>|[^>])*>/g)].map((m) => m[0]);
    expect(raw.filter((tag) => !/aria-expanded=/.test(tag))).toEqual([]);
  });

  it.each(COMPONENTS)('%s types no mixed-case label into its markup', (file) => {
    const src = source(file);
    // Text between tags (no expression), e.g. `>Purchase<`.
    const texts = [...src.matchAll(/>([^<>{}=;()'"`?]*[A-Za-z][^<>{}=;()'"`?]*)</g)].map((m) => m[1].trim()).filter(Boolean);
    // Labels handed to a stat line, e.g. `<Stat label="Legacy Points"`, and a face's words (`verb=`, `headline=`).
    // A Button's own `label=` is its accessible name and may be sentence case: not checked.
    const labels = [
      ...[...src.matchAll(/<Stat\b[^>]*?\blabel="([^"]*)"/g)].map((m) => m[1]),
      ...[...src.matchAll(/\b(?:headline|verb)="([^"]*)"/g)].map((m) => m[1]),
    ];
    // Short strings typed in an expression (`{'Owned'}`, `['Prestige Count', …]`), not prose or keys.
    const literals = [...src.matchAll(/[{[,(?:]\s*'([A-Z][A-Za-z ]{2,24})'/g)].map((m) => m[1]);
    expect([...texts, ...labels, ...literals].filter((t) => /[a-z]/.test(t))).toEqual([]);
  });
});

/**
 * Text that is sentence case by rule (DESIGN.md: cost and aside lines), or not
 * shown: the cost line, a reason, the colony's own lines, a resource's source,
 * and visually hidden words.
 */
const SENTENCE_CASE = ['.card__cost', '.row__reason', '.swarm-btn__cost', '.prestige-needs', '[data-col="source"]', '[data-col="rate"]', '.visually-hidden'].join(', ');

/** The visible text of `root` that is interface copy, one entry per text node. */
function interfaceText(root: Element): string[] {
  const out: string[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const text = n.textContent?.trim() ?? '';
    const el = n.parentElement;
    if (!text || !el || el.closest(SENTENCE_CASE) || el.closest('[hidden]')) continue;
    out.push(text);
  }
  return out;
}

const mixed = (texts: string[]) => texts.filter((t) => /[a-z]/.test(t));

function lateGame(): GameState {
  const s = createInitialState();
  return {
    ...s,
    phase: Phase.TRANSCENDENCE,
    prestige: { ...s.prestige, count: 2, legacyPoints: 7, lifetimeLpEarned: 12, totalFoodProduced: 123_456 },
  };
}

describe('the late-game panels in the shell register: what they show (Story 12.9)', () => {
  beforeEach(() => {
    gameState.value = lateGame();
  });
  afterEach(() => {
    cleanup();
    document.body.replaceChildren();
  });

  it('LOG → LEGACY: the prestige card and the tree read in capitals, and the tree buys with the Button primitive', () => {
    const c = render(
      <LegacySection>
        <PrestigeCard actions={testActions()} confirmSettings={confirmSettings()} />
        <PrestigeTree actions={testActions()} />
      </LegacySection>,
    ).container;
    expect(mixed(interfaceText(c))).toEqual([]);
    const buys = [...c.querySelectorAll('#prestige-tree-panel button')];
    expect(buys.length).toBeGreaterThan(0);
    for (const b of buys) expect(b.classList.contains('swarm-btn')).toBe(true);
    // The way to the tree is a Button too.
    expect(c.querySelector('#prestige-panel .btn-tree')?.classList.contains('swarm-btn')).toBe(true);
  });

  it.each([Phase.SPACE, Phase.TRANSCENDENCE])('the Transcendence panel, opened, reads in capitals (%s)', (phase) => {
    gameState.value = { ...lateGame(), phase };
    const c = render(<Transcendence />).container;
    act(() => c.querySelector<HTMLButtonElement>('[aria-expanded]')!.click());
    expect(mixed(interfaceText(c))).toEqual([]);
  });

  it('an owned upgrade, and a tree with every upgrade owned, read in capitals', () => {
    const s = lateGame();
    gameState.value = { ...s, prestigeTree: { ...s.prestigeTree, purchased: PRESTIGE_UPGRADES.map((u) => u.id) } };
    const c = render(<PrestigeTree actions={testActions()} />).container;
    expect(c.querySelector('.prestige-tree-purchased-badge')).not.toBeNull();
    expect(c.querySelector('.prestige-tree-complete')).not.toBeNull();
    expect(mixed(interfaceText(c))).toEqual([]);
  });

  it('WRKR\'s food stock reads in capitals', () => {
    const c = render(<FoodStock />).container;
    expect(mixed(interfaceText(c))).toEqual([]);
  });

  it('a resource sheet row names its resource in capitals; its source line stays sentence case', () => {
    for (const def of RESOURCES) {
      const c = render(
        <ul>
          <ResourceRowView row={{ id: def.id, amount: 10, rate: 1, ratePerSec: 1, cap: null, capped: false, unlocked: true, spark: '' }} isNew={false} open={false} onToggle={() => {}} />
        </ul>,
      ).container;
      expect(mixed(interfaceText(c)), def.id).toEqual([]);
      cleanup();
    }
  });

  it('a resource sheet row with no history shows no sparkline, not a placeholder', () => {
    // A flat window draws nothing (sparkline), and a row with an empty spark draws no cell.
    expect(sparkline([10, 10, 10])).toBe('');
    const c = render(
      <ul>
        <ResourceRowView row={{ id: 'food', amount: 10, rate: 0, ratePerSec: 0, cap: null, capped: false, unlocked: true, spark: sparkline([10, 10, 10]) }} isNew={false} open={false} onToggle={() => {}} />
      </ul>,
    ).container;
    expect(c.querySelector('[data-col="spark"]')).toBeNull();
    expect(c.textContent).not.toMatch(/__|▁▁/);
  });
});
