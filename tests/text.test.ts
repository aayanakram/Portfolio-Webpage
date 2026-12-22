import { test } from "node:test";
import assert from "node:assert/strict";
import { unbroken } from "../lib/text.ts";

test("a word with one hyphen stays on one line", () => {
  assert.equal(unbroken("4-Bit Discrete Ripple-Carry Adder"), "4-\u2060Bit Discrete Ripple-\u2060Carry Adder");
});

test("a word with several hyphens can break only at the last one", () => {
  assert.equal(unbroken("Autonomous Search-and-Rescue UAV"), "Autonomous Search-\u2060and-Rescue UAV");
});
