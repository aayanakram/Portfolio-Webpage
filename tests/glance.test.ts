import assert from "node:assert/strict";
import { test } from "node:test";
import { Glance } from "../lib/city/glance.ts";

const rest = (glance: Glance, seconds = 3) => {
  for (let t = 0; t < seconds; t += 1 / 60) glance.tick(1 / 60);
  return glance;
};

test("the view turns to the side that the pointer is on", () => {
  const glance = new Glance();
  glance.move(0, 0);
  for (let step = 1; step <= 18; step++) glance.move(step / 20, 0);
  assert.ok(rest(glance).x > 0.8);
  for (let step = 17; step >= -18; step--) glance.move(step / 20, 0.5);
  rest(glance);
  assert.ok(glance.x < -0.8 && glance.y > 0.2);
});

test("it does not jump when the pointer comes in at the edge", () => {
  const glance = new Glance();
  glance.move(-0.9, -0.8);
  rest(glance);
  assert.equal(glance.x, 0);
  glance.move(-0.88, -0.8);
  assert.ok(Math.abs(rest(glance).x) < 0.06);
});

test("it goes back to the middle when the pointer leaves", () => {
  const glance = new Glance();
  glance.move(0, 0);
  glance.move(0.9, 0.9);
  rest(glance);
  glance.leave();
  rest(glance);
  assert.ok(Math.abs(glance.x) < 0.01 && Math.abs(glance.y) < 0.01);
});

test("a drag takes over what the pointer added", () => {
  const glance = new Glance();
  glance.move(0, 0);
  glance.move(1, 0);
  const before = rest(glance).x;
  assert.equal(glance.take().x, before);
  assert.equal(rest(glance).x, 0);
});
