import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { feelBalance } from '../../data/balance/feel';
import { milestoneBalance } from '../../data/balance/milestones';
import type { NestView } from '../../state/nestView';
import type { FindKind } from '../../data/content/finds';
import { INTRUDER_COPY, type IntruderKind, type IntruderTarget } from '../../data/content/intruders';
import { formatFull } from '../../utils/format';
import { Abbr, Sep } from '../primitives/Deco';
import { ANT_BODY, ANT_SCALE, EGG_SHAPE, LARVA_PATH, MIN_STAGE_PX, crackPath, nestLayout, type Ant, type ChamberGeometry, type ChamberId, type Token, type Tunnel } from './nestLayout';
import { antPose } from './antMotion';
import { sceneClock, useSceneClock, type SceneClock } from './sceneClock';
import { placeLabels, type Placement } from './labelPlacer';
import { raiseRefused } from '../primitives/refused';
import { gridClass, useGridCols } from '../primitives/charGrid';
import './scenes.css';

/**
 * The nest scene (Story 8.5; FR44, AR14, UX-DR34, N1): the colony as a
 * cross-section of countable creatures.
 *
 * A dumb view: it gets the colony as `view` (from `selectNestView`, read at
 * most 4 times a second by its container), lays it out with the pure
 * `nestLayout` and draws it. It never reads the game state and never writes
 * anything (tests/arch/sceneBoundary.test.ts); a chamber press only asks its
 * container to open that chamber (`onChamber`).
 *
 * The drawing is decoration (`aria-hidden`), colored only through the
 * phase's `--color-*` tokens in scenes.css: no paint attribute in this file
 * (one nest scene is on screen, so the grain pattern's id is fixed). The numbers are HTML: the root is
 * a group labelled with its counts, and each chamber's label is a button
 * with that chamber's exact counts, from the view, never from the drawn ants.
 *
 * Story 8.6 (AR14): a crowded chamber draws its extras as one dot-cloud
 * path (`[data-scene-part="cloud"]`, faded by a radial gradient on the phase
 * accent), under at most `sceneBalance.animatedAntsMax` individual ants. The
 * ants move on the shared scene clock: each frame sets their `transform`
 * directly, so a frame re-renders nothing; a re-render (at most 4 times a
 * second, when the view changes) draws them at the clock's current time.
 * They sit in a second SVG over the first, on its own compositor layer, so a
 * frame repaints the ants alone and not the soil, the tunnels and the cloud.
 *
 * Game feel (Story 8.9, UX-DR37): a creature that arrives after the first
 * draw is wrapped in `[data-arrive=<kind>]`, fixed at its mount: an egg
 * appears beside the queen, a larva after it, a worker walks into its chamber
 * (a one-off CSS animation over `feelBalance.arriveMs` on the wrapper, so no
 * frame re-renders and the ants' own per-frame transform is untouched; none
 * under reduced motion). Only drawn creatures arrive: the cloud and the
 * 50-ant budget are unchanged.
 *
 * Story 9.6 (FR59, UX-DR34): the scene draws only the rooms dug so far
 * (`view.roomsDug`), and its viewBox is the layout's frame, which holds the
 * whole dug nest: the stage takes the frame's aspect, so nothing is ever
 * cropped, and a drawn worker is never under `antMinPx` (`MIN_STAGE_PX`).
 * This replaced Story 8.7's camera steps. A room that opens after the first
 * draw arrives (`[data-arrive="room"]`): dirt falls and its wall appears over
 * `feelBalance.roomOpenMs`, none under reduced motion. A larva that arrives breaks
 * out of an egg shell (`hatch-shell`, faded out by scenes.css). A starving
 * colony (`view.starving`, `[data-starving]`) draws fewer ants; the labels
 * keep the exact counts.
 *
 * Hooks: `[data-scene="nest"]` (`[data-starving]`), `svg [data-scene-part]`, `button[data-chamber]`,
 * `[data-arrive]`, `[data-rooms]`, `svg [data-scene-part="room"][data-room]`.
 */

