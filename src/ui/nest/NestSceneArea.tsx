import { openNestCloseUp } from '../overlays/NestCloseUp';
import type { OverlayController } from '../shell/OverlayController';
import { Button } from '../primitives/Button';
import { milestonePull } from './milestonePull';
import { Phase } from '../../phases/phases';
import { selectFeed, selectIntruderMark, selectNestView, selectNewestFind, selectNextRoom, selectPhase } from '../../state/selectors';
import { openIntruderPeek } from '../sheets/IntruderPeekSheet';
import { sceneBalance } from '../../data/balance/scene';
import { useThrottledSignal } from '../primitives/throttledSignal';
import { NestScene } from '../scenes/NestScene';
import type { SheetController } from '../shell/SheetController';
import { openChamberPeek } from '../sheets/ChamberPeekSheet';
import { LayEggButton } from './LayEggButton';
import { AutomationRow, type AutomationRowActions } from '../shell/AutomationRow';
import { crackStage } from '../scenes/nestLayout';
import { NextRoomStrip } from './NextRoomStrip';
import { StarvingLine } from './StarvingLine';
import { BroodLine } from './BroodLine';
import { RoomJobsLine } from './RoomJobsLine';
import type { RoomJobActions } from '../sheets/RoomJobSheet';
import { digPulse } from './digPulse';

/**
 * NEST's scene area (Story 1.22): the nest scene (Story 8.5), in NEST's
 * order between the phase line and goal meter and the event lines.
 *
 * It feeds the scene `selectNestView` at most 4 times a second
 * (`sceneBalance.viewRefreshMs`, AR14) and opens a chamber's peek sheet when
 * the scene asks. The scene itself only draws; it frames the rooms dug
 * (Story 9.6, which replaced Story 8.7's camera steps).
 *
 * After Phase 1 the primary action follows the next-action rule, but the
 * queen still lays eggs on a tap (FR1), and nothing else lays them before
 * automation, so the area holds a secondary LAY EGG (keeping `#click-egg`)
 * under the scene. Under it, once laying can be automated (Story 4.10), the
 * brood's automation target row: `KEEP [−] N [+] IN THE BROOD [AUTO]`.
 *
 * From Colony on the NEXT ROOM strip sits under the scene (Story 9.3), the room
 * jobs line under the brood line once a room is dug (Story 9.14), and the
 * scene's dig-face crack follows the same `selectNextRoom`. From Colony on a tap
 * on the brood FEEDs it (Story 9.4, `selectFeed`) instead of opening its peek;
 * the workers chamber keeps its peek, and Phase 1 keeps the brood's.
 *
 * Hooks: `[data-nest-scene]` (the area), `[data-scene="nest"]` (the scene).
 */
export function NestSceneArea({
  lay,
  feed,
  automation,
  roomJobs,
  chase,
  sheets,
  overlays,
}: {
  lay: () => { readonly ok: boolean };
  /** FEED (Story 9.4): `actions.feed`. From Colony on the brood button calls it instead of opening its peek. */
  feed?: () => { readonly ok: boolean };
  automation?: AutomationRowActions;
  /** Room jobs (Story 9.14): `actions.setRoomJob`. From Colony on, NEST's room jobs line uses it. */
  roomJobs?: RoomJobActions;
  /** Story 11.5: `actions.chaseIntruder`. With it, a tap on the intruder chases it; its facts stay on the close-up's INTRUDER part. */
  chase?: () => { readonly ok: boolean };
  sheets: SheetController;
  /** The overlay layer: the nest close-up opens there (Story 9.27). Absent (tests), chambers keep their peeks. */
  overlays?: OverlayController;
}) {
  const feedState = feed ? selectFeed.value : null;
  const view = useThrottledSignal(selectNestView, sceneBalance.viewRefreshMs);
  const room = useThrottledSignal(selectNextRoom, sceneBalance.viewRefreshMs).value;
  const phase1 = selectPhase.value === Phase.EGG_LAYING;
  return (
    <div class="nest-scene" data-nest-scene="">
      <NestScene
        view={view.value}
        onChamber={(id) => {
          if (id === 'brood' && feed && feedState) return feed();
          // The close-up takes over the workers chamber's peek (Story 9.27); the brood keeps its peek in Phase 1.
          if (id === 'workers' && overlays && !phase1) return openNestCloseUp(overlays, sheets, { part: 'workers', roomJobs, chase });
          return openChamberPeek(sheets, id);
        }}
        crack={room ? crackStage(room.percent) : 0}
        feed={feedState}
        pulse={phase1 ? 0 : digPulse.value}
        find={selectNewestFind.value}
        pull={milestonePull.value}
        onStage={overlays && !phase1 ? () => void openNestCloseUp(overlays, sheets, { part: 'rooms', roomJobs, chase }) : undefined}
        intruder={phase1 ? null : selectIntruderMark.value}
        intruderChases={!!chase}
        onIntruder={() => {
          if (chase) return void chase();
          return overlays ? openNestCloseUp(overlays, sheets, { part: 'intruder', roomJobs }) : openIntruderPeek(sheets);
        }}
        queen={phase1 ? undefined : <LayEggButton variant="secondary" lay={lay} />}
      />
      {overlays && (
        <div class="nest-scene__view">
          <Button verb="VIEW NEST" variant="secondary" data-action="view-nest" onPress={() => (openNestCloseUp(overlays, sheets, { part: 'workers', roomJobs, chase }) === null ? { ok: false } : { ok: true })} />
          {/* Story 11.5: a tap on the intruder chases it, so its facts have their own control while it is in the nest. */}
          {chase && !phase1 && selectIntruderMark.value && (
            <Button verb="INTRUDER" variant="secondary" data-action="intruder-facts" onPress={() => (openNestCloseUp(overlays, sheets, { part: 'intruder', roomJobs, chase }) === null ? { ok: false } : { ok: true })} />
          )}
        </div>
      )}
      <NextRoomStrip />
      <StarvingLine />
      {phase1 ? automation && <AutomationRow verb="lay" actions={automation} sheets={sheets} /> : <BroodLine automation={automation} sheets={sheets} />}
      {!phase1 && roomJobs && <RoomJobsLine sheets={sheets} actions={roomJobs} />}
    </div>
  );
}
