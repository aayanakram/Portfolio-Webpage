import assert from "node:assert/strict";
import { test } from "node:test";
import { crowd, IMPACT, lapSpeed, OPENING_STEPS, openingAt } from "../lib/accelerator/opening.ts";
import { ellipse, oval, Track } from "../lib/accelerator/track.ts";

const places = Array.from({ length: 61 }, (_, i) => (i / 60) * OPENING_STEPS);

test("the first view is the ring alone", () => {
  const { energy, form, spread } = openingAt(0);
  assert.deepEqual([energy, form, spread, crowd(energy), lapSpeed(energy)], [0, 0, 0, 0, 0]);
});

test("particles only ever multiply and speed up on the way to the collision", () => {
  const before = places.filter((place) => place < IMPACT).map((place) => openingAt(place).energy);
  for (let i = 1; i < before.length; i++) {
    assert.ok(crowd(before[i]) > crowd(before[i - 1]));
    assert.ok(lapSpeed(before[i]) > lapSpeed(before[i - 1]));
    assert.equal(openingAt(places[i]).form, 0);
  }
  assert.ok(crowd(openingAt(2).energy) > crowd(openingAt(1).energy) * 4);
});

test("the last step ends with every object formed and the ring in place", () => {
  assert.equal(openingAt(OPENING_STEPS).form, 1);
  assert.equal(openingAt(OPENING_STEPS).spread, 1);
  assert.equal(crowd(1), 1);
});

test("a track is measured evenly, closes, and finds its own places again", () => {
  for (const [name, shape, around] of [
    ["circle", ellipse(300, 300), Math.PI * 600],
    ["oval", oval(500, 150), 4 * 350 + Math.PI * 300],
    ["tall oval", oval(120, 400), 4 * 280 + Math.PI * 240],
  ] as const) {
    const track = new Track();
    track.lay(shape);
    assert.ok(Math.abs(track.length - around) < around * 0.001, `${name}: ${track.length} against ${around}`);
    const [start, end] = [{ ...track.at(0) }, { ...track.at(0.999999) }];
    assert.ok(Math.hypot(start.x - end.x, start.y - end.y) < 1, `${name} closes`);
    for (const share of [0.1, 0.35, 0.8]) {
      const spot = track.at(share);
      assert.ok(Math.abs(Math.hypot(spot.hx, spot.hy) - 1) < 1e-6);
      assert.ok(Math.abs(track.nearest(spot.x, spot.y) - share) < 0.003, `${name} at ${share}`);
    }
  }
});
