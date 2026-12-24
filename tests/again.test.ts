import assert from "node:assert/strict";
import { test } from "node:test";
import { again } from "../lib/again.ts";

/* Fails the given number of times, then answers. Keeps the waits that it was given in between. */
function flaky(failures: number) {
  const state = { tries: 0, waits: [] as number[] };
  const make = async () => {
    if (++state.tries <= failures) throw new Error(`failure ${state.tries}`);
    return "the model";
  };
  const sleep = async (ms: number) => void state.waits.push(ms);
  return { state, make, sleep };
}

test("a download that fails twice and then arrives is not a failure", async () => {
  const { state, make, sleep } = flaky(2);
  assert.equal(await again(make, [600, 1800, 5000], sleep), "the model");
  assert.deepEqual([state.tries, state.waits], [3, [600, 1800]]);
});

test("a download that keeps failing fails for good once every wait is used up, with its last error", async () => {
  const { state, make, sleep } = flaky(9);
  await assert.rejects(again(make, [600, 1800], sleep), /failure 3/);
  assert.deepEqual([state.tries, state.waits], [3, [600, 1800]]);
});

test("nothing is tried again once it is no longer wanted", async () => {
  const { state, make, sleep } = flaky(9);
  await assert.rejects(again(make, [600, 1800], sleep, () => true), /failure 1/);
  assert.deepEqual([state.tries, state.waits], [1, []]);
});
