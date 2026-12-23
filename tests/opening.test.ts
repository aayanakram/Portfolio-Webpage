import assert from "node:assert/strict";
import { test } from "node:test";
import { crowd, IMPACT, lapSpeed, OPENING_END, openingAt, placeAt, tick, type Clock } from "../lib/accelerator/opening.ts";

const places = Array.from({ length: 61 }, (_, i) => (i / 60) * OPENING_END);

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
  assert.equal(openingAt(OPENING_END).form, 1);
  assert.equal(openingAt(OPENING_END).spread, 1);
  assert.equal(crowd(1), 1);
});

test("the line grows faster and faster until the circle is full, and the burst opens it again", () => {
  const steps = Array.from({ length: 24 }, (_, i) => openingAt((i / 23) * IMPACT).fill);
  assert.equal(steps[0], 0);
  assert.ok(Math.abs(steps[23] - 1) < 1e-9);
  for (let i = 2; i < steps.length; i++) assert.ok(steps[i] - steps[i - 1] > steps[i - 1] - steps[i - 2]);
  const after = places.filter((place) => place > IMPACT).map((place) => openingAt(place));
  for (let i = 1; i < after.length; i++) assert.ok(after[i].fill <= after[i - 1].fill);
  for (const { fill, form } of after) if (form >= 0.5) assert.equal(fill, 0);
});

/* Plays the opening at 60 frames a second and returns the seconds it takes. `loaded` is when the first object arrives. */
function play(loaded: number, hurried = Infinity) {
  let clock: Clock = { at: 0, waited: 0 };
  let place = 0;
  for (let i = 1; i < 6000; i++) {
    const time = i / 60;
    clock = tick(clock, 1 / 60, time >= loaded, time >= hurried);
    const next = placeAt(clock.at);
    assert.ok(next >= place);
    if (time < loaded && loaded < 8) assert.ok(next <= IMPACT + 1e-6);
    place = next;
    if (place === OPENING_END) return time;
  }
  return Infinity;
}

test("the opening plays by itself to its end", () => {
  const seconds = play(0);
  assert.ok(seconds > 2.5 && seconds < 3.5, `${seconds}`);
});

test("the collision waits for the first object, but not for ever", () => {
  assert.ok(play(7) > 8);
  assert.ok(play(Infinity) < 15);
});

test("a scroll, a key or a tap makes the opening shorter", () => {
  assert.ok(play(0, 0.5) < play(0) / 2);
});
