type Rect = Pick<DOMRect, "top" | "height">;

/*
 * How far down the screen the lower half of a slide begins, which is where its
 * second subject does. While the slide is off the screen, this is where that
 * will be once it is there, so that the right object is in the ring from the start.
 */
export function halfwayDown(slide: Rect, second: Rect, screen: number) {
  const settled = Math.min(0, Math.max(slide.top, screen - slide.height));
  return second.top - slide.top + settled;
}
