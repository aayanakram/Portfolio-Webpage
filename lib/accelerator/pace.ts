/* Frames per second below which the resolution is lowered, and the lowest it goes. */
const ENOUGH = 42;
const LOWEST = 0.8;
/* A device that saves power by choice still draws more frames than this. */
const SLOW = 24;

/*
 * Lowers the resolution when the device cannot keep up. Some devices draw fewer
 * frames by choice, for example to save power. There, fewer pixels do not help,
 * so after two steps without a gain the resolution goes back to where it was.
 */
export class Pace {
  ratio: number;
  /* Fewer pixels were not enough: the device needs less work in each of them too. */
  spent = false;
  private frames = 0;
  private seconds = 0;
  /* Where the present attempt began. */
  private from: { ratio: number; rate: number; steps: number } | null = null;
  /* A frame rate that fewer pixels did not improve. */
  private cap = Infinity;

  constructor(ratio: number) {
    this.ratio = ratio;
  }

  /* Takes the seconds since the last frame. Returns true when the resolution has changed. */
  frame(passed: number) {
    if (passed > 0.25) return false;
    this.frames++;
    this.seconds += passed;
    if (this.seconds < 1.5) return false;
    const rate = this.frames / this.seconds;
    this.frames = this.seconds = 0;

    if (this.from && rate > this.from.rate * 1.15) this.from = null;
    if (rate >= ENOUGH || (!this.from && rate > this.cap * 0.8)) return false;
    if (this.from && (this.from.steps === 2 || this.ratio <= LOWEST)) {
      this.spent ||= rate < SLOW;
      this.ratio = this.from.ratio;
      this.cap = this.from.rate;
      this.from = null;
      return true;
    }
    if (this.ratio <= LOWEST) {
      this.spent = true;
      return false;
    }
    this.from ??= { ratio: this.ratio, rate, steps: 0 };
    this.from.steps++;
    this.ratio = Math.max(LOWEST, this.ratio * 0.82);
    return true;
  }
}
