import { selectAutoDigOn, selectDigHint } from '../../state/selectors';
import { Button } from '../primitives/Button';
import { pulseDig } from './digPulse';
import { pressRhythm, resetRhythm, rhythm } from './rhythm';

export interface DigButtonProps {
  /** Digs: `actions.dig`, with the rhythm step the press lands on (Story 9.20). */
  dig: (opts?: { readonly rhythmStep?: number }) => { readonly ok: boolean };
}

/**
 * `> DIG` (Story 9.2, FR55, UX-DR11): NEST's primary action from Colony on.
 * Each press digs a chunk of the current room through the action; hold
 * repeats at the hold-repeat rate, like every primary action. Space presses it
 * through the primary-action shortcut (Story 1.30). Once auto-dig is bought
 * (Story 9.5) it still reads `> DIG`, with the hint `auto-dig on · tap to boost`
 * (Story 12.8: the verb stays the verb), and a press still adds a chunk. Before that its hint line (Story 9.7) says
 * what a press digs: `chunk +12 · 1 stone / 17 digs`, plus the FEED tip while
 * a room is free (`selectDigHint`).
 *
 * Presses on a steady beat build the rhythm (Story 9.20, `./rhythm`): each
 * press passes its step to the action, and while it is above zero the hint
 * reads `RHYTHM ×n` in accent (`[data-rhythm]`). A refused press drops it.
 *
 * Hook: `button[data-action="dig"]` (`[data-auto-dig]` while auto-dig is on).
 */
export function DigButton({ dig }: DigButtonProps) {
  const auto = selectAutoDigOn.value;
  const hint = selectDigHint.value;
  const step = rhythm.value;
  const text = auto ? 'auto-dig on · tap to boost' : hint;
  return (
    <Button
      variant="primary"
      verb="DIG"
      cost={
        step > 0 ? (
          <>
            {text} ·{' '}
            <span class="dig-rhythm" data-rhythm={step}>
              RHYTHM ×{step}
            </span>
          </>
        ) : (
          text
        )
      }
      repeat
      onPress={() => {
        const r = dig({ rhythmStep: pressRhythm() });
        if (r.ok) pulseDig();
        else resetRhythm();
        return r;
      }}
      data-action="dig"
      data-auto-dig={auto ? 'on' : undefined}
    />
  );
}
