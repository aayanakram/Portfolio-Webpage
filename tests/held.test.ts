import assert from "node:assert/strict";
import { test } from "node:test";
import { ringBox } from "../lib/slides/held.ts";

/* As on a phone: five slides of 740 pixels, and the ring 72 pixels down the screen. */
const SCREEN = 740;
const LONG = 5 * SCREEN;
const box = (top: number, height: number, left = 0, width = 390) => ({ getBoundingClientRect: () => ({ top, bottom: top + height, left, right: left + width, width, height }) });
/* The page scrolled this far. `late` is how much of that the sticky box has not made up for yet. */
const at = (scroll: number, late = 0) => {
  const held = Math.min(Math.max(-scroll, 0), LONG - scroll - SCREEN) - late;
  return ringBox(box(-scroll, LONG), box(held, SCREEN), box(held + 72, 350, 20, 350));
};

test("the ring stays in its place while the slides go past", () => {
  for (let scroll = 0; scroll <= LONG - SCREEN; scroll += 37) assert.deepEqual(at(scroll), { top: 72, bottom: 422, left: 20, right: 370, width: 350, height: 350 });
});

test("it does not shake when the browser is late with the sticky box", () => {
  for (const late of [24, -24, 3.5]) for (let scroll = 0; scroll <= LONG - SCREEN; scroll += 37) assert.equal(at(scroll, late).top, 72);
});

test("it leaves with the last slide, and comes along when the page is pulled down", () => {
  assert.equal(at(LONG - SCREEN + 100).top, -28);
  assert.equal(at(-50).top, 122);
});
