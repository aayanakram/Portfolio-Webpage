/* Pure helpers for the exploded view and the viewer's zoom range. */

/* Seconds from one time an object comes apart to the next, and how long it stays that way. */
const EVERY = 7.5;
const APART = 2.5;

export const comesApart = (seconds: number) => seconds >= EVERY && seconds % EVERY < APART;

export function ease(amount: number) {
  const t = Math.min(1, Math.max(0, amount));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/*
 * Distance at which an object just fits the view, whichever way it is turned.
 * `half` is half its size along each axis, with Y up; `tilt` is the camera's
 * angle from straight above. The object sweeps out a cylinder as it turns.
 */
export function fitDistance(half: number[], tilt: number, fov: number, aspect: number) {
  const reach = Math.hypot(half[0], half[2]);
  const up = Math.tan((fov * Math.PI) / 360);
  let distance = 0;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    for (const y of [half[1], -half[1]]) {
      const across = Math.abs(reach * Math.cos(a));
      const high = Math.abs(y * Math.sin(tilt) - reach * Math.sin(a) * Math.cos(tilt));
      const toward = y * Math.cos(tilt) + reach * Math.sin(a) * Math.sin(tilt);
      distance = Math.max(distance, toward + Math.max(across / (up * aspect), high / up));
    }
  }
  return distance * 1.06;
}

/* Near enough to read a chip's markings; far enough that the object fills a third of the view. */
export const NEAREST = 0.16;
export const farthest = (fit: number) => fit * 2.4;

/*
 * How far a line from `from` along the unit vector `toward` runs before it leaves
 * a box of half-size `half` around the origin. The camera stops outside that point.
 */
export function clearance(from: number[], toward: number[], half: number[]) {
  let exit = Infinity;
  for (let axis = 0; axis < 3; axis++) {
    if (Math.abs(from[axis]) >= half[axis]) return 0;
    if (Math.abs(toward[axis]) < 1e-6) continue;
    exit = Math.min(exit, (Math.sign(toward[axis]) * half[axis] - from[axis]) / toward[axis]);
  }
  return exit;
}
