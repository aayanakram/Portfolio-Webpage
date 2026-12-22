import { nearestStop, stepFrom } from "./stops.ts";
import { WheelGesture } from "./wheel.ts";

export type DeckOptions = {
  /* Where the page rests, worked out again after every change of size. */
  stops(): number[];
  /* Seconds that the way from one stop to another takes. */
  seconds(from: number, to: number): number;
  /* Reduced motion: the page changes at once. */
  calm: boolean;
};

/* A drag this long, in pixels, or a flick this fast, in pixels a millisecond, turns the page. */
const DRAG = 44;
const FLICK = 0.35;
/* Without motion a page is turned at once, and a wheel that keeps turning goes on after this many milliseconds. */
const HOLD = 900;
/* A page that has been moved by something else, such as the scroll bar, settles after this many milliseconds. */
const QUIET = 170;

const KEYS: Record<string, number> = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 };

const curve = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (2 - 2 * t) ** 3 / 2);
const top = (y: number) => window.scrollTo({ top: y, behavior: "instant" });
/* Dialogs scroll by themselves, and so does a page that has been zoomed into with two fingers. */
const elsewhere = () => document.querySelector("dialog[open]") !== null || (window.visualViewport?.scale ?? 1) > 1.02;

/*
 * Moves the page like a stack of slides: one gesture of any kind goes to the
 * next stop, always at the same pace. The page itself still scrolls, so
 * links, the scroll bar, search in the page and screen readers keep working.
 */
export class Deck {
  private stops: number[] = [];
  private glide: { from: number; to: number; start: number; time: number; request: number } | null = null;
  private readonly wheel = new WheelGesture();
  /* When the wheel last turned the page. */
  private turned = -Infinity;
  private touch: { x: number; y: number; from: number; at: number; time: number; speed: number; way: "" | "page" | "other" } | null = null;
  private held = false;
  private quiet = 0;
  /* The stop where the page rests, kept through changes of size. */
  private rest = 0;
  private readonly stop = new AbortController();

  constructor(private readonly options: DeckOptions) {
    const { signal } = this.stop;
    const on = <K extends keyof WindowEventMap>(type: K, listener: (event: WindowEventMap[K]) => void, passive = true) =>
      window.addEventListener(type, listener, { signal, passive });

    on("wheel", (event) => this.onWheel(event), false);
    on("keydown", (event) => this.onKey(event), false);
    on("touchstart", (event) => this.onTouch(event));
    on("touchmove", (event) => this.onDrag(event), false);
    on("touchend", () => this.onRelease());
    on("touchcancel", () => this.onRelease());
    on("scroll", () => this.settleSoon());
    /* The scroll bar sends a press but no release, so the next free move of the mouse ends it. */
    on("pointerdown", (event) => (this.held = event.pointerType === "mouse" && event.clientX >= document.documentElement.clientWidth));
    on("pointermove", (event) => {
      if (!this.held || event.buttons) return;
      this.held = false;
      this.settleSoon();
    });
    this.measure();
  }

  /* Call after a change of layout or size. */
  measure() {
    const before = this.stops;
    this.stops = this.options.stops();
    if (this.glide || this.touch || !before.length) return;
    const index = before.indexOf(this.rest);
    /* The page stays on its slide while the slides change height. */
    if (index >= 0 && before.length === this.stops.length && this.stops[index] !== this.rest && Math.abs(window.scrollY - this.rest) < 2) top((this.rest = this.stops[index]));
    else this.settleSoon();
  }

  /* Goes to the stop that shows a place on the page. */
  to(y: number, now = false) {
    const stop = nearestStop(this.stops, y);
    if (now || this.options.calm) this.land(stop);
    else this.start(stop, this.options.seconds(window.scrollY, stop));
  }

  /* One slide on or back. A new gesture during a slide goes on from where that one leads. */
  step(way: number) {
    const next = stepFrom(this.stops, this.glide?.to ?? window.scrollY, way);
    if (next === null) return false;
    this.to(next);
    return true;
  }

  private land(y: number) {
    this.halt();
    this.rest = y;
    top(y);
  }

  private halt() {
    if (this.glide) cancelAnimationFrame(this.glide.request);
    this.glide = null;
  }

