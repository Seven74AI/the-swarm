import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup, act } from '@testing-library/preact';
import '@preact/signals';
import { signal } from '@preact/signals-core';
import { gameState } from '../../../../src/state/gameSignal';
import { Phase } from '../../../../src/phases/phases';
import { BUILDING_UNLOCK_PHASE } from '../../../../src/data/content/buildings';
import { BUILD_GROUPS, BUILDING_GROUP, groupOfItem, type BuildGroupId } from '../../../../src/data/content/buildGroups';
import { BuildGroup, type BuildGroupsState } from '../../../../src/ui/build/BuildGroup';
import { makeState } from '../../helpers/makeState';
import { selectBuildAction } from '../../../../src/state/selectors';

/**
 * Story 12.8: in Space and Transcendence, BUILD lists its items grouped by what
 * they are for (names in data/content), each group collapsible. The open state
 * is the settings store's; the group holding the next suggested item opens by itself.
 */

const initial = gameState.value;

function state(open: Record<string, boolean> = {}): BuildGroupsState & { written: Record<string, boolean>[] } {
  const s = signal(open);
  const written: Record<string, boolean>[] = [];
  return {
    open: s,
    set(id, value) {
      s.value = { ...s.value, [id]: value };
      written.push(s.value);
    },
    written,
  };
}

describe('build groups (data)', () => {
  it('puts every building in a named group', () => {
    const ids = new Set(BUILD_GROUPS.map((g) => g.id));
    for (const b of Object.keys(BUILDING_UNLOCK_PHASE)) expect(ids.has(BUILDING_GROUP[b as keyof typeof BUILDING_GROUP]), b).toBe(true);
    for (const g of BUILD_GROUPS) expect(g.label.length, g.id).toBeGreaterThan(0);
  });

  it('knows the group of a suggested item from its key', () => {
    expect(groupOfItem('building:barracks')).toBe(BUILDING_GROUP.barracks);
    expect(groupOfItem('research:anything')).toBe('research');
    expect(groupOfItem('autodig')).toBe(BUILDING_GROUP.warehouse);
    // Click Power sits at the top of BUILD, outside the groups.
    expect(groupOfItem('upgrade:click_power')).toBeNull();
    // Not fooled by keys an object inherits.
    expect(groupOfItem('building:toString')).toBeNull();
    expect(groupOfItem('constructor')).toBeNull();
  });
});

describe('BuildGroup (Story 12.8)', () => {
  afterEach(() => {
    cleanup();
    gameState.value = initial;
  });

  const mount = (st: BuildGroupsState, id: BuildGroupId = 'war') =>
    render(
      <BuildGroup id={id} state={st}>
        <p data-probe="">CARDS</p>
      </BuildGroup>,
    ).container;

  it('before Space it is just its cards: no header, nothing to collapse', () => {
    gameState.value = makeState({ phase: Phase.EXPANSION });
    const c = mount(state());
    expect(c.querySelector('[data-build-group]')).toBeNull();
    expect(c.querySelector('[data-probe]')).not.toBeNull();
  });

  it('in Space it is a named, collapsible section, open until the player closes it; the choice goes to the settings', () => {
    gameState.value = makeState({ phase: Phase.SPACE });
    const st = state();
    const c = mount(st);
    const group = c.querySelector('[data-build-group="war"]')!;
    const header = group.querySelector<HTMLButtonElement>('button[aria-expanded]')!;
    expect(header.textContent).toContain(BUILD_GROUPS.find((g) => g.id === 'war')!.label);
    const shown = () => header.getAttribute('aria-expanded') === 'true' && c.querySelector('[data-probe]') !== null;
    // Untouched: open, so nothing BUILD offers is hidden.
    expect(shown()).toBe(true);
    act(() => header.click());
    expect(shown()).toBe(false);
    expect(st.written.at(-1)).toEqual({ war: false });
    act(() => header.click());
    expect(shown()).toBe(true);
  });

  it('a group the player closed stays closed', () => {
    gameState.value = makeState({ phase: Phase.SPACE });
    expect(mount(state({ war: false })).querySelector('[data-probe]')).toBeNull();
  });

  it('a closed group opens by itself when a new suggestion lands in it', () => {
    // A Space colony rich enough that BUILD suggests a building (Click Power, ungrouped at the top, priced out of reach): its group, closed by the player.
    gameState.value = makeState({ phase: Phase.SPACE, resources: { food: 1e9, wood: 1e9, stone: 1e9, workers: 500, nestCapacity: 1000 }, upgrades: { click_power: 200 } });
    const next = selectBuildAction.value;
    expect(next.kind).toBe('act');
    const home = groupOfItem((next as { key: string }).key)!;
    expect(home).not.toBeNull();
    const st = state({ [home]: false });
    const c = mount(st, home);
    expect(c.querySelector('[data-probe]')).not.toBeNull();
    expect(st.written.at(-1)).toEqual({ [home]: true });
  });
});
