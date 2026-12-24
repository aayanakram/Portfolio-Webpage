import { type Group, MathUtils, Matrix4, NeutralToneMapping, OrthographicCamera, PerspectiveCamera, Scene, Vector3, Vector4, WebGLRenderer, type Texture } from "three";
import { ringBox } from "../slides/held.ts";
import { Burst, BurstKit } from "./burst.ts";
import { dressFor, type Dress } from "./dress/index.ts";
import { fitDistance } from "./explode.ts";
import { loadModel, type ObjectModel } from "./model.ts";
import { IMPACT, OPEN, OPENING_END, openingAt, placeAt, tick } from "./opening.ts";
import { Pace } from "./pace.ts";
import { Ring } from "./ring.ts";
import { studioLights, studioReflections } from "./studio.ts";
import { Swarm } from "./swarm.ts";
import { TONES, type Tone } from "./tone.ts";
import { viewOf } from "./views.ts";

export type StageOptions = {
  /* Whether the opening plays. Otherwise the ring is in its place from the start. */
  intro: boolean;
  /* The part of the page beside which the ring stays, and the box in it that gives the ring its place and size. Its first child is as tall as the screen. */
  beside: HTMLElement;
  lens: HTMLElement;
  /* The slides that show an object inside the ring: one each for the main entries, in order, then those with several, of which `picked` says which is chosen. */
  slides: { element: HTMLElement; models: string[]; picked?(): string }[];
  /* Reduced motion: nothing moves by itself, and objects change at once. */
  calm: boolean;
  /* Phones and other small devices get fewer particles and pixels. */
  light: boolean;
  mode: "dark" | "light";
  onReady(): void;
  /* The opening has got far enough for the words to come in, and then to its end. */
  onOpen(): void;
  onOpened(): void;
  /* The graphics context was lost, or came back. */
  onLost(lost: boolean): void;
  /* A model could not be loaded. */
  onFail(model: string): void;
};

type Show = {
  model: string;
  slide: HTMLElement;
  /* Which one is chosen, if there are several on its slide. */
  picked?(): string;
  /* 0 not there to 1 solid. */
  form: number;
  held: { model: ObjectModel; dress: Dress } | null;
  failed: boolean;
  asked: boolean;
  /* It has been drawn since it last came into view. */
  seen: boolean;
};

/* The bare ring's radius against the shorter side of the screen. globals.css draws it the same size where there is no 3D. */
const BARE = 0.4;
/* The square an object is drawn in, against the width of the ring. */
const ROOM = 0.94;
const FOV = 24;
/* How far the collision goes while its object is still loading. */
const HOLD = 0.3;
/* Room round the ring for the particles, in pixels. */
const BESIDE = 16;

/*
 * Everything 3D on the page itself: the ring from above, the particles in it,
 * the collision, and the one object inside the ring. The page's own layout says
 * where the ring goes, so the picture always lines up with the words.
 */
export class Stage {
  readonly canvas: HTMLCanvasElement;
  private readonly renderer: WebGLRenderer;
  private readonly tone: Tone;
  private reflections: Texture | null = null;