export interface NestSceneProps {
  readonly view: NestView;
  readonly onChamber: (id: ChamberId) => void;
  /** The clock the ants move on (the shared scene clock unless a test hands in its own). */
  readonly clock?: SceneClock;
  /** The dig-face crack's stage (Story 9.3, `crackStage`): 0 or absent draws none. It never animates. */
  readonly crack?: number;
  /**
   * FEED (Story 9.4): from Colony on the brood button feeds instead of peeking.
   * It is named "Feed the brood"; while `blocked` it is disabled, named and
   * labelled `BROOD`, with its reason (`FEED · NEST FULL`) (#491). Absent: the
   * brood button peeks (Phase 1).
   */
  readonly feed?: { readonly blocked: string | null } | null;
  /**
   * Story 9.7 (FR1): from Colony on, the queen is LAY EGG. The container hands
   * its control in, and the scene anchors it on the queen (`[data-queen-tap]`).
   */
  readonly queen?: ComponentChildren;
  /**
   * The newest find (Story 9.22): its kind and room. A small mark sits in that
   * room (`[data-scene-part="find"][data-find=<kind>]`) until the next room
   * opens; the container passes it only while that room is the newest.
   */
  readonly find?: { readonly kind: FindKind; readonly room: number } | null;
  /**
   * The intruder in the nest (Story 9.23): drawn where it raids (the stores,
   * the brood or the dig face) as a labelled button (`[data-intruder=<kind>]`);
   * a tap calls `onIntruder` (the container opens its peek). Absent: none.
   */
  readonly intruder?: { readonly kind: IntruderKind; readonly target: IntruderTarget } | null;
  readonly onIntruder?: () => void;
  /** Story 11.5: a tap on the intruder chases it; its label says so. */
  readonly intruderChases?: boolean;
  /**
   * Milestone pull-backs (Story 9.26, `ui/nest/milestonePull.ts`): each new
   * value pulls the stage back, holds and returns (`[data-pull-back]` while it
   * plays); under reduced motion the stage doesn't move, it only holds.
   */
  readonly pull?: number;
  /**
   * Whether this scene draws the shared SVG defs (`#nest-grain`, `#nest-cloud-fade`; default true).
   * A second scene on the page (the nest close-up, Story 9.27) leaves them out, so no id is repeated.
   */
  readonly defs?: boolean;
  /** A tap on the stage itself (not on a chamber, the queen or an intruder): the close-up opens (Story 9.27). */
  readonly onStage?: () => void;
  /**
   * DIG presses that landed (Story 9.8, `ui/nest/digPulse.ts`): each new value
   * puffs dirt at the dig face (`[data-dig-puff]`) and shakes the stage once
   * (`[data-dig-shake]`), within a frame; none under reduced motion (CSS).
   */
  readonly pulse?: number;
}

/** Half the size of a find's mark (Story 9.22), in scene units. */
const FIND_MARK = 3;

type ArriveKind = 'egg' | 'larva' | 'worker' | 'room';

/**
 * Marks a creature as arriving if it first draws after the scene's first draw; the mark is fixed at mount.
 * `extra` is drawn beside an arriving creature only (Story 8.7: the shell a hatching larva leaves).
 */
function Arrival({ kind, live, children, extra }: { kind: ArriveKind; live: boolean; children: ComponentChildren; extra?: ComponentChildren }) {
  const [arriving] = useState(live);
  return arriving ? (
    <>
      {extra}
      <g data-arrive={kind} class={`nest-svg__arrive nest-svg__arrive--${kind}`}>
        {children}
      </g>
    </>
  ) : (
    <>{children}</>
  );
}

const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** "Nest: 37 workers, 5 eggs, 4 larvae" (UX-DR34). */
export function nestAriaLabel(v: NestView): string {
  return `Nest: ${count(v.workers, 'worker', 'workers')}, ${count(v.eggs, 'egg', 'eggs')}, ${count(v.larvae, 'larva', 'larvae')}`;
}

/**
 * A chamber button's name: its visible label in words ("Brood: 3 eggs, 2
 * larvae"), so the name holds what is shown (WCAG 2.5.3) without reading `·`.
 */
