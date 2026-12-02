import type { Actions } from '../../actions';
import type { EventBus } from '../../engine/EventBus';
import type { GameState } from '../../state/GameState';
import { ExpeditionsSection } from './ExpeditionsSection';
import { RecruitSection } from './RecruitSection';
import { MapView } from './MapView';
import { StarsView } from './StarsView';
import { Panel } from '../shell/Panel';
import type { SheetController } from '../shell/SheetController';
import type { OnRaid } from './tileActions';

/**
 * FRONT → MAP and STARS: both are Preact views (Story 6.4's map, Story 7.3's
 * star map) that read only `select*` selectors and act through `actions`.
 * `bus` and `getState` stay for hosts that still pass them.
 */
export interface FrontSegmentDeps {
  bus: EventBus;
  getState: () => GameState;
  actions: Actions;
  /** MAP's tile peeks (Story 6.4). */
  sheets: SheetController;
  /** After a raid (Story 6.6): the battle summary. */
  onRaid?: OnRaid;
}

/** MAP: the territory map (Story 6.4: a tapped tile opens its peek, where it is claimed, worked or explored), RECRUIT (Story 4.10), then the expeditions out (Story 6.5). */
export function MapSegment({ actions, sheets, onRaid }: FrontSegmentDeps) {
  return (
    <>
      <Panel id="map_panel" class="map-panel">
        <MapView actions={actions} sheets={sheets} onRaid={onRaid} />
      </Panel>
      <div class="panel recruit-panel" data-recruit-panel="">
        <RecruitSection actions={actions} sheets={sheets} />
      </div>
      <Panel id="expedition_panel" domId="expedition-panel" class="panel expedition-panel">
        <ExpeditionsSection />
      </Panel>
    </>
  );
}

/** STARS (Story 7.3): the ship card, the star map (a tapped planet opens its peek), what is out and the cosmic discoveries. */
export function StarsSegment({ actions, sheets }: FrontSegmentDeps) {
  return <StarsView actions={actions} sheets={sheets} />;
}
