import assert from "node:assert/strict";
import { test } from "node:test";
import { drive, SIGNALS, type Sample } from "../lib/telemetry/car.ts";
import { ahead, gapTo, LANE, traffic } from "../lib/telemetry/traffic.ts";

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

test("the simulated car keeps its distance and gives every signal", () => {
  for (const seed of [1, 7, 42]) {
    const readings = run(seed, 300);
    for (const { key } of SIGNALS) assert.ok(readings.every((one) => Number.isFinite(one[key])), key);
    assert.ok(Math.min(...readings.map(({ gap }) => gap)) > 4, "never close to the car ahead");
    assert.ok(Math.max(...readings.map(({ speed }) => speed)) > 40, "it drives");
    /* What the plots have room for, see PLOTS and BARS in lib/telemetry/logger.ts. */
    for (const [key, low, high] of [["speed", 0, 90], ["target", 0, 90], ["gap", 0, 33], ["front", -750, 550], ["rear", -750, 550], ["accelerator", 0, 100], ["brake", 0, 80]] as const)
      assert.ok(readings.every((one) => one[key] >= low && one[key] <= high), key);
  }
});

test("at a steady speed the torque is what air and tyres take, shared 40 to 60", () => {
  const steady = run(7, 600).filter(({ speed, target, accelerator, brake }, i, all) => i > 20 && Math.abs(speed - target) < 0.3 && Math.abs(speed - all[i - 20].speed) < 0.02 && accelerator > 0 && brake < 0.01);
  assert.ok(steady.length > 50);
  const mean = (key: string) => steady.reduce((sum, one) => sum + one[key], 0) / steady.length;
  const force = steady.reduce((sum, { speed }) => sum + 0.5 * 1.2 * 0.28 * 2.3 * (speed / 3.6) ** 2 + 0.011 * 1850 * 9.81, 0) / steady.length;
  assert.ok(Math.abs(2 * (mean("front") + mean("rear")) - force * 0.34) < 12, `${mean("front")} ${mean("rear")} ${force * 0.34}`);
  assert.ok(mean("rear") > mean("front"));
});

test("traffic stays in its lanes, never drives through itself, and gets numbers once seen", () => {
  const move = traffic(7);
  let seen = 0;
  for (let i = 0; i < 6000; i++) {
    const { speed, tracks } = move(1 / 30);
    assert.ok(speed >= 5 && speed <= 28);
    assert.equal(new Set(tracks.map(({ id }) => id)).size, tracks.length);
    for (const track of tracks) assert.ok(Math.abs(track.y) < 1.5 * LANE + 0.5);
    const lead = ahead(tracks);
    if (lead) assert.ok(gapTo(lead) > 1, `gap ${gapTo(lead)}`);
    seen = Math.max(seen, ...tracks.map(({ id }) => id));
  }
  assert.ok(seen > 7, "new vehicles come by");
});
