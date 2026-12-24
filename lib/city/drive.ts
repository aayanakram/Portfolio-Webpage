import { BLOCK, type Box, COLUMNS, type Point, ROAD, ROWS } from "./map.ts";

/* `heading` in radians, 0 to the north and growing to the right. */
export type Car = Point & { heading: number; speed: number; steer: number };
/* Both from -1 to 1: forwards or back, and to the right or left. */
export type Input = { go: number; turn: number };

const FASTEST = 21;
const REVERSE = 7;
const GAS = 11;
const BRAKES = 30;
const WHEELBASE = 3;
/* The car against walls is a circle. */
const GIRTH = 1.7;
/* The edge of the city, beyond the outer streets. */
const VERGE = ROAD + 2;

/* Where a circle has to move to, to be clear of everything, with the direction it was pushed in. */
function clear(at: Point, boxes: Box[]) {
  let { x, z } = at;
  const push = { x: 0, z: 0 };
  const move = (dx: number, dz: number) => {
    x += dx;
    z += dz;
    push.x += dx;
    push.z += dz;
  };
  for (const box of boxes) {
    const [dx, dz] = [x - box.x, z - box.z];
    const [hw, hd] = [box.w / 2, box.d / 2];
    const [ox, oz] = [dx - Math.min(hw, Math.max(-hw, dx)), dz - Math.min(hd, Math.max(-hd, dz))];
    const away = Math.hypot(ox, oz);
    if (away >= GIRTH) continue;
    if (away > 0) move((ox / away) * (GIRTH - away), (oz / away) * (GIRTH - away));
    else if (hw - Math.abs(dx) < hd - Math.abs(dz)) move(Math.sign(dx || 1) * (hw - Math.abs(dx) + GIRTH), 0);
    else move(0, Math.sign(dz || 1) * (hd - Math.abs(dz) + GIRTH));
  }
  const [cx, cz] = [Math.min(COLUMNS * BLOCK + VERGE, Math.max(-VERGE, x)), Math.min(VERGE, Math.max(-ROWS * BLOCK - VERGE, z))];
  move(cx - x, cz - z);
  return { x, z, push };
}

export function drive(car: Car, { go, turn }: Input, solids: Box[], dt: number) {
  const against = go !== 0 && car.speed !== 0 && Math.sign(go) !== Math.sign(car.speed);
  if (against) car.speed += Math.sign(go) * Math.min(Math.abs(car.speed), BRAKES * Math.abs(go) * dt);
  else if (go) {
    const most = go > 0 ? FASTEST : REVERSE;
    car.speed += go * GAS * Math.max(0, 1 - (Math.abs(car.speed) / most) ** 2) * dt;
  } else car.speed -= Math.sign(car.speed) * Math.min(Math.abs(car.speed), (4 + Math.abs(car.speed) * 0.35) * dt);

  /* The faster it goes, the less the wheels turn. */
  const wanted = (turn * 0.6) / (1 + Math.abs(car.speed) * 0.055);
  car.steer += (wanted - car.steer) * Math.min(1, dt * 7);
  car.heading += (car.speed / WHEELBASE) * Math.tan(car.steer) * dt;

  const [fx, fz] = [Math.sin(car.heading), -Math.cos(car.heading)];
  const { x, z, push } = clear({ x: car.x + fx * car.speed * dt, z: car.z + fz * car.speed * dt }, solids);
  car.x = x;
  car.z = z;
  const pushed = Math.hypot(push.x, push.z);
  /* A wall in the way takes the speed, one along the side only some of it. */
  if (pushed > 1e-6) car.speed *= 1 - Math.min(1, Math.abs((push.x * fx + push.z * fz) / pushed) * 0.7 + dt * 1.5);
}

/* Follows the line, for the tests. Returns what a driver would press. */
export function follow(car: Car, line: Point[], end: number, from: number) {
  /* The point on the line some way ahead. */
  let at = from;
  while (at < end && Math.hypot(line[at].x - car.x, line[at].z - car.z) < 6) at++;
  const last = Math.hypot(line[end].x - car.x, line[end].z - car.z);
  const aim = Math.atan2(line[at].x - car.x, -(line[at].z - car.z));
  const off = Math.atan2(Math.sin(aim - car.heading), Math.cos(aim - car.heading));
  const limit = Math.min(Math.abs(off) > 0.25 ? 7 : 16, 2 + last * 0.6);
  return { at, there: last < 4, input: { go: car.speed > limit ? -0.6 : 0.9, turn: Math.max(-1, Math.min(1, off * 2.4)) } };
}

/*
 * The time since the last picture, as the steps in which the city plays it. No step is longer than the car's movement allows, so a slow
 * screen gets several and the city keeps its speed. A quarter of a second is the most: after a pause it does not jump ahead.
 */
export function slices(passed: number) {
  const steps: number[] = [];
  for (let left = Math.min(0.25, passed); left > 1e-9; left -= 0.05) steps.push(Math.min(0.05, left));
  return steps;
}
