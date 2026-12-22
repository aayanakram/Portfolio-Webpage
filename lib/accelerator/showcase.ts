import { NeutralToneMapping, WebGLRenderer, type Group, type Texture } from "three";
import { dressFor, type Dress } from "./dress/index.ts";
import { loadModel, type ObjectModel } from "./model.ts";
import { Pace } from "./pace.ts";
import { studioLights, studioReflections } from "./studio.ts";
import { TONES, type Tone } from "./tone.ts";
import { Viewer } from "./viewer.ts";

export type ShowcaseOptions = {
  calm: boolean;
  /* Phones and other small devices get simpler models and fewer pixels. */
  light: boolean;
  mode: "dark" | "light";
  /* Carries the name of the part under the pointer. */
  tag: HTMLElement;
  /* The object has arrived, with the names of its parts. */
  onParts(model: string, labels: string[]): void;
  onFail(model: string): void;
  onLost(lost: boolean): void;
};

/* The window's own picture of one object at a time, separate from the page behind it. */
export class Showcase {
  readonly canvas: HTMLCanvasElement;
  private readonly renderer: WebGLRenderer;
  private readonly tone: Tone;
  private readonly lights: Group;
  private readonly viewer: Viewer;
  private reflections: Texture;
  private readonly pace: Pace;
  private held: { id: string; model: ObjectModel; dress: Dress } | null = null;
  private wanted: string | null = null;
  private width = 0;
  private height = 0;
  private request = 0;
  private last = 0;
  private lost = false;
  private readonly watch: ResizeObserver;
  private readonly stop = new AbortController();

  /* Throws if the browser cannot provide a WebGL context. */
  constructor(
    private readonly host: HTMLElement,
    private readonly options: ShowcaseOptions
  ) {
    const tone = (this.tone = TONES[options.mode]);
    this.canvas = document.createElement("canvas");
    this.renderer = new WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.setClearColor(tone.stand);
    this.pace = new Pace(Math.min(window.devicePixelRatio || 1, options.light ? 1.75 : 2));
    this.lights = studioLights(tone);
    this.viewer = new Viewer(this.canvas, options.tag, options.calm);
    this.reflections = studioReflections(this.renderer, tone);
    this.reflect();
    const { signal } = this.stop;
    this.canvas.addEventListener(
      "webglcontextlost",
      (event) => {
        event.preventDefault();
        this.lost = true;
        options.onLost(true);
      },
      { signal }
    );
    this.canvas.addEventListener(
      "webglcontextrestored",
      () => {
        this.reflections = studioReflections(this.renderer, tone);
        this.reflect();
        this.lost = false;
        options.onLost(false);
      },
      { signal }
    );
    host.prepend(this.canvas);
    this.watch = new ResizeObserver(() => this.resize());
    this.watch.observe(host);
    this.resize();
    this.request = requestAnimationFrame(this.frame);
  }

  private reflect() {
    this.viewer.scene.environment = this.reflections;
    this.viewer.scene.environmentIntensity = this.tone.reflection.viewer;
  }

  async view(id: string) {
    if (this.wanted === id && this.held?.id === id) return;
    this.wanted = id;
    this.drop();
    try {
      const model = await loadModel(id, this.options.light, this.tone);
      /* The visitor may have closed the window or moved on while this loaded. */
      if (this.wanted !== id || this.stop.signal.aborted) return model.dispose();
      this.held = { id, model, dress: dressFor(model, "large") };
      this.viewer.open(model, this.held.dress, this.lights);
      this.options.onParts(
        id,
        model.parts.map((part) => part.label)
      );
    } catch {
      if (this.wanted === id && !this.stop.signal.aborted) this.options.onFail(id);
    }
  }

  /* Empties the window. */
  leave() {
    this.wanted = null;
    this.drop();
  }

  private drop() {
    this.viewer.close();
    this.held?.model.dispose();
    this.held = null;
    if (!this.lost) this.renderer.clear();
  }

  /* Stops or restarts all movement that the visitor has not asked for. */
  play(on: boolean) {
    this.viewer.play(on);
  }

  reset() {
    this.viewer.reset();
  }

  choose(index: number | null) {
    this.viewer.choose(index);
  }

  press(index: number) {
    this.viewer.press(index);
  }

  nudge(step: Partial<{ turn: number; tilt: number; zoom: number }>) {
    this.viewer.nudge(step);
  }

  private resize() {
    this.width = this.host.clientWidth;
    this.height = this.host.clientHeight;
    if (!this.width || !this.height) return;
    this.renderer.setPixelRatio(this.pace.ratio);
    this.renderer.setSize(this.width, this.height, false);
    this.viewer.resize(this.width, this.height);
    if (!this.lost && this.held) this.viewer.render(this.renderer);
  }

  private readonly frame = (now: number) => {
    this.request = requestAnimationFrame(this.frame);
    const passed = (now - this.last) / 1000;
    this.last = now;
    /* Closed, or a live demo has taken its place. */
    if (this.lost || !this.held || !this.width || !this.height || document.hidden || passed <= 0) return;
    const dt = Math.min(0.1, passed);
    this.viewer.tick(dt, this.lights);
    this.viewer.render(this.renderer);
    if (this.pace.frame(passed)) this.resize();
  };

  dispose() {
    cancelAnimationFrame(this.request);
    this.stop.abort();
    this.watch.disconnect();
    this.wanted = null;
    this.viewer.dispose();
    this.held?.model.dispose();
    this.held = null;
    this.reflections.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.canvas.remove();
  }
}
