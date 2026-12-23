import assert from "node:assert/strict";
import { test } from "node:test";
import { cutOf, FADE } from "../lib/slides/cut.ts";

/* As on a phone: the ring above, and the words 24 pixels under it. */
const ring = { top: 70, bottom: 410, left: 25, right: 365 };
const words = (top: number) => ({ top, bottom: top + 180, left: 20, right: 370 });

test("words at rest under the ring are whole", () => {
  assert.equal(cutOf(words(434), ring), null);
});

test("words are hidden down to the ring's end, wherever they are", () => {
  for (let top = 410 + FADE - 1; top > -300; top -= 7) assert.equal(top + cutOf(words(top), ring)!, ring.bottom);
});

test("words beside the ring, as on a computer, are never hidden", () => {
  const beside = { top: 20, bottom: 900, left: 500, right: 1200 };
  for (const top of [900, 500, 0, -300]) assert.equal(cutOf(words(top), beside), null);
});
