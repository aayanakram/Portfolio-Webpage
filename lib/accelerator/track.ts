/* A closed path in pixels around its own middle, with y down as on the page. `t` runs once round, clockwise, from 0 to 1. */
export type Shape = (t: number) => [x: number, y: number];

export type Spot = { x: number; y: number; hx: number; hy: number };

/* An ellipse, and so also a circle. It begins at the top. */
export const ellipse =
  (a: number, b: number): Shape =>
  (t) => {
    const angle = (t - 0.25) * Math.PI * 2;
    return [Math.cos(angle) * a, Math.sin(angle) * b];
  };

/* Two straights joined by half circles, `a` and `b` being half its width and height. It begins at the middle of the top. */
export const oval =
  (a: number, b: number): Shape =>
  (t) => {
    const r = Math.min(a, b);
    const [across, down] = [a - r, b - r];
    const bend = (Math.PI / 2) * r;
    const around = 4 * (across + down + bend);
    /* Each leg is a straight, then a quarter turn. */
    let left = ((t % 1) + 1) % 1;
    left *= around;
    const legs: [number, (d: number) => [number, number]][] = [
      [across, (d) => [d, -b]],
      [bend, (d) => [across + Math.sin(d / r) * r, -down - Math.cos(d / r) * r]],
      [down * 2, (d) => [a, -down + d]],
      [bend, (d) => [across + Math.cos(d / r) * r, down + Math.sin(d / r) * r]],
      [across * 2, (d) => [across - d, b]],
      [bend, (d) => [-across - Math.sin(d / r) * r, down + Math.cos(d / r) * r]],
      [down * 2, (d) => [-a, down - d]],
      [bend, (d) => [-across - Math.cos(d / r) * r, -down - Math.sin(d / r) * r]],
      [across, (d) => [-across + d, -b]],
    ];
    for (const [length, at] of legs) {
      if (left <= length) return at(left);
      left -= length;
    }
    return [0, -b];
  };

/* The path measured out, so that things can be spaced evenly along it and move at a steady speed. */
export class Track {
  length = 0;
  private readonly points: Float64Array;
  private readonly along: Float64Array;

  private readonly samples: number;

  constructor(samples = 720) {
    this.samples = samples;
    this.points = new Float64Array((samples + 1) * 2);
    this.along = new Float64Array(samples + 1);
  }

  lay(shape: Shape) {
    const { points, along, samples } = this;
    for (let i = 0; i <= samples; i++) {
      const [x, y] = shape(i / samples);
      points[i * 2] = x;
      points[i * 2 + 1] = y;
      along[i] = i ? along[i - 1] + Math.hypot(x - points[i * 2 - 2], y - points[i * 2 - 1]) : 0;
    }
    this.length = along[samples];
  }

  /* The place and direction at a share of the whole length. */
  at(share: number, out: Spot = { x: 0, y: 0, hx: 0, hy: 0 }) {
    const { points, along, samples } = this;
    const want = (share - Math.floor(share)) * this.length;
    let low = 0;
    let high = samples;
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (along[middle] <= want) low = middle;
      else high = middle;
    }
    const step = along[high] - along[low] || 1;
    const part = (want - along[low]) / step;
    const [x1, y1, x2, y2] = [points[low * 2], points[low * 2 + 1], points[high * 2], points[high * 2 + 1]];
    out.x = x1 + (x2 - x1) * part;
    out.y = y1 + (y2 - y1) * part;
    out.hx = (x2 - x1) / step;
    out.hy = (y2 - y1) / step;
    return out;
  }

  /* The share of the length that lies before the shape's own `t`. */
  shareOf(t: number) {
    return this.along[Math.round(t * this.samples)] / (this.length || 1);
  }

  /* The share of the length at which the path comes closest to a place. */
  nearest(x: number, y: number) {
    const { points, along, samples } = this;
    let best = 0;
    let least = Infinity;
    for (let i = 0; i < samples; i++) {
      const gap = Math.hypot(points[i * 2] - x, points[i * 2 + 1] - y);
      if (gap < least) [least, best] = [gap, i];
    }
    return along[best] / (this.length || 1);
  }
}
