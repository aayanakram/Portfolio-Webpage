import {
  CircleGeometry,
  Color,
  type Group,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  NeutralToneMapping,
  OrthographicCamera,
  PerspectiveCamera,
  Scene,
  Vector4,
  WebGLRenderer,
  type Texture,
} from "three";
import { Burst, BurstKit } from "./burst.ts";
import { dressFor, type Dress } from "./dress/index.ts";
import { fitDistance } from "./explode.ts";
import { loadModel, type ObjectModel } from "./model.ts";
import { OPENING_STEPS, openingAt } from "./opening.ts";
import { Pace } from "./pace.ts";
import { PITCH, Ring } from "./ring.ts";
import { studioLights, studioReflections } from "./studio.ts";
import { Swarm } from "./swarm.ts";
import { TONES, type Tone } from "./tone.ts";
import { ellipse, oval, Track } from "./track.ts";
import { viewOf } from "./views.ts";

export type StageOptions = {
  /* The opening's section. Its first child stays in view while the section scrolls past. */
  opening: HTMLElement;
  /* Boxes on the page that give the bare ring, the ring that joins the main entries, and the line that joins the others their place and size. */
  bare: HTMLElement;
  orbit: HTMLElement;
  line: HTMLElement;
  /* The circles, in order, main entries first. */
  ports: { model: string; main: boolean; element: HTMLElement }[];
  /* Reduced motion: only the bare ring and the finished page, with nothing moving. */
  calm: boolean;
  /* Phones and other small devices get fewer particles and pixels. */
  light: boolean;
  mode: "dark" | "light";
  onReady(): void;
  /* The graphics context was lost, or came back. */
  onLost(lost: boolean): void;
  /* A model could not be loaded. */
  onFail(model: string): void;
};

type Port = {
  model: string;
  main: boolean;
  element: HTMLElement;
  /* 0 empty to 1 solid, on the way through the collision. */
  form: number;
  /* Set once the circle has been on screen, from when its object may form. */
  met: boolean;
  held: { model: ObjectModel; dress: Dress } | null;
  failed: boolean;
  asked: boolean;
  burst: Burst;
  disc: Mesh<CircleGeometry, MeshBasicMaterial>;
  /* Middle and width on the screen in pixels, and whether any of it shows. */
  x: number;
  y: number;
  width: number;
  shows: boolean;
};

/* Share of the bare ring's box that the ring's middle line takes up. The still picture is drawn the same way. */
export const BARE = 0.86;
const FOV = 24;
/* The square an object is drawn in, against the width of its circle. */
const ROOM = 1.16;
/* How far a collision goes while its object is still loading. */
const HOLD = 0.3;
/* A multiple of five, so that every stretch between two detectors is the same. */
const MAGNETS = 40;

/*
 * Everything 3D on the page itself: the ring from above, the particles in it,
 * the collision, and the objects in their circles. The page's own layout says
 * where everything goes, so the picture always lines up with the words.
 */
export class Stage {
  readonly canvas: HTMLCanvasElement;
  private readonly renderer: WebGLRenderer;
  private readonly tone: Tone;
  private reflections: Texture;

  /* The view from above, one unit to a pixel. */
  private readonly plan = new Scene();
  private readonly over = new Scene();
  private readonly above = new OrthographicCamera(-1, 1, 1, -1, 1, 4000);
  private readonly ring: Ring;
  private readonly rest: Ring;
  private readonly swarm: Swarm;
  private readonly drift: Swarm;
  private readonly track = new Track();
  private readonly line = new Track();
  private laid = "";
  private lined = "";

  /* The objects, each drawn into its own circle. */
  private readonly show = new Scene();
  private readonly camera = new PerspectiveCamera(FOV, 1, 0.05, 60);
  private readonly lights: Group;
  private readonly kits: { main: BurstKit; other: BurstKit };
  private readonly disc = new CircleGeometry(1, 72);
  private readonly ports: Port[];

  private width = 1;
  private height = 1;
  private loading = 0;
  private readonly pace: Pace;
  private request = 0;
  private last = 0;
  private time = 0;
  private ready = false;
  private lost = false;
  private paused = false;
  private seen = "";
  private readonly watch: ResizeObserver;
  private readonly stop = new AbortController();

