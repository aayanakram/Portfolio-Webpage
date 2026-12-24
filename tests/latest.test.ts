import assert from "node:assert/strict";
import { test } from "node:test";
import { Latest } from "../lib/accelerator/latest.ts";

test("of two requests for the same object, only the newer one is still wanted", () => {
  const asked = new Latest();
  const [first, second] = [asked.begin(), asked.begin()];
  assert.deepEqual([first(), second()], [true, false]);
});

test("what was asked for before the window closed is not wanted when it opens again", () => {
  const asked = new Latest();
  const first = asked.begin();
  asked.drop();
  assert.equal(first(), true);
  const second = asked.begin();
  assert.deepEqual([first(), second()], [true, false]);
});