export function chamberAriaLabel(id: ChamberId, v: NestView, feeds = false): string {
  if (id !== 'brood') return `Workers: ${v.workers}`;
  return `${feeds ? 'Feed the brood' : 'Brood'}: ${count(v.eggs, 'egg', 'eggs')}, ${count(v.larvae, 'larva', 'larvae')}`;
}

/** "3 EGGS", "1 LARVA": the exact count, then the word. */
const shown = (n: number, one: string, many: string): string => `${formatFull(n)} ${n === 1 ? one : many}`;

/** The short form's dot between eggs and larvae, with thin spaces. */
const THIN_DOT = '\u2009·\u2009';

/** Which face a chamber label shows: its long form, or its short one (Story 12.6). */
type LabelForm = 'long' | 'short';

/**
 * A chamber label's text. Long: `BROOD · 3 EGGS · 2 LARVAE`, `WORKERS · 100`.
 * Short: `BROOD 3·2`, `WRKR 100`. From Colony on (`feed` given) the brood only
 * has its short form, `FEED 3·2` while FEED can act and `BROOD 3·2` otherwise:
 * its full counts are in NEST's brood line (Story 12.6).
 */
function ChamberText({ id, view, feed, prompt, form }: { id: ChamberId; view: NestView; feed: boolean; prompt: boolean; form: LabelForm }) {
  if (id === 'brood') {
    // Thin spaces round the dot, so `3·2` reads as two numbers.
    if (feed || form === 'short') return <>{`${prompt ? 'FEED' : 'BROOD'} ${formatFull(view.eggs)}${THIN_DOT}${formatFull(view.larvae)}`}</>;
    return (
      <>
        BROOD
        <Sep />
        {shown(view.eggs, 'EGG', 'EGGS')}
        <Sep />
        {shown(view.larvae, 'LARVA', 'LARVAE')}
      </>
    );
  }
  // `WRKR` drawn, "Workers" read: the strip's abbreviation.
  if (form === 'short') return <><Abbr shown="WRKR" full="Workers" />{` ${formatFull(view.workers)}`}</>;
  return (
    <>
      WORKERS
      <Sep />
      {formatFull(view.workers)}
    </>
  );
}

/** Where a chamber button goes: at its placed hit area (stage px), at its fixed anchor (not measured yet), or in the line under the scene. */
type ChamberSpot = { readonly kind: 'placed'; readonly hit: { x: number; y: number; w: number; h: number } } | { readonly kind: 'anchor'; readonly at: { x: number; y: number } } | { readonly kind: 'line' };

function ChamberButton({
  chamber,
  spot,
  form,
  view,
  onChamber,
  feed,
}: {
  chamber: ChamberGeometry;
  spot: ChamberSpot;
  form: LabelForm;
  view: NestView;
  onChamber: (id: ChamberId) => void;
  feed?: { readonly blocked: string | null } | null;
}) {
  const feeds = chamber.id === 'brood' && !!feed;
  const blocked = feeds ? feed!.blocked : null;
  // The feed prompt only while FEED can act; blocked, it is BROOD and its disabled face (#491, Story 12.6).
  const prompt = feeds && !blocked;
  let style: Record<string, string> | undefined;
  if (spot.kind === 'placed') {
    style = { left: `${spot.hit.x}px`, top: `${spot.hit.y}px`, width: `${spot.hit.w}px`, height: `${spot.hit.h}px` };
  } else if (spot.kind === 'anchor') {
    // Anchored at its chamber, and shifted by the same share of its own size, so it never leaves the scene.
    const x = `${(spot.at.x * 100).toFixed(1)}%`;
    const y = `${(spot.at.y * 100).toFixed(1)}%`;
    style = { left: x, top: y, transform: `translate(-${x}, -${y})` };
  }
  return (
    <button
      type="button"
      class={spot.kind === 'line' ? 'nest-chamber nest-chamber--line' : spot.kind === 'placed' ? 'nest-chamber nest-chamber--placed' : 'nest-chamber'}
      data-chamber={chamber.id}
      data-feeds={feeds ? '' : undefined}
      data-label-form={form}
      aria-disabled={blocked ? 'true' : undefined}
      style={style}
      onClick={(e) => {
        // Blocked: no action, but its reason is said (Story 12.3, UX-DR55); the brood line shows it.
        if (blocked) raiseRefused(e.currentTarget, `feed: ${blocked.toLowerCase()}`);
        else onChamber(chamber.id);
      }}
    >
      {/* Named by its words (Story 12.6): the face (`FEED 3 · 2`, `WRKR 100`) is drawn, the full name is read. The face's words lead the name (FEED, BROOD), but its numbers are abbreviated, so a speech user says the name's words. */}
      <span class="nest-chamber__plate" aria-hidden="true">
        <ChamberText id={chamber.id} view={view} feed={feeds} prompt={prompt} form={form} />
      </span>
      <span class="visually-hidden">{blocked ? `${chamberAriaLabel(chamber.id, view)}. Feed: ${blocked.toLowerCase()}` : chamberAriaLabel(chamber.id, view, prompt)}</span>
    </button>
  );
}

