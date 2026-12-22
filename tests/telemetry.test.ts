import assert from "node:assert/strict";
import { test } from "node:test";
import { drive, type Sample } from "../lib/telemetry/car.ts";
import { SHOWN } from "../lib/telemetry/logger.ts";

function run(seed: number, seconds: number) {
  const car = drive(seed);
  const readings: Sample[] = [];
  for (let t = 0; t < seconds; t += 0.05) {
    car.step(0.025);
    car.step(0.025);
    readings.push(car.read());
  }
  return readings;
}

test("the simulated car drives, keeps its distance, and stays inside the plots", () => {
  for (const seed of [1, 7, 42]) {
    const readings = run(seed, 300);
    assert.ok(Math.min(...readings.map(({ gap }) => gap)) > 4, "never close to the car ahead");
    assert.ok(Math.max(...readings.map(({ speed }) => speed)) > 40, "it drives");
    for (const { key, top } of SHOWN) assert.ok(readings.every((one) => one[key] >= 0 && one[key] <= top), key);
    assert.ok(readings.every(({ target }) => target >= 0 && target <= SHOWN[0].top), "target");
  }
});

test("the car slows down when it brakes", () => {
  const readings = run(7, 600);
  const braking = readings.slice(0, -10).flatMap(({ brake, speed }, i) => (brake > 15 && speed > 5 ? [readings[i + 10].speed - speed] : []));
  assert.ok(braking.length > 50);
  assert.ok(braking.every((change) => change < 0));
});
