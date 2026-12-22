import assert from "node:assert/strict";
import { test } from "node:test";
import { layoutTimeline, sampleTimeline } from "../lib/accelerator/path.ts";

const VH = 1000;
/* An opening of one screen, an About of one screen, then three stations of two screens each. */
const timeline = layoutTimeline(
  [2000, 4000, 6000].map((top) => ({ top, height: 2000 })),
  VH
);

test("the opening is fully outside the ring and the first station is reached when it pins", () => {
  assert.equal(sampleTimeline(timeline, 0).flight, 0);
  assert.equal(sampleTimeline(timeline, 2000).flight, 1);
  assert.equal(sampleTimeline(timeline, 2000).position, 0);
});

test("the camera rests at each station while its text is pinned, in page order", () => {
  for (const [index, top] of [2000, 4000, 6000].entries()) {
    assert.equal(sampleTimeline(timeline, top).position, index);
    assert.equal(sampleTimeline(timeline, top + 1000).position, index);
    assert.equal(sampleTimeline(timeline, top + 500).active, index);
  }
});

test("only the resting station's object is formed", () => {
  assert.deepEqual(sampleTimeline(timeline, 4600).forms, [0, 1, 0]);
  assert.deepEqual(sampleTimeline(timeline, 0).forms, [0, 0, 0]);
});

test("position never jumps and never runs backwards while scrolling down", () => {
  let last = sampleTimeline(timeline, 0);
  for (let y = 5; y <= 9000; y += 5) {
    const next = sampleTimeline(timeline, y);
    assert.ok(next.position >= last.position && next.position - last.position < 0.02, `jump at ${y}`);
    next.forms.forEach((form, i) => assert.ok(Math.abs(form - last.forms[i]) < 0.05, `form ${i} jumps at ${y}`));
    last = next;
  }
});

test("the scene dims after the last station and returns when scrolling back", () => {
  assert.equal(sampleTimeline(timeline, 7000).dim, 0);
  assert.equal(sampleTimeline(timeline, 9000).dim, 1);
  assert.equal(sampleTimeline(timeline, 6500).dim, 0);
});

test("a station no taller than the screen still forms its object", () => {
  const short = layoutTimeline([{ top: 1000, height: 1000 }, { top: 2000, height: 900 }], VH);
  assert.equal(sampleTimeline(short, 1000).forms[0], 1);
  assert.equal(sampleTimeline(short, 2000).forms[1], 1);
});

test("no stations is not an error", () => {
  const empty = layoutTimeline([], VH);
  assert.deepEqual(sampleTimeline(empty, 500), { flight: 0, position: 0, forms: [], active: -1, dim: 0 });
});
