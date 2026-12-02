import type { ComponentChildren } from 'preact';
import type { ReadonlySignal } from '@preact/signals-core';
import { useEffect, useId } from 'preact/hooks';
import { Phase } from '../../phases/phases';
import { selectBuildAction, selectPhase } from '../../state/selectors';
import { BUILD_GROUPS, groupOfItem, type BuildGroupId } from '../../data/content/buildGroups';
import './BuildGroup.css';

/** What a group reads and writes: the settings store's `buildGroupsOpen`. */
export interface BuildGroupsState {
  readonly open: ReadonlySignal<Readonly<Record<string, boolean>>>;
  set(id: string, open: boolean): void;
}

/** Whether BUILD groups its list (Story 12.8): Space and Transcendence. */
const lateBuild = (): boolean => {
  const p = selectPhase.value;
  return p === Phase.SPACE || p === Phase.TRANSCENDENCE;
};

/**
 * One of BUILD's late groups (Story 12.8, `data/content/buildGroups.ts`): in
 * Space and Transcendence a section with a header button that shows or hides
 * its cards. Open until the player closes it (the choice is kept in the
 * settings store), so nothing BUILD offers is hidden by default; a closed group
 * opens by itself when a new suggestion lands in it. Earlier, just its cards.
 *
 * Hooks: `[data-build-group=<id>][data-open]`, the header `button[aria-expanded]`.
 */
export function BuildGroup({ id, state, children }: { id: BuildGroupId; state: BuildGroupsState; children: ComponentChildren }) {
  const bodyId = useId();
  const late = lateBuild();
  const stored = state.open.value[id];
  const next = selectBuildAction.value;
  const nextKey = next.kind === 'act' ? next.key : null;
  // A new suggestion in a group the player closed opens it (once per suggestion: they may close it again).
  useEffect(() => {
    if (late && nextKey !== null && groupOfItem(nextKey) === id && state.open.peek()[id] === false) state.set(id, true);
  }, [late, nextKey, id]);
  if (!late) return <>{children}</>;
  const label = BUILD_GROUPS.find((g) => g.id === id)?.label ?? id.toUpperCase();
  const open = stored ?? true;
  return (
    <section class="build-group" data-build-group={id} data-open={open ? 'true' : 'false'}>
      <h3 class="build-group__title">
        <button type="button" class="build-group__toggle" aria-expanded={open ? 'true' : 'false'} aria-controls={bodyId} onClick={() => state.set(id, !open)}>
          {label} <span aria-hidden="true">{open ? '▾' : '▸'}</span>
        </button>
      </h3>
      <div id={bodyId} class="build-group__body" hidden={!open}>
        {open && children}
      </div>
    </section>
  );
}
