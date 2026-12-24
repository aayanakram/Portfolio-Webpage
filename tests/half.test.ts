import assert from "node:assert/strict";
import { test } from "node:test";
import { halfwayDown } from "../lib/slides/half.ts";

test("the lower half begins at the second subject, on the slide and before it comes", () => {
  assert.equal(halfwayDown({ top: 0, height: 900 }, { top: 480, height: 200 }, 900), 480);
  assert.equal(halfwayDown({ top: 900, height: 900 }, { top: 1380, height: 200 }, 900), 480);
  assert.equal(halfwayDown({ top: -900, height: 900 }, { top: -420, height: 200 }, 900), 480);
});

test("a slide taller than the screen counts what has scrolled away", () => {
  assert.equal(halfwayDown({ top: 0, height: 640 }, { top: 330, height: 200 }, 600), 330);
  assert.equal(halfwayDown({ top: -40, height: 640 }, { top: 290, height: 200 }, 600), 290);
});
