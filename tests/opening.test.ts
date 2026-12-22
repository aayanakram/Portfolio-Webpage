import assert from "node:assert/strict";
import { test } from "node:test";
import { crowd, IMPACT, lapSpeed, OPENING_STEPS, openingAt } from "../lib/accelerator/opening.ts";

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
