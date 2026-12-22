import assert from "node:assert/strict";
import { test } from "node:test";
import { clearance, comesApart, ease, farthest, fitDistance } from "../lib/accelerator/explode.ts";

test("easing starts and ends exactly", () => {
  assert.equal(ease(0), 0);
  assert.equal(ease(1), 1);
  assert.equal(ease(-1), 0);
  assert.equal(ease(2), 1);
});

/* Where a box's corners land on the screen, as a share of half its width and height. */
function corners(half: number[], turn: number, tilt: number, distance: number, fov: number, aspect: number) {
  const up = Math.tan((fov * Math.PI) / 360);
  return [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => {
    const [px, py, pz] = [x * half[0], y * half[1], z * half[2]];
    const across = px * Math.cos(turn) - pz * Math.sin(turn);
    const away = px * Math.sin(turn) + pz * Math.cos(turn);
    const depth = distance - (away * Math.sin(tilt) + py * Math.cos(tilt));
    return Math.max(Math.abs(across / (depth * up * aspect)), Math.abs((py * Math.sin(tilt) - away * Math.cos(tilt)) / (depth * up)));
  })));
}
const shapes = [[0.7, 0.2, 0.7], [0.35, 0.95, 0.3], [0.9, 0.1, 0.4], [0.6, 0.6, 0.6]];

test("a fitted object stays inside the view at every turn, on wide and tall screens", () => {
  for (const half of shapes) for (const aspect of [0.5, 1, 1.8]) for (let turn = 0; turn < 6.3; turn += 0.2) {
    const distance = fitDistance(half, 1.16, 32, aspect);
    assert.ok(Math.max(...corners(half, turn, 1.16, distance, 32, aspect)) <= 1, `${half} at ${aspect}`);
  }
});

test("at the far limit an object fills about a third of the view", () => {
  for (const half of shapes) for (const aspect of [0.5, 1.8]) {
    const distance = farthest(fitDistance(half, 1.16, 32, aspect));
    const share = Math.max(...Array.from({ length: 32 }, (_, i) => Math.max(...corners(half, i / 5, 1.16, distance, 32, aspect))));
    assert.ok(share > 0.18 && share < 0.4, `${half} at ${aspect}: ${share}`);
  }
});

test("the camera is kept outside the object's box, and the box is ignored once the view has moved off it", () => {
  assert.equal(clearance([0, 0, 0], [0, 0, 1], [1, 0.5, 0.3]), 0.3);
  assert.equal(clearance([0.4, 0, 0], [1, 0, 0], [1, 0.5, 0.3]), 0.6);
  assert.equal(clearance([2, 0, 0], [0, 0, 1], [1, 0.5, 0.3]), 0);
});

test("an object comes apart every 7.5 seconds and goes back together 2.5 seconds later", () => {
  const changes: number[] = [];
  for (let i = 1; i <= 2400; i++) if (comesApart(i / 100) !== comesApart((i - 1) / 100)) changes.push(i / 100);
  assert.deepEqual(changes, [7.5, 10, 15, 17.5, 22.5]);
});