  /* The view from above, one unit to a pixel, and what is drawn over the object. */
  private readonly plan = new Scene();
  private readonly over = new Scene();
  private readonly above = new OrthographicCamera(-1, 1, 1, -1, 1, 4000);
  private readonly ring: Ring;
  private readonly swarm: Swarm;
  private readonly at = { x: 0, y: 0, radius: 1 };

  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FOV, 1, 0.05, 60);
  private readonly lights: Group;
  private readonly kit: BurstKit;
  private readonly burst: Burst;
  private readonly shows: Show[];

  private width = 1;
  private height = 1;
  /* What the canvas covers of the screen: all of it while the opening plays, and after that only the ring. That leaves far fewer pixels to draw and to keep. */
  private readonly view = { x: 0, y: 0, width: 1, height: 1, dots: 0 };
  private loading = 0;
  private readonly pace: Pace;
  private request = 0;
  private last = 0;
  private time = 0;
  /* How far the opening is, and whether the visitor would like it over sooner. */
  private clock = { at: 0, waited: 0 };
  private place: number;
  private hurried = false;
  private ready = false;
  private lost = false;
  private paused = false;
  private seen = "";
  /* Nothing is on the canvas, and what is there moves only by itself. */
  private empty = false;
  private steady = false;
  private scrolled = 0;
  private readonly watch: ResizeObserver;
  private readonly stop = new AbortController();

  /* Throws if the browser cannot provide a WebGL context. */
  constructor(
    private readonly host: HTMLElement,
    private readonly options: StageOptions
  ) {
    const tone = (this.tone = TONES[options.mode]);
    this.place = options.intro ? 0 : OPENING_END;
    this.canvas = document.createElement("canvas");
    this.renderer = new WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.setClearColor(tone.ground);
    this.renderer.autoClear = false;
    this.pace = new Pace(Math.min(window.devicePixelRatio || 1, options.light ? 1.75 : 2));

    this.above.position.z = 2000;
    this.ring = new Ring(tone);
    this.swarm = new Swarm(options.light ? 620 : 1500, tone);
    this.ring.group.add(this.swarm.mesh);
    this.plan.add(this.ring.group);
    this.kit = new BurstKit(options.light ? 1500 : 3600, tone);
    this.burst = new Burst(this.kit);
    this.over.add(this.burst.group);

    this.lights = studioLights(tone);
    this.scene.add(this.lights);
    this.shows = options.slides.flatMap(({ element, models, picked }) =>
      models.map((model) => ({ model, slide: element, picked, form: 0, held: null, failed: false, asked: false, seen: false }))
    );

    const { signal } = this.stop;
    this.canvas.addEventListener(
      "webglcontextlost",
      (event) => {
        event.preventDefault();
        this.lost = true;
        this.arrive(OPENING_END);
        options.onLost(true);
      },
      { signal }
    );
    this.canvas.addEventListener(
      "webglcontextrestored",
      () => {
        this.scene.environment = null;
        this.lost = false;
        this.seen = "";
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

  /* What the objects and the collision need. It takes a moment, so it waits until the bare ring is on the screen. */
  private prepare() {
    this.scene.environment = this.reflections = studioReflections(this.renderer, this.tone);
    this.scene.environmentIntensity = this.tone.reflection;
    if (this.place < OPENING_END) void this.renderer.compileAsync(this.over, this.above);
  }

  /* While the window with one entry is open, the page behind it stays as it is. */
  pause(paused: boolean) {
    cancelAnimationFrame(this.request);
    if (!paused) this.request = requestAnimationFrame(this.frame);
    this.paused = paused;
    this.seen = "";
  }

  /* Plays the rest of the opening faster. */
  hurry() {
    this.hurried = true;
  }

  private arrive(place: number) {
    const before = this.place;
    this.place = place;
    if (before < OPEN && place >= OPEN) this.options.onOpen();
    if (before >= OPENING_END || place < OPENING_END) return;
    this.options.onOpened();
    this.resize();
  }

  private resize() {
    this.width = this.host.clientWidth;
    this.height = this.host.clientHeight;
    if (!this.width || !this.height) return;
    const { view, renderer } = this;
    if (this.place < OPENING_END) this.cover(0, 0, this.width, this.height);
    else {
      const size = this.options.lens.offsetWidth + 2 * BESIDE;
      this.cover(view.x, view.y, size, size);
    }
    renderer.setPixelRatio(this.pace.ratio);
    /* The hair more makes up for rounding, which could cost a whole pixel. */
    renderer.setSize(view.width + 1e-4, view.height + 1e-4, false);
    this.seen = "";
    this.empty = false;
    if (this.ready && !this.lost) this.draw(0);
  }

  /*
   * Puts the canvas over a part of the screen, in whole pixels of the device.
   * Its size in the page is that number of pixels, scaled down to fit: a size
   * that is not whole would blur the picture where a screen is set to 125 %.
   */
  private cover(...place: [x: number, y: number, width: number, height: number]) {
    const { view, above, canvas } = this;
    const dots = window.devicePixelRatio || 1;
    const [x, y, width, height] = place.map((value) => Math.round(value * dots) / dots);
    if (x === view.x && y === view.y && width === view.width && height === view.height && dots === view.dots) return;
    Object.assign(view, { x, y, width, height, dots });
    canvas.style.width = `${Math.round(width * dots)}px`;
    canvas.style.height = `${Math.round(height * dots)}px`;
    canvas.style.transform = `translate(${x}px, ${y}px) scale(${1 / dots})`;
    Object.assign(above, { left: x, right: x + width, top: -y, bottom: -y - height });
    above.updateProjectionMatrix();
  }

  /* ---- Objects ---- */

  /*
   * Loads the main entries in order, then the others, beginning with the chosen
   * one. Those wait until the opening is over, and are left out where their
   * slide has no ring beside it. Two at a time, but one while the opening plays,
   * so that it runs smoothly.
   */
  private stock() {
    const open = this.place >= OPENING_END;
    if (this.loading >= (open ? 2 : 1) || !this.scene.environment) return;
    const wants = (show: Show) => !show.held && !show.failed && !show.asked;
    const inside = open && this.besideLast();
    const next = this.shows.find((show) => wants(show) && !show.picked) ?? (inside ? (this.shows.find((show) => wants(show) && show.model === show.picked?.()) ?? this.shows.find(wants)) : undefined);
    if (!next) return;
    this.loading++;
    next.asked = true;
    const ended = this.stop.signal;
    loadModel(next.model, this.options.light, this.tone)
      .then(async (model) => {
        const dress = dressFor(model);
        const compile = async () => ended.aborted || (await this.renderer.compileAsync(model.root, this.camera, this.scene));
        await compile();
        void dress.ready?.then(compile);
        model.setReveal(0);
        if (ended.aborted) return model.dispose();
        next.held = { model, dress };
        if (next === this.shows[0]) this.burst.aim(model);
        this.scene.add(model.root);
        this.seen = "";
      })
      .catch(() => {
        if (ended.aborted) return;
        next.failed = true;
        this.options.onFail(next.model);
      })
      .finally(() => this.loading--);
  }

  /* Whether the ring stays beside the slides with several objects too. On a narrow screen there is no room for it. */
  private besideLast() {
    const { beside, slides } = this.options;
    return beside.getBoundingClientRect().bottom >= slides[slides.length - 1].element.getBoundingClientRect().bottom - 1;
  }

  /* ---- Frames ---- */

  private readonly frame = (now: number) => {
    this.request = requestAnimationFrame(this.frame);
    /* What only turns by itself looks no smoother at 144 pictures a second than at 72, and that is half the work. */
    if (this.steady && now - this.last < 9.5) return;
    const passed = (now - this.last) / 1000;
    this.last = now;
    if (this.lost || this.paused || document.hidden || passed <= 0) return;
    if (this.ready && !this.scene.environment) return this.prepare();
    const dt = Math.min(0.1, passed);
    this.time += dt;
    this.stock();
    if (this.ready && this.place < OPENING_END) {
      const [first] = this.shows;
      this.clock = tick(this.clock, dt, first.held !== null || first.failed, this.hurried);
      this.arrive(placeAt(this.clock.at));
    }
    if (!this.draw(dt)) return;
    if (this.pace.frame(passed)) this.resize();
  };

  /* The height of the screen, which on a phone is not that of the picture. */
  private screen() {
    return this.options.beside.firstElementChild!.clientHeight || 1;
  }

  /* The share of the screen that a slide fills. */
  private near(slide: HTMLElement) {
    const { top, bottom } = slide.getBoundingClientRect();
    const screen = this.screen();
    return MathUtils.clamp(Math.min(bottom, screen) / screen - Math.max(0, top) / screen, 0, 1);
  }

  /* Draws one frame. Returns false if there was nothing to draw. */
  private draw(dt: number) {
    const { calm, slides } = this.options;
    const { place } = this;
    const state = openingAt(place);
    /* The bare ring, and everything when there is to be no motion, is drawn again only after a change. */
    const seen = `${place} ${this.shows.filter((show) => show.held).length} ${this.width} ${this.height} ${this.pace.ratio} ${Math.round(window.scrollY)} ${slides.map(({ picked }) => picked?.()).join(" ")}`;
    if ((calm || place === 0) && seen === this.seen) return false;
    this.seen = seen;

    this.shape(place, state.form, dt);
    this.placeRing(place, state, dt);
    this.steady = place >= OPENING_END && window.scrollY === this.scrolled && this.shows.every(({ form }) => form === 0 || form === 1);
    this.scrolled = window.scrollY;
    const out = !this.ring.group.visible;
    if (out && this.empty) return false;
    this.empty = out;
    const { renderer, view } = this;
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, view.width, view.height);
    renderer.clear();
    renderer.render(this.plan, this.above);
    this.burst.group.visible = false;
    for (const show of this.shows) this.drawObject(show, place < OPENING_END, dt);
    if (this.burst.group.visible) {
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, view.width, view.height);
      renderer.render(this.over, this.above);
    }
    if (!this.ready) {
      this.ready = true;
      this.options.onReady();
    }
    return true;
  }

  /* One object gives way before the next takes its place. */
  private shape(place: number, form: number, dt: number) {
    const { calm } = this.options;
    const [first] = this.shows;
    const colliding = place < OPENING_END;
    for (const show of this.shows) {
      const wanted = colliding && show === first ? form : colliding ? 0 : show.picked && show.model !== show.picked() ? 0 : MathUtils.smoothstep(this.near(show.slide), 0.52, 0.97);
      const free = this.shows.every((other) => other === show || other.form < 0.02);
      const most = show.held ? (free ? 1 : show.form) : show === first && colliding && !show.failed ? HOLD : 0;
      const gap = Math.min(most, wanted) - show.form;
      show.form += calm ? gap : MathUtils.clamp(gap, -dt * (colliding ? 2.2 : 5), dt * (colliding ? 1.15 : 3.4));
    }
  }

  private placeRing(place: number, { energy, fill, heat, spread }: ReturnType<typeof openingAt>, dt: number) {
    const { ring, swarm, at, options } = this;
    const screen = this.screen();
    const lens = ringBox(options.beside, options.beside.firstElementChild!, options.lens);
    at.radius = MathUtils.lerp(Math.min(this.width, screen) * BARE, lens.width / 2, spread);
    at.x = MathUtils.lerp(this.width / 2, lens.left + lens.width / 2, spread);
    at.y = MathUtils.lerp(screen / 2, lens.top + lens.height / 2, spread);
    ring.group.visible = at.y + at.radius + BESIDE > 0;
    if (!ring.group.visible) return;
    if (place >= OPENING_END) this.cover(at.x - this.view.width / 2, at.y - this.view.height / 2, this.view.width, this.view.height);
    ring.group.position.set(at.x, -at.y, 0);
    /* The dot goes a fifth of the way round with each main entry. */
    const [{ slide }] = this.shows;
    const gone = Math.max(0, -slide.getBoundingClientRect().top / screen);
    const building = place < IMPACT;
    ring.update(at.radius, gone, (place - IMPACT) * 6, fill, heat, swarm.lap, building ? Math.min(0.8, energy * 1.6) : 0);
    if (options.calm) swarm.mesh.visible = false;
    else {
      /* While the line grows, the beam is as wide as the line. */
      const wide = building ? (at.radius * fill) / 2 : 0;
      swarm.update(at.radius - wide, dt, energy, place < OPENING_END ? this.shows[0].form : 1, Math.max(wide, 6 + 7 * energy ** 3 * (1 - spread)));
    }
  }

  private readonly target = new Vector3();
  private readonly home = new Matrix4();
  private readonly port = new Vector4();

  private drawObject(show: Show, colliding: boolean, dt: number) {
    const { model, held, form } = show;
    const { renderer, camera, options, at, view } = this;
    if (held) held.model.root.visible = false;
    if (form <= 0 || !this.ring.group.visible) {
      show.seen = false;
      return;
    }
    if (held && !show.seen) {
      show.seen = true;
      held.dress.enter?.();
    }

    const side = at.radius * 2 * ROOM;
    const { turn, tilt } = viewOf(model);
    const shot = held?.dress.shot?.(options.calm);
    /* Sways instead of turning round, so that the best side always shows, and turns a little into place. */
    const facing = shot ? shot.turn : turn + (options.calm ? 0 : Math.sin(this.time * 0.4) * 0.22) + (colliding ? 0 : (1 - form) * 0.5);
    const half = held?.model.half.toArray() ?? [0.6, 0.6, 0.6];
    const fit = fitDistance(half, tilt, FOV, 1);
    const distance = shot ? MathUtils.lerp(fit, shot.distance, shot.wide) : fit;
    this.target.set(...(shot?.target ?? [0, 0, 0]));
    camera.position.setFromSphericalCoords(distance, shot?.tilt ?? tilt, facing).add(this.target);
    camera.lookAt(this.target);
    /* As far out as the object allows, or print that lies on a surface flickers. */
    camera.near = shot ? 0.3 : Math.max(0.05, distance - Math.hypot(...half) * 1.6);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    const reveal = colliding ? MathUtils.smoothstep(form, 0.5, 0.94) : form;
    if (held && reveal > 0) {
      held.model.setReveal(reveal);
      const { ratio } = this.pace;
      /* The ring's middle on the canvas, from its bottom left. */
      const [x, y] = [at.x - view.x, view.height - at.y + view.y];
      const port = { x: x * ratio, y: y * ratio, radius: at.radius * ratio };
      held.dress.tick(this.time, dt, { explode: 0, reveal, calm: options.calm, port });
      this.lights.rotation.y = this.scene.environmentRotation.y = facing;
      const [left, bottom] = [x - side / 2, y - side / 2];
      renderer.setViewport(left, bottom, side, side);
      renderer.setScissor(left, bottom, side, side);
      renderer.setScissorTest(true);
      renderer.clearDepth();
      renderer.render(this.scene, camera);
      held.model.root.visible = false;
    }
    if (options.calm || !colliding || form >= 0.999) return;

    /* The full circle bursts from its centre, and what comes out of that becomes the object inside it. */
    if (held) {
      held.model.root.updateWorldMatrix(true, false);
      this.home.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(held.model.root.matrixWorld);
    }
    this.port.set((at.x / this.width) * 2 - 1, 1 - (at.y / this.height) * 2, side / this.width, side / this.height);
    this.burst.update(form, { x: at.x, y: -at.y }, Math.min(this.width, this.height) * 0.75, this.home, this.port, this.pace.ratio);
  }

  dispose() {
    cancelAnimationFrame(this.request);
    this.stop.abort();
    this.watch.disconnect();
    for (const { held } of this.shows) held?.model.dispose();
    for (const item of [this.ring, this.swarm, this.burst, this.kit, this.reflections]) item?.dispose();
    this.renderer.dispose();
    /* Browsers keep only a few of these alive at once. */
    this.renderer.forceContextLoss();
    this.canvas.remove();
  }
}
