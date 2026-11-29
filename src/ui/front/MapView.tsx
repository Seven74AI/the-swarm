import { signal } from '@preact/signals';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { selectClaimedCount, selectForayPool, selectForayProgress, selectForayTarget, selectMapView, type MapTileView } from '../../state/selectors';
import { formatDuration } from '../../utils/format';
import { MAP_COPY } from '../../data/content/territory';
import type { SheetController } from '../shell/SheetController';
import { formatFull } from '../../utils/format';
import { TERRAIN_GLYPHS } from '../glyphs/terrain';
import { TilePeekSheet, tileName } from '../sheets/TilePeekSheet';
import type { OnRaid, TileActions } from './tileActions';
import './map.css';

/** The selected tile (by map index) while its peek is open; null otherwise. Session UI state. */
export const selectedTile = signal<number | null>(null);

/** How far the selected tile keeps above the peek sheet (Story 6.4). */
export const PEEK_CLEARANCE_PX = 16;

const stateWords = (t: MapTileView): string => {
  const words: string[] = [MAP_COPY.states[t.state]];
  if (t.posted > 0) words.push(`${t.posted} WORKERS`);
  return words.join(', ');
};

/** The nearest ancestor that scrolls vertically, or null. */
function scroller(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const oy = getComputedStyle(p).overflowY;
    if ((oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight) return p;
  }
  return null;
}

/** The room added under the map while a peek is open, so even the bottom row can scroll clear of it. */
const ROOM_VAR = '--peek-room';

/**
 * Scroll so the tile's bottom sits at least `PEEK_CLEARANCE_PX` above the peek
 * sheet. Where the page can't scroll that far (the map near its end), room is
 * added under the map (`--peek-room`) first; `clearPeekRoom` takes it away.
 */
export function keepAboveSheet(tile: HTMLElement, sheet: Element | null): void {
  if (!sheet) return;
  const gap = sheet.getBoundingClientRect().top - tile.getBoundingClientRect().bottom;
  if (gap >= PEEK_CLEARANCE_PX) return;
  // Scroll positions are whole pixels: round up, so a sub-pixel layout still clears it.
  const by = Math.ceil(PEEK_CLEARANCE_PX - gap) + 1;
  const s = scroller(tile);
  const view = tile.closest<HTMLElement>('[data-map-view]');
  if (s && view) {
    const short = s.scrollTop + s.clientHeight + by - s.scrollHeight;
    if (short > 0) {
      const had = parseFloat(view.style.getPropertyValue(ROOM_VAR)) || 0;
      view.style.setProperty(ROOM_VAR, `${had + Math.ceil(short)}px`);
    }
    s.scrollTop += by;
  } else {
    window.scrollBy(0, by);
  }
}

/** Take away the room `keepAboveSheet` added. */
export function clearPeekRoom(view: HTMLElement | null): void {
  view?.style.removeProperty(ROOM_VAR);
}

function Tile({ t, index, onSelect }: { t: MapTileView; index: number; onSelect: (i: number, el: HTMLElement) => void }) {
  const G = t.state === 'hidden' ? null : TERRAIN_GLYPHS[t.state === 'home' ? 'home' : (t.type ?? 'empty')];
  const selected = selectedTile.value === index;
  const out = selectForayTarget.value === index;
  return (
    <button
      type="button"
      class="map-tile"
      data-tile={String(index)}
      data-x={String(t.x)}
      data-y={String(t.y)}
      data-state={t.state}
      data-terrain={t.type ?? 'hidden'}
      data-foray-out={out ? '' : undefined}
      aria-pressed={selected}
      aria-label={`${tileName(t.type, t.x, t.y)}, ${stateWords(t)}${out ? ', FORAY OUT' : ''}`}
      onClick={(e) => onSelect(index, e.currentTarget)}
    >
      {G ? <G class="map-tile__glyph" /> : <span class="map-tile__unknown" aria-hidden="true">?</span>}
      {t.posted > 0 && (
        <span class="map-tile__posted" aria-hidden="true">
          {t.posted}
        </span>
      )}
      {out && <ForayBar />}
    </button>
  );
}

/** The trip of the foray out, on the tile it left (Story 10.3): the only part of the grid that reads its progress. */
function ForayBar() {
  const pct = selectForayProgress.value ?? 0;
  return <span class="map-tile__foray" data-foray-progress={String(pct)} aria-hidden="true" style={{ width: `${pct}%` }} />;
}

/** MAP's foray line (Story 10.3): the charges of the cap, when the next comes, and the trip out. */
function ForayPoolLine() {
  const pool = selectForayPool.value;
  const next = pool.nextInMs === null ? 'FULL' : `NEXT IN ${formatDuration(pool.nextInMs).toUpperCase()}`;
  const back = pool.out ? formatDuration(pool.out.remainingMs).toUpperCase() : '';
  const out = !pool.out ? '' : pool.out.planet ? ` · ONE IN ORBIT OVER ${pool.out.planet}, BACK IN ${back}` : ` · ONE OUT, BACK IN ${back}`;
  return (
    <p class="map-summary map-summary--forays" data-foray-pool="">
      FORAYS {formatFull(pool.charges)} OF {formatFull(pool.max)} · {next}
      {out}
    </p>
  );
}

