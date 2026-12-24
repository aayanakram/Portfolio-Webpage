import assert from "node:assert/strict";
import { test } from "node:test";
import { entries } from "../data/entries.ts";
import { drive, follow, slices } from "../lib/city/drive.ts";
import { BLOCK, buildings, far, line, places, plots, ROAD, start } from "../lib/city/map.ts";
import { siteOf } from "../lib/city/sites.ts";
import { ABSENT, CAR, PICKUP, stops } from "../lib/city/story.ts";
import { PLOT } from "../lib/city/yard.ts";

const boxes = buildings();
const solids = [...boxes, ...plots];

test("every project and experience but the one under an NDA is in the city once", () => {
  assert.deepEqual([CAR, ABSENT, ...stops.map(({ id }) => id)].sort(), entries.map(({ id }) => id).sort());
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
    for (const p of plots) assert.ok(Math.abs(p.x - x) > (w + p.w) / 2 || Math.abs(p.z - z) > (d + p.d) / 2);
  }
});

test("every object has a place of its own, which stays on its plot", () => {
  for (const { id } of stops) {
    const { yard, at, size } = siteOf(id);
    const made = yard.geometry();
    made.computeBoundingBox();
    const { min, max } = made.boundingBox!;
    assert.ok(min.x > PLOT.left - 0.5 && max.x < PLOT.right + 0.5 && min.z >= PLOT.back - 0.2 && min.y > -0.1, `${id}: ${min.toArray()}, ${max.toArray()}`);
    /* Only the ways in cross the pavement. */
    const { array, count } = made.attributes.position;
    for (let i = 0; i < count; i++) assert.ok(array[i * 3 + 2] <= PLOT.front + 0.1 || array[i * 3 + 1] < 0.3, id);
    assert.ok(made.attributes.normal.array.every(Number.isFinite), id);
    /* The shader has room for eight lamps. */
    assert.ok(yard.lights.length > 3 && yard.lights.length <= 8, `${id}: ${yard.lights.length}`);
    assert.ok(size > 2 && at.every(Number.isFinite));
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
    for (let i = 0; i < 300; i++) drive(car, { go: 1, turn: 0 }, [box], 1 / 60);
    assert.ok(Math.abs(car.x) > 11 || Math.abs(car.z + 40) > 11, `${car.x}, ${car.z}`);
  }
});

const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
test("on a slow screen the city keeps its speed: the time since the last picture is played in several short steps", () => {
  assert.deepEqual(slices(0.016), [0.016]);
  for (const passed of [0.05, 0.1, 0.12, 0.2]) {
    const steps = slices(passed);
    assert.ok(Math.abs(sum(steps) - passed) < 1e-9, `${passed} s is played as ${sum(steps)} s`);
    assert.ok(steps.every((step) => step > 0 && step <= 0.05 + 1e-9));
  }
});
test("after a long pause the city does not jump ahead", () => {
  assert.ok(Math.abs(sum(slices(30)) - 0.25) < 1e-9);
  assert.deepEqual(slices(0), []);
});

test("the flight controller is picked up on the way to the drone, which needs it first", () => {
  assert.equal(stops[PICKUP].id, "stm32-flight-controller");
  assert.equal(PICKUP, stops.length - 2);
  assert.ok(stops[stops.length - 1].before);
  assert.deepEqual(stops.filter(({ before }) => before).map(({ id }) => id), ["autonomous-uav"]);
  assert.ok(siteOf(stops[PICKUP].id).stand);
});
