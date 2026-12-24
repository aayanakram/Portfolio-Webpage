import assert from "node:assert/strict";
import { test } from "node:test";
import { Pace } from "../lib/accelerator/pace.ts";

/* Runs a device for some seconds; `rate` gives its frames per second at a resolution. */
function run(pace: Pace, seconds: number, rate: (ratio: number) => number) {
  for (let time = 0; time < seconds; ) {
    const passed = 1 / rate(pace.ratio);
    pace.frame(passed);
    time += passed;
  }
  return pace.ratio;
}

test("a device that keeps up stays at full resolution", () => {
  assert.equal(run(new Pace(2), 20, () => 60), 2);
});

test("a device that draws too many pixels is given fewer, down to a limit", () => {
  assert.equal(run(new Pace(2), 20, (ratio) => 20 / ratio ** 2), 0.8);
  const settled = run(new Pace(2), 20, (ratio) => 100 / ratio ** 2);
  assert.ok(settled < 1.6 && settled > 1.2, `${settled}`);
});

test("a device that caps its frame rate keeps its full resolution", () => {
  assert.equal(run(new Pace(1.75), 20, () => 30), 1.75);
  assert.equal(run(new Pace(1), 20, () => 30), 1);
});

test("after a cap, a real slowdown still lowers the resolution", () => {
  const pace = new Pace(2);
  run(pace, 20, () => 30);
  assert.ok(run(pace, 20, (ratio) => Math.min(30, 30 / ratio ** 2)) < 1.4);
});

test("a pause, such as a hidden tab, is not counted as slowness", () => {
  const pace = new Pace(2);
  for (let i = 0; i < 20; i++) pace.frame(3);
  assert.equal(pace.ratio, 2);
});

test("only a device that stays slow with fewer pixels gets the simpler look", () => {
  const fast = new Pace(2);
  run(fast, 20, (ratio) => 100 / ratio ** 2);
  assert.equal(fast.spent, false);
  const saving = new Pace(2);
  run(saving, 40, () => 30);
  assert.equal(saving.spent, false);
  for (const rate of [() => 12, (ratio: number) => 20 / ratio ** 2]) {
    const slow = new Pace(2);
    run(slow, 40, rate);
    assert.equal(slow.spent, true);
  }
});