/** A tile and the gap after it (`map.css`: 44 px tiles, 2 px gaps). */
export const TILE_PX = 44;
export const GUTTER_PX = 2;
const GRID = 8;
/** At most this share of the screen's height goes to the map. */
const MAX_HEIGHT_SHARE = 0.6;

/** How many columns and rows fit in `width` × `height` px (all 8 when unmeasured). */
export function fits(width: number, height: number): { readonly cols: number; readonly rows: number } {
  const n = (px: number) => (px <= 0 ? GRID : Math.max(1, Math.min(GRID, Math.floor((px + GUTTER_PX) / (TILE_PX + GUTTER_PX)))));
  return { cols: n(width), rows: n(height) };
}

/** The window of the map that fits the view's width (and part of the screen's height), measured as it resizes. */
function useWindowSize(ref: { current: HTMLElement | null }): { readonly cols: number; readonly rows: number } {
  const [size, setSize] = useState({ cols: GRID, rows: GRID });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => {
      const next = fits(el.clientWidth, Math.floor(window.innerHeight * MAX_HEIGHT_SHARE));
      setSize((cur) => (cur.cols === next.cols && cur.rows === next.rows ? cur : next));
    };
    check();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(check);
    ro.observe(el);
    window.addEventListener('resize', check);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', check);
    };
  }, []);
  return size;
}

/**
 * FRONT → MAP (Story 6.4, UX-DR44, ADR 0004): the 8×8 map as a grid of 44 px
 * tile buttons (the 44 px tap target, NFR; the story's 40 px would fall under it), each named by its terrain and state (never by colour alone),
 * drawn with the terrain glyphs. A tap selects a tile (inverse video) and
 * opens its peek; it never commits. Tapping another tile retargets the peek.
 * Where the whole map doesn't fit, the tiles keep their size and the map pans:
 * it draws the window of columns and rows that fits, and a `[◂ ▸ ▴ ▾]` control
 * moves it a tile at a time (no drag needed; nothing is ever drawn off screen). Hooks: `[data-map-view]`, `[data-tile]`, `[data-x]`,
 * `[data-y]`, `[data-state]`, `[data-map-pan]`, `.map-summary`.
 */
export function MapView({ actions, sheets, onRaid }: { actions: TileActions; sheets: SheetController; onRaid?: OnRaid }) {
  const view = selectMapView.value;
  const box = useRef<HTMLDivElement>(null);
  const { cols, rows } = useWindowSize(box);
  const [origin, setOrigin] = useState({ x: 0, y: 0 });
  const ox = Math.min(origin.x, GRID - cols);
  const oy = Math.min(origin.y, GRID - rows);
  const pans = cols < GRID || rows < GRID;
  const select = (index: number, el: HTMLElement) => {
    selectedTile.value = index;
    sheets.open({
      priority: 'peek',
      render: () => <TilePeekSheet index={index} actions={actions} onRaid={onRaid} />,
      onClose: () => {
        if (selectedTile.value !== index) return;
        selectedTile.value = null;
        clearPeekRoom(box.current);
      },
    });
    // Once the peek is drawn, and again once its slide-in ends (its final place).
    requestAnimationFrame(() => {
      const sheet = document.querySelector('[data-tile-peek]')?.closest('.sheet') ?? null;
      keepAboveSheet(el, sheet);
      sheet?.addEventListener('animationend', () => keepAboveSheet(el, sheet), { once: true });
    });
  };
  const pan = (dx: number, dy: number) =>
    setOrigin({ x: Math.max(0, Math.min(GRID - cols, ox + dx)), y: Math.max(0, Math.min(GRID - rows, oy + dy)) });
  const shown = view.tiles.map((t, i) => ({ t, i })).filter(({ t }) => t.x >= ox && t.x < ox + cols && t.y >= oy && t.y < oy + rows);
  const PanButton = ({ label, sign, dx, dy, edge }: { label: string; sign: string; dx: number; dy: number; edge: boolean }) => (
    <button type="button" aria-label={label} aria-disabled={edge} onClick={() => !edge && pan(dx, dy)}>
      {sign}
    </button>
  );
  return (
    <div class="map-view" data-map-view="" ref={box}>
      <p class="map-summary">TERRITORY {formatFull(selectClaimedCount.value)} TILES</p>
      <ForayPoolLine />
      <div class="map-grid" role="group" aria-label="Map" style={{ gridTemplateColumns: `repeat(${cols}, ${TILE_PX}px)` }}>
        {shown.map(({ t, i }) => (
          <Tile key={i} t={t} index={i} onSelect={select} />
        ))}
      </div>
      {pans && (
        <div class="map-pan" data-map-pan="" role="group" aria-label="Pan the map">
          <PanButton label="Pan left" sign="◂" dx={-1} dy={0} edge={ox === 0} />
          <PanButton label="Pan right" sign="▸" dx={1} dy={0} edge={ox >= GRID - cols} />
          <PanButton label="Pan up" sign="▴" dx={0} dy={-1} edge={oy === 0} />
          <PanButton label="Pan down" sign="▾" dx={0} dy={1} edge={oy >= GRID - rows} />
        </div>
      )}
      {view.onlyHomeRing && <p class="map-hint" data-map-hint="">{MAP_COPY.onlyHomeRing}</p>}
    </div>
  );
}
