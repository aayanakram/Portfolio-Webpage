type Rect = Pick<DOMRect, "top" | "bottom" | "left" | "right" | "width" | "height">;
type Box = { getBoundingClientRect(): Rect };

/*
 * Where the ring is on the screen, in pixels. The box round it (`view`) is
 * sticky: it stays at the top of the screen for as long as the part of the page
 * it belongs to (`beside`) reaches past the screen. Right after the page has
 * moved, Safari on an iPhone gives the place of a sticky box as if it had moved
 * along, and a picture that is drawn there shakes. So its place is worked out
 * from `beside`, and only the ring's place inside the box is measured.
 */
export function ringBox(beside: Box, view: Box, ring: Box) {
  const around = beside.getBoundingClientRect();
  const box = view.getBoundingClientRect();
  const { top: at, left, right, width, height } = ring.getBoundingClientRect();
  const top = Math.min(Math.max(around.top, 0), around.bottom - box.height) + at - box.top;
  return { top, bottom: top + height, left, right, width, height };
}
