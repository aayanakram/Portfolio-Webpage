/* Where the page rests. All positions are page positions in pixels. */
export type Block = {
  top: number;
  height: number;
  /* The opening stays in view for this many extra screens while its animation moves on. */
  steps?: number;
  /* Parts that belong together, in order: where the page rests to show one from its start, and where it ends. */
  parts?: { at: number; end: number }[];
};

/* Stops closer together than this share of a screen become one. */
const CLOSE = 0.22;

/*
 * One stop for each section. A section taller than the screen gets more: each
 * begins with the first part that the one before cut off, or without such a
 * part repeats `overlap` pixels. `end` is as far as the page scrolls, and
 * always a stop.
 */
export function layoutStops(blocks: Block[], screen: number, overlap: number, end: number) {
  const stops: number[] = [];
  for (const { top, height, steps, parts = [] } of blocks) {
    if (steps !== undefined) {
      for (let i = 0; i <= steps; i++) stops.push(top + i * screen);
      continue;
    }
    stops.push(top);
    const last = top + height - screen;
    for (let at = top; last - at > 1; ) {
      const cut = parts.find(({ end }) => end > at + screen + 1);
      const next = cut && cut.at > at + 1 ? cut.at : at + screen - overlap;
      at = Math.min(next, last);
      stops.push(at);
    }
  }
  const within = [...new Set(stops.map((stop) => Math.round(Math.min(stop, end))))].sort((a, b) => a - b);
  /* A part that begins between the two would never be seen from its start. */
  const starts = blocks.flatMap(({ parts = [] }) => parts.map(({ at }) => at));
  const hides = (from: number) => starts.some((at) => at > from - 1 && at < end - 1);
  while (within.length > 1 && end - within[within.length - 1] < screen * CLOSE && !hides(within[within.length - 1])) within.pop();
  return [...within, Math.round(end)];
}

export function nearestStop(stops: number[], y: number) {
  return stops.reduce((best, stop) => (Math.abs(stop - y) < Math.abs(best - y) ? stop : best), stops[0] ?? 0);
}

/* The next stop in a direction, or null at either end. */
export function stepFrom(stops: number[], y: number, way: number) {
  const ahead = stops.filter((stop) => (stop - y) * way > 2);
  if (!ahead.length) return null;
  return way > 0 ? ahead[0] : ahead[ahead.length - 1];
}
