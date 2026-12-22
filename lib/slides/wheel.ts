/* A pause this long, in milliseconds, ends a gesture. */
const PAUSE = 160;
/* Share of a gesture's strongest event below which it is dying away. */
const FADING = 0.6;
/* Share of it at which a gesture that outlasts a slide is still being made. */
const STEADY = 0.75;
/* How much stronger than its weakest a gesture that dies away must become to be a new one. */
const AGAIN = 1.5;
/* The speed is an average over about this many milliseconds. */
const SMOOTH = 30;

/*
 * Turns wheel events into whole gestures, so that how fast or how far a wheel
 * or touchpad scrolls makes no difference: one gesture is one slide.
 *
 * A touchpad goes on sending ever weaker events after the fingers have left it.
 * Those never start a gesture. A stronger event among them is a new flick.
 *
 * Stronger means larger and faster. A busy browser makes one event of several,
 * which is larger but covers more time, and the clicks of a wheel come faster
 * or slower but have one size.
 */
export class WheelGesture {
  private last = -Infinity;
  private way = 0;
  /* The strongest event and speed of the gesture, and the weakest since it began to die away. */
  private peak = { size: 0, speed: 0 };
  private low: { size: number; speed: number } | null = null;
  private speed = 0;

  /* Takes one event. Returns 1 or -1 when it starts a new gesture down or up. `busy` while the page is still moving. */
  feed(delta: number, time: number, busy: boolean): number {
    const way = Math.sign(delta);
    const size = Math.abs(delta);
    const pause = time - this.last;
    if (size < 1) return 0;
    this.last = time;
    if (pause > PAUSE || way !== this.way) return this.begin(way, size, 0);

    this.speed += (size / Math.max(pause, 1) - this.speed) * Math.min(1, pause / SMOOTH);
    const { speed, peak } = this;
    this.peak = { size: Math.max(peak.size, size), speed: Math.max(peak.speed, speed) };
    if (this.low) this.low = { size: Math.min(this.low.size, size), speed: Math.min(this.low.speed, speed) };
    else if (size < this.peak.size * FADING && speed < this.peak.speed * FADING) this.low = { size, speed };
    const flicked = this.low !== null && size > this.low.size * AGAIN + 3 && speed > this.low.speed * AGAIN;
    const held = !busy && this.low === null && size >= this.peak.size * STEADY;
    return flicked || held ? this.begin(way, size, speed) : 0;
  }

  private begin(way: number, size: number, speed: number) {
    this.way = way;
    this.peak = { size, speed };
    this.low = null;
    this.speed = speed;
    return way;
  }
}