const at = (t: Token) => `translate(${t.x} ${t.y}) rotate(${t.angle})`;
const antAt = (t: Token) => `${at(t)} scale(${ANT_SCALE})`;

/** The individual workers, moved every frame by the scene clock without a render. */
function Ants({ ants, tunnels, clock, live, part = 'worker' }: { ants: readonly Ant[]; tunnels: readonly Tunnel[]; clock: SceneClock; live: boolean; part?: 'worker' | 'spill' }) {
  const nodes = useRef<(SVGGElement | null)[]>([]);
  useSceneClock((t) => {
    for (let i = 0; i < ants.length; i++) nodes.current[i]?.setAttribute('transform', antAt(antPose(ants[i], tunnels, t)));
  }, clock);
  const now = clock.now();
  return (
    <>
      {ants.map((a, i) => (
        <Arrival key={i} kind="worker" live={live}>
        <g
          ref={(el) => {
            nodes.current[i] = el;
          }}
          data-scene-part={part}
          class="nest-svg__creature"
          transform={antAt(antPose(a, tunnels, now))}
        >
          {ANT_BODY.map((e, j) => (
            <ellipse key={j} cx={e.cx} rx={e.rx} ry={e.ry} />
          ))}
          <path class="nest-svg__legs" d="M-1 -1 l-1.5 -2.5 M0 -1 l0.5 -3 M1 -1 l2 -2.2 M-1 1 l-1.5 2.5 M0 1 l0.5 3 M1 1 l2 2.2" />
        </g>
        </Arrival>
      ))}
    </>
  );
}

/** A DIG press's shake (Story 9.8): a pixel each way, back to rest. */
const SHAKE: Keyframe[] = [{ transform: 'none' }, { transform: 'translate(1px, 0)' }, { transform: 'translate(-1px, 0.5px)' }, { transform: 'none' }];

/** A DIG press's dirt puff (Story 9.8): crumbs around the dig face, thrown up and out once by CSS. */
const PUFF: readonly { x: number; y: number; r: number }[] = [
  { x: -5, y: -2, r: 1.4 },
  { x: -1, y: -5, r: 1.1 },
  { x: 4, y: -3, r: 1.3 },
  { x: 6, y: 1, r: 0.9 },
  { x: -6, y: 2, r: 0.9 },
];

/** The queen's own control (Story 9.7), anchored on her and kept inside the stage like a chamber label. */
function QueenTap({ at, children }: { at: { x: number; y: number }; children: ComponentChildren }) {
  const x = `${(at.x * 100).toFixed(1)}%`;
  const y = `${(at.y * 100).toFixed(1)}%`;
  return (
    <div class="nest-queen-tap" data-queen-tap="" style={{ left: x, top: y, transform: `translate(-${x}, -${y})` }}>
      {children}
    </div>
  );
}

/** Where an intruder raids (Story 9.23), as fractions of the scene: the stores (workers chamber), the brood, or the dig face. */
function intruderSpot(layout: ReturnType<typeof nestLayout>, target: IntruderTarget): { x: number; y: number } {
  if (target === 'dig') return { x: layout.digFace.x / layout.width, y: layout.digFace.y / layout.height };
  const c = layout.chambers.find((ch) => ch.id === (target === 'larvae' ? 'brood' : 'workers')) ?? layout.chambers[0];
  return { x: (c.cx + c.rx * 0.5) / layout.width, y: c.cy / layout.height };
}

