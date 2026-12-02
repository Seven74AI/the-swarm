import { SEGMENTS } from '../../data/content/tabs';
import type { TabShell } from './tabShell';

/**
 * FRONT's segment row (Story 1.15): WAR · MAP · STARS, the active one in inverse video.
 * A lone segment (Combat: WAR) is a heading instead (Story 12.8): one choice isn't a choice,
 * and a full-width inverse bar read as a button. It keeps `[data-segment]` and names its panel.
 */
export function SegmentRow({ shell }: { shell: TabShell }) {
  const segments = shell.segments.value;
  const active = shell.segment.value;
  const shown = SEGMENTS.filter((s) => segments.includes(s.id));
  if (shown.length === 1) {
    const s = shown[0];
    return (
      <h2 class="segment-heading panel-title" data-segment-row="">
        <span id={`segment-${s.id}`} data-segment={s.id}>
          {s.label}
        </span>
      </h2>
    );
  }
  return (
    <div role="tablist" class="segment-row" data-segment-row="" aria-label="Frontier">
      {SEGMENTS.filter((s) => segments.includes(s.id)).map((s) => (
        <button
          key={s.id}
          type="button"
          role="tab"
          id={`segment-${s.id}`}
          class="segment-row-tab"
          data-segment={s.id}
          aria-selected={s.id === active ? 'true' : 'false'}
          aria-controls={`segment-panel-${s.id}`}
          onClick={() => shell.selectSegment(s.id)}
        >
          {s.label}
        </button>
      ))}
    </div>
  );
}
