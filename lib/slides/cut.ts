type Box = { top: number; bottom: number; left: number; right: number };

/* The words fade out over this many pixels under the ring. Less than the room between the two on a slide at rest (globals.css). */
export const FADE = 20;

/*
 * On a phone the ring is above the words, and they would go over the object
 * inside it when the page turns. This is how far down the words are hidden, in
 * pixels from their top, or null where they are clear of the ring.
 */
export function cutOf(words: Box, ring: Box) {
  if (words.right <= ring.left || words.left >= ring.right) return null;
  const cut = ring.bottom - words.top;
  return cut > -FADE ? cut : null;
}
