import type { Actions } from '../../actions';
import type { EventBus } from '../../engine/EventBus';
import type { GameState } from '../../state/GameState';
import { ExpeditionPanel } from '../panels/ExpeditionPanel';
import { SpaceshipPanel } from '../panels/SpaceshipPanel';
import { ExplorationPanel } from '../panels/ExplorationPanel';
import { CosmicPanel } from '../panels/CosmicPanel';
import { StarmapPanel } from '../panels/StarmapPanel';
import { LegacyPanel } from './LegacyPanel';
import { RecruitSection } from './RecruitSection';
import { MapView } from './MapView';
import { Panel } from '../shell/Panel';
import type { SheetController } from '../shell/SheetController';

/**
 * FRONT → MAP and STARS (Story 1.36): the Phase 4–5 panels are still the
 * legacy vanilla-DOM ones, and these segments mount them directly (UIRoot is
 * gone). Epic 6 rebuilds them as Preact views; until then they read state
 * through `getState` inside their selector effects (#186) and act through `actions`.
 */
export interface FrontSegmentDeps {
  bus: EventBus;
  getState: () => GameState;
  actions: Actions;
  /** MAP's tile peeks (Story 6.4). */
  sheets: SheetController;
}

/** MAP: the territory map (Story 6.4: a tapped tile opens its peek, where it is claimed or worked), RECRUIT (Story 4.10), then expeditions. */
export function MapSegment({ bus, getState, actions, sheets }: FrontSegmentDeps) {
  return (
    <>
      <Panel id="map_panel" class="map-panel">
        <MapView actions={actions} sheets={sheets} />
      </Panel>
      <div class="panel recruit-panel" data-recruit-panel="">
        <RecruitSection actions={actions} />
      </div>
      <LegacyPanel id="expedition_panel" create={() => new ExpeditionPanel(bus, getState, actions).getElement()} />
    </>
  );
}

/** STARS: ships, explorations, cosmic discoveries, then the star map (a tapped planet goes to the event log). */
export function StarsSegment({ bus, getState, actions }: FrontSegmentDeps) {
  return (
    <>
      <LegacyPanel id="spaceship_panel" create={() => new SpaceshipPanel(bus, getState, actions).getElement()} />
      <LegacyPanel id="exploration_panel" create={() => new ExplorationPanel(bus, getState, actions).getElement()} />
      <LegacyPanel id="cosmic_panel" create={() => new CosmicPanel(bus, getState).getElement()} />
      <LegacyPanel
        id="starmap_panel"
        create={() => {
          const starmap = new StarmapPanel(bus, getState);
          starmap.onPlanetClick = (planet, discovered) => {
            if (discovered) {
              bus.emit('planet_clicked', {
                name: planet.name,
                type: planet.type,
                yields: planet.yields,
                accessibility: planet.accessibility,
              });
            } else {
              bus.emit('planet_clicked', {
                name: planet.name,
                type: planet.type,
                requirement: planet.requirement,
                discovered: false,
              });
            }
          };
          return starmap.getElement();
        }}
      />
    </>
  );
}