  /* Throws if the browser cannot provide a WebGL context. */
  constructor(
    private readonly host: HTMLElement,
    private readonly options: StageOptions
  ) {
    const tone = (this.tone = TONES[options.mode]);
    this.canvas = document.createElement("canvas");
    this.renderer = new WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.setClearColor(tone.ground);
    this.renderer.autoClear = false;
    this.pace = new Pace(Math.min(window.devicePixelRatio || 1, options.light ? 1.75 : 2));

    this.above.position.z = 2000;
    this.ring = new Ring(tone, MAGNETS, 5);
    this.swarm = new Swarm(options.light ? 620 : 1500, tone);
    this.drift = new Swarm(Math.round(1100), tone);
    const others = options.ports.filter((port) => !port.main).length;
    /* As thick as the ring above it. */
    const box = options.line.getBoundingClientRect();
    const orbit = options.orbit.getBoundingClientRect();
    this.line.lay(oval(box.width / 2, box.height / 2));
    this.track.lay(ellipse(orbit.width / 2, orbit.height / 2));
    this.rest = new Ring(tone, MathUtils.clamp(Math.round(this.line.length / (this.ring.scaleOn(this.track) * PITCH)), 16, 90), others);
    this.ring.group.add(this.swarm.mesh);
    this.rest.group.add(this.drift.mesh);
    this.plan.add(this.ring.group, this.rest.group, studioLights(tone));

    this.lights = studioLights(tone);
    this.show.add(this.lights);
    this.kits = { main: new BurstKit(options.light ? 700 : 1500, tone), other: new BurstKit(options.light ? 260 : 520, tone) };
    this.ports = options.ports.map(({ model, main, element }) => {
      const burst = new Burst(main ? this.kits.main : this.kits.other, !main);
      const disc = new Mesh(this.disc, new MeshBasicMaterial({ color: new Color(tone.disc), transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
      disc.renderOrder = 8;
      disc.visible = false;
      this.over.add(burst.group);
      this.plan.add(disc);
      return { model, main, element, form: 0, met: false, held: null, failed: false, asked: false, burst, disc, x: 0, y: 0, width: 0, shows: false };
    });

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

  private reflect() {
    this.plan.environment = this.show.environment = this.reflections;
    this.plan.environmentIntensity = 1;
    this.show.environmentIntensity = this.tone.reflection.viewer;
  }

  /* While the window with one entry is open, the page behind it stays as it is. */
  pause(paused: boolean) {
    this.paused = paused;
    this.seen = "";
  }

  private resize() {
    this.width = this.host.clientWidth;
    this.height = this.host.clientHeight;
    if (!this.width || !this.height) return;
    this.renderer.setPixelRatio(this.pace.ratio);
    this.renderer.setSize(this.width, this.height, false);
    Object.assign(this.above, { left: 0, right: this.width, top: 0, bottom: -this.height });
    this.above.updateProjectionMatrix();
    this.seen = "";
    if (this.ready && !this.lost) this.draw(0);
  }

  /* ---- Objects ---- */

  /* Loads the main entries first, then the others in order, two at a time. */
  private stock() {
    const next = this.ports.find((port) => !port.held && !port.failed && !port.asked);
    if (!next || this.loading >= 2 || !this.ready) return;
    this.loading++;
    next.asked = true;
    const ended = this.stop.signal;
    loadModel(next.model, true, this.tone)
      .then(async (model) => {
        model.setReveal(1);
        if (!ended.aborted) await this.renderer.compileAsync(model.root, this.camera, this.show);
        model.setReveal(0);
        if (ended.aborted) return model.dispose();
        next.held = { model, dress: dressFor(model, "small") };
        next.burst.aim(model);
        this.show.add(model.root);
        this.seen = "";
      })
      .catch(() => {
        if (ended.aborted) return;
        next.failed = true;
        this.options.onFail(next.model);
      })
      .finally(() => this.loading--);
  }

  /* ---- Frames ---- */

  private readonly frame = (now: number) => {
    this.request = requestAnimationFrame(this.frame);
    const passed = (now - this.last) / 1000;
    this.last = now;
    if (this.lost || this.paused || document.hidden || passed <= 0) return;
    const dt = Math.min(0.1, passed);
    this.time += dt;
    this.stock();
    if (!this.draw(dt)) return;
    if (this.pace.frame(passed)) this.resize();
  };

  /* How far the opening has got, from the page's scroll position. */
  private place() {
    const { opening, calm } = this.options;
    const box = opening.getBoundingClientRect();
    const screen = opening.firstElementChild!.clientHeight || 1;
    const way = Math.max(1, box.height - screen);
    const place = MathUtils.clamp(-box.top / way, 0, 1) * OPENING_STEPS;
    return calm ? (place > OPENING_STEPS / 2 ? OPENING_STEPS : 0) : place;
  }

  /* Draws one frame. Returns false if nothing has changed since the last one. */
  private draw(dt: number) {
    const { calm } = this.options;
    const place = this.place();
    const state = openingAt(place);
    this.look();
    /* The bare ring, and everything when there is to be no motion, is drawn again only after a change. */
    const loaded = this.ports.filter((port) => port.held).length;
    const seen = `${place} ${loaded} ${this.width} ${this.height} ${this.pace.ratio} ${this.ports[0].x} ${this.ports[0].y} ${Math.round(window.scrollY)}`;
    if ((calm || place === 0) && seen === this.seen) return false;
    this.seen = seen;

    this.shape(state.form, dt);
    const { renderer } = this;
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, this.width, this.height);
    renderer.clear();
    this.placeRing(state, dt);
    this.placeLine(dt);
    this.placeDiscs();
    renderer.render(this.plan, this.above);
    for (const port of this.ports) this.drawObject(port, state.spread, dt);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, this.width, this.height);
    if (this.ports.some((port) => port.burst.group.visible)) renderer.render(this.over, this.above);
    if (!this.ready) {
      this.ready = true;
      this.options.onReady();
    }
    return true;
  }

  /* Reads where the page has the circles now. */
  private look() {
    for (const port of this.ports) {
      const box = port.element.getBoundingClientRect();
      port.x = box.left + box.width / 2;
      port.y = box.top + box.height / 2;
      port.width = box.width;
      port.shows = box.width > 0 && box.bottom > -40 && box.top < this.height + 40;
    }
  }

  private shape(form: number, dt: number) {
    const { calm } = this.options;
    let turn = 0;
    for (const port of this.ports) {
      if (!port.main && port.shows && port.y < window.innerHeight * 0.94) port.met = true;
      let wanted = port.main ? form : port.met ? 1 : 0;
      /* The others form one after another. */
      if (!port.main && wanted && port.form === 0 && turn++ > 0 && !calm) wanted = Math.min(1, dt * 0.2);
      const most = port.held ? 1 : port.failed ? 0 : port.main ? HOLD : 0;
      const gap = Math.min(most, wanted) - port.form;
      port.form += calm ? gap : MathUtils.clamp(gap, -dt * 2.2, dt * (port.main ? 1.15 : 0.9));
    }
  }

  private placeRing({ energy, spread }: ReturnType<typeof openingAt>, dt: number) {
    const { ring, swarm, track, options } = this;
    const bare = options.bare.getBoundingClientRect();
    const orbit = options.orbit.getBoundingClientRect();
    const radius = (bare.width / 2) * BARE;
    const half = [MathUtils.lerp(radius, orbit.width / 2, spread), MathUtils.lerp(radius, orbit.height / 2, spread)];
    const middle = [
      MathUtils.lerp(bare.left + bare.width / 2, orbit.left + orbit.width / 2, spread),
      MathUtils.lerp(bare.top + bare.height / 2, orbit.top + orbit.height / 2, spread),
    ];
    ring.group.visible = middle[1] + half[1] + 60 > 0;
    if (!ring.group.visible) return;
    const laid = half.map((size) => size.toFixed(1)).join(" ");
    if (laid !== this.laid) {
      this.laid = laid;
      track.lay(ellipse(half[0], half[1]));
      ring.lay(
        track,
        [0, 1, 2, 3, 4].map((i) => track.shareOf(i / 5))
      );
    }
    ring.group.position.set(middle[0], -middle[1], 0);
    ring.level.value = MathUtils.lerp(1, 0.55, spread);
    const after = Math.max(...this.ports.map((port) => (port.main ? port.form : 0)));
    if (options.calm) swarm.mesh.visible = false;
    else swarm.update(track, dt, energy, after, ring.scaleOn(track) * 1.15);
  }

  private placeLine(dt: number) {
    const { rest, line, options } = this;
    const box = options.line.getBoundingClientRect();
    rest.group.visible = box.bottom > -60 && box.top < this.height + 60;
    if (!rest.group.visible) return;
    const middle = [box.left + box.width / 2, box.top + box.height / 2];
    const ports = this.ports.filter((port) => !port.main);
    const lined = `${box.width.toFixed(1)} ${box.height.toFixed(1)} ${ports.map((port) => `${Math.round(port.x - middle[0])},${Math.round(port.y - middle[1])}`)}`;
    if (lined !== this.lined) {
      this.lined = lined;
      line.lay(oval(box.width / 2, box.height / 2));
      rest.lay(
        line,
        ports.map((port) => line.nearest(port.x - middle[0], port.y - middle[1]))
      );
    }
    rest.group.position.set(middle[0], -middle[1], 0);
    rest.level.value = 0.55;
    if (options.calm) this.drift.mesh.visible = false;
    else this.drift.update(line, dt, 1, 1, rest.scaleOn(line) * 1.15);
  }

  private placeDiscs() {
    for (const { disc, form, main, shows, x, y, width } of this.ports) {
      const grown = main ? MathUtils.smoothstep(form, 0.3, 0.72) : MathUtils.smoothstep(form, 0, 0.3);
      disc.visible = shows && grown > 0;
      disc.position.set(x, -y, 30);
      disc.scale.setScalar((width / 2) * (0.6 + 0.4 * grown));
      disc.material.opacity = grown;
    }
  }

  private readonly home = new Matrix4();
  private readonly port = new Vector4();

  private drawObject(port: Port, spread: number, dt: number) {
    const { renderer, camera, options } = this;
    const { held, form, burst } = port;
    burst.group.visible = false;
    if (held) held.model.root.visible = false;
    if (!port.shows || form <= 0 || (!held && !port.main)) return;

    const side = port.width * ROOM;
    const { turn, tilt } = viewOf(port.model);
    /* Sways instead of turning round, so that the best side always shows. */
    const facing = turn + (options.calm ? 0 : Math.sin(this.time * 0.42 + port.x * 0.01) * 0.26);
    const half = held?.model.half.toArray() ?? [0.6, 0.6, 0.6];
    camera.position.setFromSphericalCoords(fitDistance(half, tilt, FOV, 1), tilt, facing);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();

    const reveal = MathUtils.smoothstep(form, 0.5, 0.94);
    if (held && reveal > 0) {
      held.model.setReveal(reveal);
      held.dress.tick(this.time, dt, { explode: 0, reveal, calm: options.calm });
      this.lights.rotation.y = this.show.environmentRotation.y = facing;
      const [left, bottom] = [port.x - side / 2, this.height - port.y - side / 2];
      renderer.setViewport(left, bottom, side, side);
      renderer.setScissor(left, bottom, side, side);
      renderer.setScissorTest(true);
      renderer.clearDepth();
      renderer.render(this.show, camera);
      held.model.root.visible = false;
    }
    if (options.calm || form >= 0.999) return;

    /* The collision begins where the detector is, and that place moves with the ring to the circle. */
    if (held) {
      held.model.root.updateWorldMatrix(true, false);
      this.home.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(held.model.root.matrixWorld);
    }
    let centre = { x: port.x, y: -port.y };
    if (port.main) {
      const index = this.ports.indexOf(port);
      const spot = this.track.at(this.track.shareOf(index / 5));
      const { position } = this.ring.group;
      centre = { x: MathUtils.lerp(position.x + spot.x, port.x, spread), y: MathUtils.lerp(position.y - spot.y, -port.y, spread) };
    }
    this.port.set((port.x / this.width) * 2 - 1, 1 - (port.y / this.height) * 2, side / this.width, side / this.height);
    burst.update(form, centre, port.main ? Math.min(this.width, this.height) * 0.62 : port.width * 0.8, this.home, this.port, this.pace.ratio);
  }

  dispose() {
    cancelAnimationFrame(this.request);
    this.stop.abort();
    this.watch.disconnect();
    for (const { held, burst, disc } of this.ports) {
      held?.model.dispose();
      burst.dispose();
      disc.material.dispose();
    }
    for (const item of [this.ring, this.rest, this.swarm, this.drift, this.kits.main, this.kits.other, this.disc, this.reflections]) item.dispose();
    this.renderer.dispose();
    /* Browsers keep only a few of these alive at once. */
    this.renderer.forceContextLoss();
    this.canvas.remove();
  }
}
