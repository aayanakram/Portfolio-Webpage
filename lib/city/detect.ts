/* What the drone's camera recognises, as far as it can be worked out without a picture: how sure it is, and where to draw the box. */

/* Below this it says nothing, as YOLOv8 does unless told otherwise. */
export const LEAST = 0.25;
/* Metres from which something is recognised for certain, and from which it is not recognised any more. */
const CLEAR = 7;
const LOST = 66;

/* How sure it is of something `tall` metres high, `away` metres from the lens. `noise` is between -1 and 1: from one picture to the next it is never quite as sure, least of all when it can hardly tell. */
export function sureness(away: number, tall: number, noise = 0) {
  const far = Math.min(1, Math.max(0, ((away * 1.8) / tall - CLEAR) / (LOST - CLEAR)));
  const sure = 0.96 - 0.78 * far ** 0.85;
  return Math.min(0.98, Math.max(0, sure + noise * (0.012 + 0.09 * far)));
}

export type Frame = { left: number; top: number; right: number; bottom: number };

/* The smallest frame round all points, which are given as shares of the picture from -1 to 1 with y upwards. Nothing, if any is behind the lens or most of it is outside the picture. */
export function framed(points: { x: number; y: number; z: number }[], width: number, height: number): Frame | null {
  if (points.some(({ z }) => z > 1)) return null;
  const xs = points.map(({ x }) => ((x + 1) / 2) * width);
  const ys = points.map(({ y }) => ((1 - y) / 2) * height);
  const whole = { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
  const seen = { left: Math.max(0, whole.left), top: Math.max(0, whole.top), right: Math.min(width, whole.right), bottom: Math.min(height, whole.bottom) };
  const size = ({ left, top, right, bottom }: Frame) => Math.max(0, right - left) * Math.max(0, bottom - top);
  return size(seen) > 0.4 * size(whole) ? seen : null;
}
