import assert from "node:assert/strict";
import { test } from "node:test";
import { framed, LEAST, sureness } from "../lib/city/detect.ts";

test("the nearer something is, the surer the drone is of it", () => {
  let last = 1;
  for (let away = 6; away < 80; away += 2) {
    const sure = sureness(away, 1.8);
    assert.ok(sure <= last && sure >= 0, `${away} m: ${sure}`);
    last = sure;
  }
  assert.ok(sureness(6, 1.8) > 0.9);
  assert.ok(sureness(70, 1.8) < LEAST);
});

test("it is never quite certain, and wavers most when it can hardly tell", () => {
  const spread = (away: number) => sureness(away, 1.8, 1) - sureness(away, 1.8, -1);
  assert.ok(sureness(0, 1.8, 1) < 1);
  assert.ok(spread(50) > spread(8) * 2);
});

test("a frame is drawn round what is in the picture, and not round what is behind the lens or outside", () => {
  const box = (x: number, z = 0.5) => [{ x: x - 0.1, y: -0.2, z }, { x: x + 0.1, y: 0.3, z }];
  const frame = framed(box(0), 1000, 500)!;
  for (const [side, at] of Object.entries({ left: 450, right: 550, top: 175, bottom: 300 })) assert.ok(Math.abs(frame[side as keyof typeof frame] - at) < 1e-6, side);
  assert.equal(framed(box(0, 1.2), 1000, 500), null);
  assert.equal(framed(box(1.4), 1000, 500), null);
  assert.equal(framed(box(1.09), 1000, 500), null);
  assert.equal(framed(box(0.95), 1000, 500)!.right, 1000);
});
