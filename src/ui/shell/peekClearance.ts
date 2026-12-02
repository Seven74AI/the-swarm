/**
 * Keep what the player tapped clear of the peek it opened (Story 6.4; made
 * shared in Story 12.4, UX-DR58: "the thing tapped stays visible"). After the
 * peek is drawn, when its slide-in ends, and whenever it changes size (a reason
 * line appears, the bands it sits on grow), the tapped element is scrolled to at
 * least `PEEK_CLEARANCE_PX` above it. Where its scroller can't scroll that far,
 * room is added under `roomHost` (`--peek-room`, used as its bottom padding) and
 * taken away when the peek closes.
 */

/** How far the tapped element keeps above the peek. */
export const PEEK_CLEARANCE_PX = 16;
const ROOM_VAR = '--peek-room';

/**
 * The nearest ancestor that can scroll vertically, or null. Whether its content
 * overflows yet doesn't matter: the room `keepAboveSheet` adds makes it scroll
 * (a tab with no primary zone, Story 12.7, can leave a short view not overflowing).
 */
function scroller(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const oy = getComputedStyle(p).overflowY;
    if (oy === 'auto' || oy === 'scroll') return p;
  }
  return null;
}

/** Scroll so `target`'s bottom sits at least `PEEK_CLEARANCE_PX` above `sheet`. */
export function keepAboveSheet(target: HTMLElement, sheet: Element | null, roomHost: HTMLElement | null = null): void {
  if (!sheet || !target.isConnected) return;
  const gap = sheet.getBoundingClientRect().top - target.getBoundingClientRect().bottom;
  if (gap >= PEEK_CLEARANCE_PX) return;
  // Scroll positions are whole pixels: round up, so a sub-pixel layout still clears it.
  const by = Math.ceil(PEEK_CLEARANCE_PX - gap) + 1;
  const s = scroller(target);
  if (s) {
    // Room until it can scroll that far. A view shorter than its scroll area reads a scrollHeight
    // clamped to the area, so one shortfall can undershoot: add, measure again (layout is synchronous).
    for (let i = 0; roomHost && i < 32; i++) {
      const short = s.scrollTop + s.clientHeight + by - s.scrollHeight;
      if (short <= 0) break;
      const had = parseFloat(roomHost.style.getPropertyValue(ROOM_VAR)) || 0;
      roomHost.style.setProperty(ROOM_VAR, `${had + Math.ceil(short)}px`);
    }
    s.scrollTop += by;
  } else {
    window.scrollBy(0, by);
  }
}

/** Take away the room `keepAboveSheet` added. */
export function clearPeekRoom(roomHost: HTMLElement | null): void {
  roomHost?.style.removeProperty(ROOM_VAR);
}

/**
 * Follow the peek found by `peekSelector` (opened just now) and keep `target`
 * above it for as long as it is open. Returns a stop function (call it on close).
 */
export function followPeek(target: HTMLElement, peekSelector: string, roomHost: HTMLElement | null = null): () => void {
  let observer: ResizeObserver | null = null;
  let frame = requestAnimationFrame(() => {
    frame = 0;
    const sheet = document.querySelector(peekSelector)?.closest('.sheet') ?? null;
    if (!sheet) return;
    const keep = () => keepAboveSheet(target, sheet, roomHost);
    keep();
    sheet.addEventListener('animationend', keep, { once: true });
    if (typeof ResizeObserver === 'function') {
      observer = new ResizeObserver(keep);
      observer.observe(sheet);
    }
  });
  return () => {
    if (frame) cancelAnimationFrame(frame);
    observer?.disconnect();
    clearPeekRoom(roomHost);
  };
}
