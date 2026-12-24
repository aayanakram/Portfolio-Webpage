/* Where the visitor looks with the mouse: to the side that the pointer is on, without a button held. */

/* How far the pointer moves, in halves of the picture, until its place counts as it is and not from where it came in. */
const SETTLE = 0.35;
/* How fast the view follows, per second. */
const FAST = 14;

export class Glance {
  /* How far to the right and up it looks now, from -1 to 1. */
  x = 0;
  y = 0;
  private at: [number, number] | null = null;
  private from: [number, number] = [0, 0];

  /* The pointer is over the picture, at a place from -1 to 1 with y upwards. Where it comes in, the view does not jump. */
  move(x: number, y: number) {
    if (this.at) {
      const left = Math.exp(-Math.hypot(x - this.at[0], y - this.at[1]) / SETTLE);
      this.from = [this.from[0] * left, this.from[1] * left];
    } else this.from = [x, y];
    this.at = [x, y];
  }

  /* The pointer is over a button or a window, or gone: the view goes back to the middle. */
  leave() {
    this.at = null;
  }

  tick(dt: number) {
    const share = Math.min(1, dt * FAST * (this.at ? 1 : 0.2));
    this.x += (this.goal(0) - this.x) * share;
    this.y += (this.goal(1) - this.y) * share;
  }

  /* Hardly anything near the middle, so that the view stays calm there, and more and more to the edges. */
  private goal(axis: 0 | 1) {
    if (!this.at) return 0;
    const past = Math.min(1, Math.max(-1, this.at[axis] - this.from[axis]));
    return Math.sign(past) * Math.abs(past) ** 1.6;
  }

  /* A drag starts from the view as it is, so what the pointer added so far is handed over. */
  take() {
    const { x, y, at } = this;
    this.x = this.y = 0;
    if (at) this.from = [...at];
    return { x, y };
  }
}