/** The intruder (Story 9.23): a small code-drawn mark, its own button, kept inside the stage like a chamber label. */
function IntruderTap({ intruder, at, onTap, chases = false }: { intruder: { kind: IntruderKind }; at: { x: number; y: number }; onTap?: () => void; chases?: boolean }) {
  const what = `${INTRUDER_COPY[intruder.kind].name.toLowerCase()} ${INTRUDER_COPY[intruder.kind].where.toLowerCase()}`;
  const x = `${(at.x * 100).toFixed(1)}%`;
  const y = `${(at.y * 100).toFixed(1)}%`;
  return (
    <button
      type="button"
      class="nest-intruder"
      data-intruder={intruder.kind}
      data-intruder-chase={chases ? '' : undefined}
      aria-label={chases ? `chase it out: ${what}` : what}
      style={{ left: x, top: y, transform: `translate(-${x}, -${y})` }}
      onClick={() => onTap?.()}
    >
      <svg class="nest-intruder__mark" viewBox="0 0 12 12" aria-hidden="true" focusable="false">
        <path d="M2 6 L6 2 L10 6 L6 10 Z M6 2 L6 10 M2 6 L10 6" />
      </svg>
    </button>
  );
}

/** The dirt a room's opening shakes loose (Story 9.6): a few crumbs that fall once, drawn only beside an arriving room. */
function Dirt({ x, y }: { x: number; y: number }) {
  return (
    <g data-scene-part="dirt" class="nest-svg__dirt">
      {[-8, -3, 2, 7].map((dx, i) => (
        <circle key={i} cx={x + dx} cy={y - 6 + (i % 2) * 2} r={1.1} />
      ))}
    </g>
  );
}

const LINE = { id: '', form: 'line' } as const satisfies Placement;

/**
 * Story 12.6 (UX-DR57, ADR 0055): measures the stage, the other controls and
 * both faces of each label after a draw, and places the labels with the pure
 * `placeLabels`. Again when the stage resizes. Null until the stage has a size
 * (and in tests without layout): the labels then keep their fixed anchors.
 */
function useLabelPlacement(layout: ReturnType<typeof nestLayout>, narrow: boolean, deps: readonly unknown[]) {
  const stage = useRef<HTMLDivElement | null>(null);
  const [placed, setPlaced] = useState<Record<string, Placement> | null>(null);
  const last = useRef('');
  // The latest measure, so one observer (made once) always runs it with the current layout.
  const measureRef = useRef<() => void>(() => {});
  measureRef.current = () => {
    const el = stage.current;
    if (!el || narrow) return;
    const box = el.getBoundingClientRect();
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    if (w < 1 || h < 1 || box.width < 1) return;
    // A milestone pull scales the stage: measure in its own px.
    const k = box.width / w;
    const rel = (r: DOMRect) => ({ x: (r.left - box.left) / k, y: (r.top - box.top) / k, w: r.width / k, h: r.height / k });
    const size = (sel: string) => {
      const m = el.querySelector(sel);
      const r = m ? m.getBoundingClientRect() : null;
      return r ? { w: Math.ceil(r.width / k) + 1, h: Math.ceil(r.height / k) } : { w: 0, h: 0 };
    };
    const controls = [...el.querySelectorAll('[data-queen-tap] button, [data-intruder]')].map((c) => rel(c.getBoundingClientRect()));
    const sx = w / layout.width;
    const sy = h / layout.height;
    const out = placeLabels({
      labels: layout.chambers.map((c) => ({
        id: c.id,
        chamber: { cx: c.cx * sx, cy: c.cy * sy, rx: c.rx * sx, ry: c.ry * sy },
        long: size(`[data-measure="${c.id}-long"]`),
        short: size(`[data-measure="${c.id}-short"]`),
      })),
      controls,
      stage: { x: 0, y: 0, w, h },
    });
    const key = JSON.stringify(out);
    if (key === last.current) return;
    last.current = key;
    setPlaced(Object.fromEntries(out.map((p) => [p.id, p])));
  };
  // Re-place when what is drawn changes (counts, forms, the controls), not on every new view object.
  useLayoutEffect(() => measureRef.current(), [narrow, ...deps]);
  // And when the stage or a plate changes size: a resize, a font swap, a text-size change.
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const run = () => measureRef.current();
    void document.fonts?.ready.then(run);
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(run);
    ro.observe(el);
    // Each plate (its container has no size of its own): the same elements across draws (keyed).
    for (const plate of el.querySelectorAll('[data-measure]')) ro.observe(plate);
    return () => ro.disconnect();
  }, [narrow]);
  return { placed: narrow ? null : placed, stage };
}

