import { selectPhase, selectPrestige } from '../../state/selectors';
import { Phase } from '../../phases/phases';
import { formatFull } from '../../utils/format';
import './transcendence.css';

/**
 * The Transcendence status on NEST (Phase 6; Preact since Story 1.36,
 * replacing the legacy TranscendencePanel): whether the swarm has
 * transcended (it has once it reaches Transcendence: the victory is won at
 * Expansion's goal since Story 6.9), and the legacy stats. Epic 7 builds the
 * real ending. The
 * `transcendence_panel` panel (`#transcendence-panel`) holds it.
 */
export function Transcendence() {
  const victory = selectPhase.value === Phase.TRANSCENDENCE;
  const { count, legacyPoints, totalFoodProduced } = selectPrestige.value;
  const stats: ReadonlyArray<readonly [string, string]> = [
    ['Prestige Count', String(count)],
    ['Legacy Points', formatFull(legacyPoints)],
    ['Lifetime Food', formatFull(totalFoodProduced)],
  ];
  return (
    // Story 12.8: one line under the phase line (the status), its words and legacy stats behind the
    // disclosure, so the nest scene stays on the first screen.
    <details class="transcendence-details" data-transcendence-details="">
      <summary class="transcendence-summary">
        <h2 class="panel-title transcendence-summary__title">Transcendence</h2>
      </summary>
      <div class="transcendence-status">
        <div class="transcendence-status-label">{victory ? 'THE SWARM TRANSCENDS.' : 'THE STARS ARE STILL OUT OF REACH.'}</div>
        <div class="transcendence-status-desc">
          {victory ? 'ALL BOUNDARIES DISSOLVE.' : 'Gather void crystals, antimatter and dark matter.'}
        </div>
      </div>
      <div class="transcendence-stats">
        <div class="transcendence-stats-title">Legacy Stats</div>
        {stats.map(([label, value]) => (
          <div class="stat-row" key={label}>
            <span class="stat-label">{label}</span>
            <span class="stat-value">{value}</span>
          </div>
        ))}
      </div>
    </details>
  );
}
