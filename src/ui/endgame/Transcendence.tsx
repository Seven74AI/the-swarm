import { selectPhase, selectPrestige } from '../../state/selectors';
import { Phase } from '../../phases/phases';
import { formatFull } from '../../utils/format';
import './transcendence.css';
import { useId, useState } from 'preact/hooks';

/**
 * The Transcendence status on NEST (Phase 6; Preact since Story 1.36,
 * replacing the legacy TranscendencePanel): whether the swarm has
 * transcended (it has once it reaches Transcendence: the victory is won at
 * Expansion's goal since Story 6.9), and the legacy stats. Epic 7 builds the
 * real ending. The
 * `transcendence_panel` panel (`#transcendence-panel`) holds it. In the shell's
 * register since Story 12.9: upper-case copy, `line` / `edge` rules.
 */
export function Transcendence() {
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  const victory = selectPhase.value === Phase.TRANSCENDENCE;
  const { count, legacyPoints, totalFoodProduced } = selectPrestige.value;
  const stats: ReadonlyArray<readonly [string, string]> = [
    ['PRESTIGE COUNT', String(count)],
    ['LEGACY POINTS', formatFull(legacyPoints)],
    ['LIFETIME FOOD', formatFull(totalFoodProduced)],
  ];
  return (
    // Story 12.8: one line under the phase line, a heading whose button opens the panel's words and
    // legacy stats below it, so the nest scene stays on the first screen.
    <div class="transcendence-details" data-transcendence-details="" data-open={open ? 'true' : 'false'}>
      <h2 class="panel-title transcendence-summary__title">
        <button type="button" class="transcendence-summary" aria-expanded={open ? 'true' : 'false'} aria-controls={bodyId} onClick={() => setOpen(!open)}>
          TRANSCENDENCE <span aria-hidden="true">{open ? '▾' : '▸'}</span>
        </button>
      </h2>
      <div id={bodyId} hidden={!open}>
        <div class="transcendence-status">
          <div class="transcendence-status-label">{victory ? 'THE SWARM TRANSCENDS.' : 'THE STARS ARE STILL OUT OF REACH.'}</div>
          <div class="transcendence-status-desc">
            {victory ? 'ALL BOUNDARIES DISSOLVE.' : 'GATHER VOID CRYSTALS, ANTIMATTER AND DARK MATTER.'}
          </div>
        </div>
        <div class="transcendence-stats">
          <div class="transcendence-stats-title">LEGACY STATS</div>
          {stats.map(([label, value]) => (
            <div class="stat-row" key={label}>
              <span class="stat-label">{label}</span>
              <span class="stat-value">{value}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
