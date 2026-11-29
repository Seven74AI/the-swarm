import type { ActionResult } from '../../actions';
import { ModalSheet } from '../shell/Sheet';
import type { SheetController } from '../shell/SheetController';
import { Button } from '../primitives/Button';
import { Abbr } from '../primitives/Deco';
import { selectProjectedLegacyPoints } from '../../state/selectors';
import { VICTORY_COPY } from '../../data/content/victory';
import { formatFull } from '../../utils/format';

/** The actions the choice calls (a subset of `Actions`). */
export interface VictoryChoiceActions {
  prestige(): ActionResult;
}

/**
 * After the ending (Story 6.11): PRESTIGE NOW, a new queen with the legacy
 * points this run earned, or KEEP PLAYING, on into the optional endgame (the
 * colony is in Space already). Hooks: `[data-victory-choice]`,
 * `[data-action="prestige-now"]`, `[data-action="keep-playing"]`.
 */
export function VictoryChoiceSheet({ actions, close }: { actions: VictoryChoiceActions; close: () => void }) {
  const lp = selectProjectedLegacyPoints.value;
  return (
    <ModalSheet headline={VICTORY_COPY.headline} class="victory-choice" data-victory-choice="">
      <p class="victory-choice__lead">{VICTORY_COPY.lead}</p>
      <div class="victory-choice__actions">
        <Button
          variant="primary"
          verb={VICTORY_COPY.prestige}
          onPress={() => {
            const r = actions.prestige();
            if (r.ok) close();
            return r;
          }}
          cost={
            <>
              +{formatFull(lp)} <Abbr shown="LP" full="legacy points" />
            </>
          }
          data-action="prestige-now"
        />
        <Button verb={VICTORY_COPY.keep} onPress={() => close()} cost={VICTORY_COPY.keepCost} data-action="keep-playing" />
      </div>
    </ModalSheet>
  );
}

/** Open the choice at modal priority; returns its sheet id. */
export function openVictoryChoice(sheets: SheetController, actions: VictoryChoiceActions): number {
  return sheets.open({ priority: 'modal', render: (close) => <VictoryChoiceSheet actions={actions} close={close} /> });
}
