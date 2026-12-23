import assert from "node:assert/strict";
import { test } from "node:test";
import { entries } from "../data/entries.ts";
import { drive, follow } from "../lib/city/drive.ts";
import { BASE, BLOCK, buildings, far, line, places, ROAD, start } from "../lib/city/map.ts";
import { CAR, stops } from "../lib/city/story.ts";

const boxes = buildings();
const solids = { boxes, rounds: places.map(({ x, z }) => ({ x, z, radius: BASE })) };

test("every project and experience is in the city once", () => {
  assert.deepEqual([CAR, ...stops.map(({ id }) => id)].sort(), entries.map(({ id }) => id).sort());
  assert.equal(new Set(stops.map(({ cell }) => cell.join())).size, stops.length);
});

test("the line stays on the road and leads past each object", () => {
  const off = (v: number) => Math.abs(v - Math.round(v / BLOCK) * BLOCK);
  for (const { x, z } of line) assert.ok(Math.min(off(x), off(z)) < ROAD, `${x}, ${z}`);
  places.forEach((place, i) => {
    assert.ok(Math.hypot(place.x - place.halt.x, place.z - place.halt.z) < 30, stops[i].id);
    const long = place.along - (places[i - 1]?.along ?? 0);
    assert.ok(long > 90 && long < 200, `${stops[i].id}: ${long}`);
  });
});

test("no building stands on a street or an object's ground", () => {
  for (const { x, z, w, d } of boxes) {
    for (const p of line) assert.ok(Math.abs(p.x - x) > w / 2 + 2 || Math.abs(p.z - z) > d / 2 + 2);
    for (const p of places) assert.ok(Math.abs(p.x - x) > w / 2 + BASE || Math.abs(p.z - z) > d / 2 + BASE);
  }
});

test("following the line from the first stop to the last takes a few minutes", () => {
  const car = { ...start, speed: 0, steer: 0 };
  let seconds = 0;
  let at = 0;
  for (const place of places) {
    const end = far.indexOf(place.along);
    for (;;) {
      const step = follow(car, line, end, at);
      at = step.at;
      if (step.there) break;
      drive(car, step.input, solids, 1 / 60);
      seconds += 1 / 60;
      assert.ok(seconds < 300, `stuck at ${car.x}, ${car.z}`);
    }
  }
  /* The rest of the five minutes is reading and watching. */
  assert.ok(seconds > 100 && seconds < 200, String(seconds));
});

test("walls stop the car, whichever way it hits them", () => {
  const box = { x: 0, z: -40, w: 20, d: 20, h: 10 };
  for (const heading of [0, 0.5, 1.2, Math.PI]) {
    const car = { x: 0, z: heading === Math.PI ? -60 : -20, heading, speed: 21, steer: 0 };
    for (let i = 0; i < 300; i++) drive(car, { go: 1, turn: 0 }, { boxes: [box], rounds: [] }, 1 / 60);
    assert.ok(Math.abs(car.x) > 11 || Math.abs(car.z + 40) > 11, `${car.x}, ${car.z}`);
  }
});