  private start(to: number, seconds: number) {
    const from = window.scrollY;
    this.halt();
    window.clearTimeout(this.quiet);
    this.rest = to;
    if (Math.abs(to - from) < 1) return;
    const glide = { from, to, start: performance.now(), time: seconds * 1000, request: 0 };
    this.glide = glide;
    const move = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - glide.start) / glide.time));
      top(from + (to - from) * curve(t));
      if (t < 1) glide.request = requestAnimationFrame(move);
      else this.glide = null;
    };
    glide.request = requestAnimationFrame(move);
  }

  private settleSoon() {
    if (this.glide || this.touch) return;
    window.clearTimeout(this.quiet);
    this.quiet = window.setTimeout(() => {
      if (this.glide || this.touch || this.held || elsewhere()) return;
      const stop = nearestStop(this.stops, window.scrollY);
      if (Math.abs(stop - window.scrollY) < 1) this.rest = stop;
      else if (this.options.calm) this.land(stop);
      else this.start(stop, 0.45);
    }, QUIET);
  }

  private onWheel(event: WheelEvent) {
    /* With Ctrl held, or as a pinch on a touchpad, the wheel zooms the page. */
    if (event.ctrlKey || elsewhere() || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    event.preventDefault();
    const size = event.deltaMode === 1 ? 24 : event.deltaMode === 2 ? window.innerHeight : 1;
    const busy = this.glide !== null || event.timeStamp - this.turned < HOLD;
    const way = this.wheel.feed(event.deltaY * size, event.timeStamp, busy);
    if (!way) return;
    this.turned = event.timeStamp;
    this.step(way);
  }

  private onKey(event: KeyboardEvent) {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || elsewhere()) return;
    const target = event.target as HTMLElement;
    if (target.closest("input, textarea, select, [contenteditable]")) return;
    let way = event.shiftKey ? 0 : (KEYS[event.key] ?? 0);
    if (event.key === " " && !target.closest("button, a, summary")) way = event.shiftKey ? -1 : 1;
    if (way) this.step(way);
    else if (event.key === "Home") this.to(0);
    else if (event.key === "End") this.to(this.stops[this.stops.length - 1]);
    else return;
    event.preventDefault();
  }

  private onTouch(event: TouchEvent) {
    if (event.touches.length > 1 || elsewhere()) {
      this.touch = null;
      return;
    }
    const { clientX: x, clientY: y } = event.touches[0];
    this.touch = { x, y, from: window.scrollY, at: y, time: event.timeStamp, speed: 0, way: "" };
  }

  private onDrag(event: TouchEvent) {
    const { touch } = this;
    if (!touch || event.touches.length > 1) return;
    const { clientX, clientY } = event.touches[0];
    const [x, y] = [clientX - touch.x, clientY - touch.y];
    if (!touch.way) {
      if (Math.hypot(x, y) < 6) return;
      /* Pulled down at the very top, the browser refreshes the page. */
      touch.way = Math.abs(y) > Math.abs(x) && !(y > 0 && window.scrollY <= 0) ? "page" : "other";
      if (touch.way === "page") {
        this.halt();
        touch.from = window.scrollY + y;
      }
    }
    if (touch.way !== "page") return;
    if (event.cancelable) event.preventDefault();
    const passed = Math.max(1, event.timeStamp - touch.time);
    touch.speed += ((clientY - touch.at) / passed - touch.speed) * Math.min(1, passed / 40);
    touch.at = clientY;
    touch.time = event.timeStamp;
    if (!this.options.calm) top(touch.from - y);
  }

  private onRelease() {
    const { touch } = this;
    this.touch = null;
    if (touch?.way !== "page") return;
    const moved = touch.at - touch.y;
    const way = Math.abs(touch.speed) > FLICK ? -Math.sign(touch.speed) : Math.abs(moved) > DRAG ? -Math.sign(moved) : 0;
    /* From where the finger began, so that one swipe is one slide however long it is. */
    const next = way ? stepFrom(this.stops, this.rest, way) : null;
    this.to(next ?? this.rest);
  }

  dispose() {
    this.stop.abort();
    this.halt();
    window.clearTimeout(this.quiet);
  }
}
