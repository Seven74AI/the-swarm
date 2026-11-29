import { selectPrestige, selectStats, selectVictoryAchieved } from '../../state/selectors';
import { formatFull, formatTime } from '../../utils/format';
import './log.css';

/**
 * LOG's lifetime stats (Story 1.26, UX-DR31): what the colony has done across
 * runs. Hooks: `[data-log-section="stats"]`, `[data-lifetime-stat=<id>]`
 * with its number in `[data-value]`. Once the colony has transcended, the
 * victory is a permanent row (`[data-lifetime-stat="victory"]`, Story 5.5): a
 * record, kept by prestige, that changes nothing in play.
 */
export function LifetimeStats() {
  const stats = selectStats.value;
  const prestige = selectPrestige.value;
  const rows: Array<[id: string, label: string, value: string]> = [
    ['eggs', 'EGGS LAID', formatFull(stats.totalEggsLaid)],
    ['taps', 'TAPS', formatFull(stats.totalClicks)],
    ['food', 'FOOD GATHERED', formatFull(prestige.totalFoodProduced)],
    ['battles', 'BATTLES WON', formatFull(stats.totalBattlesWon)],
    ['prestiges', 'PRESTIGES', formatFull(prestige.count)],
    ['time', 'TIME PLAYED', formatTime(stats.playTimeMs).toUpperCase()],
  ];
  // Story 6.9: the victory is winning the surface.
  if (selectVictoryAchieved.value) rows.push(['victory', 'VICTORY', 'THE SURFACE WON']);
  return (
    <section class="log-section" data-log-section="stats" aria-labelledby="log-stats-heading">
      <h2 class="log-heading" id="log-stats-heading">
        LIFETIME
      </h2>
      <dl class="log-stats">
        {rows.map(([id, label, value]) => (
          <div class="log-stat" key={id} data-lifetime-stat={id}>
            <dt>{label}</dt>
            <dd data-value="">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