/** The queen: abdomen, thorax, head, six legs and antennae. */
function Queen({ t }: { t: Token }) {
  return (
    <g data-scene-part="queen" class="nest-svg__creature" transform={at(t)}>
      <ellipse cx={-17} rx={13} ry={7.5} />
      <ellipse cx={-2} rx={5} ry={3.6} />
      <circle cx={8} r={4.2} />
      <path class="nest-svg__legs" d="M11 -2 q6 -7 11 -6 M11 2 q6 7 11 6" />
      <path class="nest-svg__legs" d="M-4 -3 l-5 -8 l-6 -3 M-1 -3 l1 -9 l4 -4 M2 -3 l6 -7 l6 0 M-4 3 l-5 8 l-6 3 M-1 3 l1 9 l4 4 M2 3 l6 7 l6 0" />
    </g>
  );
}

export function NestScene({ view, onChamber, clock = sceneClock(), crack = 0, feed = null, queen, pulse = 0, find = null, intruder = null, onIntruder, intruderChases = false, pull = 0, defs = true, onStage }: NestSceneProps) {
  const layout = useMemo(() => nestLayout(view), [view]);
  // Story 12.6 (UX-DR57): below 28 columns the chamber buttons live in the line under the scene.
  const narrow = gridClass(useGridCols()) === 'narrow';
  const { placed, stage: placeRef } = useLabelPlacement(layout, narrow, [
    layout.width,
    layout.height,
    view.eggs,
    view.larvae,
    view.workers,
    feed?.blocked ?? null,
    feed === null,
    intruder?.kind ?? null,
    intruder?.target ?? null,
    queen ? 1 : 0,
  ]);
  // False during the first draw: what is there when the scene opens doesn't arrive.
  const drawn = useRef(false);
  useEffect(() => {
    drawn.current = true;
  }, []);
  const live = drawn.current;
  // A DIG press shakes the frame once (Story 9.8), restarted by each press; never under reduced motion.
  const frameRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = frameRef.current;
    if (pulse <= 0 || !el || typeof el.animate !== 'function') return;
    if (document.documentElement.dataset.reducedMotion === 'true') return;
    el.animate(SHAKE, { duration: feelBalance.digShakeMs, easing: 'ease-out' });
  }, [pulse]);
  // A milestone (Story 9.26): pull back, hold, return; the stage marks it while it plays.
  const stageRef = useRef<HTMLDivElement>(null);
  const [pulling, setPulling] = useState(false);
  useEffect(() => {
    const el = stageRef.current;
    if (pull <= 0 || !el) return;
    const total = milestoneBalance.pullMs + milestoneBalance.holdMs + milestoneBalance.returnMs;
    setPulling(true);
    const done = setTimeout(() => setPulling(false), total);
    let anim: Animation | null = null;
    if (document.documentElement.dataset.reducedMotion !== 'true' && typeof el.animate === 'function') {
      const s = `scale(${milestoneBalance.scale})`;
      // Easing per segment, so the hold keeps its length.
      anim = el.animate(
        [
          { transform: 'scale(1)', easing: 'ease-in-out' },
          { transform: s, offset: milestoneBalance.pullMs / total, easing: 'linear' },
          { transform: s, offset: (milestoneBalance.pullMs + milestoneBalance.holdMs) / total, easing: 'ease-in-out' },
          { transform: 'scale(1)' },
        ],
        { duration: total },
      );
    }
    return () => {
      clearTimeout(done);
      anim?.cancel();
    };
  }, [pull]);
  const soilH = layout.height - layout.surfaceY;
  return (
    <div class="nest-scene-view" data-scene="nest" data-starving={view.starving ? '' : undefined} role="group" aria-label={nestAriaLabel(view)}>
      <div
        class="nest-stage"
        data-crt-surface=""
        data-rooms={String(layout.rooms.length)}
        data-dig-shake={pulse > 0 ? String(pulse) : undefined}
        data-pull-back={pulling ? String(pull) : undefined}
        ref={(el) => {
          stageRef.current = el;
          placeRef.current = el;
        }}
        onClick={onStage ? (e) => {
          // Only a tap on the drawing itself: the chamber, queen and intruder buttons do their own thing.
          if (!(e.target instanceof Element) || !e.target.closest('button')) onStage();
        } : undefined}
        style={{
          '--arrive-ms': `${feelBalance.arriveMs}ms`,
          '--room-open-ms': `${feelBalance.roomOpenMs}ms`,
          '--frame-w': String(layout.width),
          '--frame-h': String(layout.height),
          minWidth: `${MIN_STAGE_PX}px`,
        }}
      >
        <div class="nest-camera" ref={frameRef}>
        <svg class="nest-svg" data-line-work="" viewBox={`0 0 ${layout.width} ${layout.height}`} aria-hidden="true" focusable="false">
          {defs && (
          <defs>
            <pattern id="nest-grain" width={14} height={12} patternUnits="userSpaceOnUse">
              <circle class="nest-svg__grain-dot" cx={2} cy={3} r={0.8} />
              <circle class="nest-svg__grain-dot" cx={9} cy={8} r={0.6} />
              <circle class="nest-svg__grain-dot" cx={5} cy={10} r={0.7} />
            </pattern>
            <radialGradient id="nest-cloud-fade">
              <stop class="nest-svg__cloud-core" offset="0" />
              <stop class="nest-svg__cloud-edge" offset="1" />
            </radialGradient>
          </defs>
          )}
          <rect data-scene-part="soil" class="nest-svg__soil" x={0} y={layout.surfaceY} width={layout.width} height={soilH} />
          <rect data-scene-part="grain" class="nest-svg__grain" x={0} y={layout.surfaceY} width={layout.width} height={soilH} />
          <g data-scene-part="strata" class="nest-svg__strata">
            {layout.strata.map((d, i) => (
              <path key={i} d={d} />
            ))}
          </g>
          {layout.pebbles.map((p, i) => (
            <ellipse key={i} data-scene-part="pebble" class="nest-svg__pebble" cx={p.cx} cy={p.cy} rx={p.rx} ry={p.ry} />
          ))}
          <path data-scene-part="grass" class="nest-svg__grass" d={layout.grass} />
          <g data-scene-part="tunnel">
            {layout.tunnels.map((t) => (
              <path key={`${t.id}-wall`} class="nest-svg__tunnel-wall" stroke-linecap="round" d={t.d} />
            ))}
            {layout.tunnels.map((t) => (
              <path key={`${t.id}-carved`} class="nest-svg__tunnel" stroke-linecap="round" d={t.d} />
            ))}
          </g>
          {layout.chambers.map((c) => (
            <path key={c.id} data-scene-part="chamber" data-chamber-wall={c.id} class="nest-svg__chamber" d={c.wall} />
          ))}
          {layout.rooms.map((r) => (
            <Arrival key={r.index} kind="room" live={live} extra={<Dirt x={r.cx} y={r.cy} />}>
              <path data-scene-part="room" data-room={String(r.index)} class="nest-svg__chamber nest-svg__room" d={r.wall} />
              {find && find.room === r.index && (
                <path
                  data-scene-part="find"
                  data-find={find.kind}
                  class="nest-svg__find"
                  d={`M ${r.cx} ${r.cy - FIND_MARK} L ${r.cx + FIND_MARK} ${r.cy} L ${r.cx} ${r.cy + FIND_MARK} L ${r.cx - FIND_MARK} ${r.cy} Z`}
                />
              )}
            </Arrival>
          ))}
          {pulse > 0 && (
            <g key={pulse} data-dig-puff={String(pulse)} class="nest-svg__puff" transform={`translate(${layout.digFace.x} ${layout.digFace.y})`}>
              {PUFF.map((p, i) => (
                <circle key={i} cx={p.x} cy={p.y} r={p.r} />
              ))}
            </g>
          )}
          {crack > 0 && <path data-scene-part="crack" data-crack-stage={String(crack)} class="nest-svg__crack" stroke-linecap="round" d={crackPath(crack, layout.digFace)} />}
          {layout.chambers.map((c) =>
            c.cloud.d ? <path key={c.id} data-scene-part="cloud" data-cloud={c.id} class="nest-svg__cloud" d={c.cloud.d} /> : null,
          )}
          {layout.eggs.map((t, i) => (
            <Arrival key={i} kind="egg" live={live}>
              <ellipse data-scene-part="egg" class="nest-svg__egg" rx={EGG_SHAPE.rx} ry={EGG_SHAPE.ry} transform={at(t)} />
            </Arrival>
          ))}
          {layout.larvae.map((t, i) => (
            <Arrival
              key={i}
              kind="larva"
              live={live}
              extra={<ellipse data-scene-part="hatch-shell" class="nest-svg__hatch-shell" rx={EGG_SHAPE.rx} ry={EGG_SHAPE.ry} transform={at(t)} />}
            >
              <path data-scene-part="larva" class="nest-svg__larva" stroke-linecap="round" d={LARVA_PATH} transform={at(t)} />
            </Arrival>
          ))}
          <Queen t={layout.queen} />
        </svg>
        {/* The moving ants on a layer of their own: a frame repaints only them, never the soil and the cloud. */}
        <svg class="nest-svg nest-svg--ants" data-line-work="" viewBox={`0 0 ${layout.width} ${layout.height}`} aria-hidden="true" focusable="false">
          <Ants ants={layout.workers} tunnels={layout.tunnels} clock={clock} live={live} />
          {layout.spill.length > 0 && <Ants ants={layout.spill} tunnels={layout.tunnels} clock={clock} live={live} part="spill" />}
        </svg>
        </div>
        {layout.chambers.map((c) => {
          const p = narrow ? LINE : placed?.[c.id];
          if (p?.form === 'line') return null;
          const spot: ChamberSpot = p ? { kind: 'placed', hit: p.hit } : { kind: 'anchor', at: c.label };
          return <ChamberButton key={c.id} chamber={c} spot={spot} form={p?.form ?? 'long'} view={view} onChamber={onChamber} feed={feed} />;
        })}
        {!narrow && (
          // Both faces of each label, drawn hidden, so the placer gets their real sizes (Story 12.6).
          <div class="nest-chamber__measures" aria-hidden="true">
            {layout.chambers.map((c) =>
              (['long', 'short'] as const).map((form) => (
                <span key={`${c.id}-${form}`} class="nest-chamber__plate" data-measure={`${c.id}-${form}`}>
                  <ChamberText id={c.id} view={view} feed={c.id === 'brood' && !!feed} prompt={c.id === 'brood' && !!feed && !feed.blocked} form={form} />
                </span>
              )),
            )}
          </div>
        )}
        {queen && <QueenTap at={{ x: layout.queen.x / layout.width, y: layout.queen.y / layout.height }}>{queen}</QueenTap>}
        {intruder && <IntruderTap intruder={intruder} at={intruderSpot(layout, intruder.target)} onTap={onIntruder} chases={intruderChases} />}
      </div>
      {layout.chambers.some((c) => narrow || placed?.[c.id]?.form === 'line') && (
        // The text line under the scene (Story 12.6): a label that can't fit its chamber, or every label on the narrow grid.
        <div class="nest-scene__line" data-scene-line="">
          {layout.chambers
            .filter((c) => narrow || placed?.[c.id]?.form === 'line')
            .map((c) => (
              <ChamberButton key={c.id} chamber={c} spot={{ kind: 'line' }} form="short" view={view} onChamber={onChamber} feed={feed} />
            ))}
        </div>
      )}
    </div>
  );
}
