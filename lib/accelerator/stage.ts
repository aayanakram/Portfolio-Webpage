import {
  CatmullRomCurve3,
  Color,
  Fog,
  type Group,
  MathUtils,
  NeutralToneMapping,
  Object3D,
  PerspectiveCamera,
  PointLight,
  Scene,
  Vector3,
  WebGLRenderer,
  type Texture,
} from "three";
import { Beams, Collision } from "./beam.ts";
import { dressFor, type Dress } from "./dress/index.ts";
import { VIOLET } from "./materials.ts";
import { loadModel, type ObjectModel } from "./model.ts";
import { Pace } from "./pace.ts";
import { layoutTimeline, sampleTimeline, type Moment, type Span, type Timeline } from "./path.ts";
import { angleAt, headingAt, pointAt, Ring, RING } from "./ring.ts";
import { studioLights, studioReflections } from "./studio.ts";
import { TONES, type Tone } from "./tone.ts";
import { Viewer, type Insets } from "./viewer.ts";

export type StationObject = { model: string; size: number };
export type StageOptions = {
  stations: StationObject[];
  /* Station numbers of the objects that float at the opening. */
  opening: number[];
  /* Reduced motion: still pictures and no travel. */
  calm: boolean;
  /* Phones and other small devices get simpler models, fewer particles and fewer pixels. */
  light: boolean;
  mode: "dark" | "light";
  /* Carries the name of the part under the pointer in the viewer. */
  tag: HTMLElement;
  onReady(): void;
  /* The graphics context was lost, or came back. */
  onLost(lost: boolean): void;
  /* The viewer's object has arrived, with the names of its parts. */
  onParts(id: string, labels: string[]): void;
  /* A model could not be loaded. */
  onFail(id: string): void;
};

type Held = { model: ObjectModel; dress: Dress; turn: number; floated?: number };
type Float = { x: number; y: number; depth: number; size: number };

const FOV = 42;
/* Distance from the camera to an object while it is on show, and the camera's height above the beam. */
const REACH = 4.7;
const RISE = 0.42;
/* Where the opening objects float: place in the view from -1 to 1, depth, and size against half the view's height. */
const WIDE: Float[] = [
  { x: 0.24, y: 0.2, depth: 92, size: 0.5 },
  { x: -0.1, y: 0.64, depth: 122, size: 0.22 },
  { x: 0.5, y: -0.36, depth: 56, size: 0.36 },
  { x: 0.6, y: 0.62, depth: 128, size: 0.24 },
  { x: 0.02, y: -0.42, depth: 60, size: 0.25 },
];
const TALL: Float[] = [
  { x: 0.02, y: 0.42, depth: 92, size: 0.3 },
  { x: -0.58, y: 0.74, depth: 122, size: 0.14 },
  { x: 0.5, y: 0.02, depth: 56, size: 0.19 },
  { x: 0.6, y: 0.76, depth: 128, size: 0.14 },
  { x: -0.5, y: 0.06, depth: 60, size: 0.15 },
];
/* How far the particles gather while their object is still loading. */
const HOLD = 0.4;
/* Which way each opening object faces to begin with. */
const FACING = [0.55, 0.9, 1.25, 0.5, -1.1];

export class Stage {
  readonly canvas: HTMLCanvasElement;
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FOV, 1, 0.05, 420);
  private readonly tone: Tone;
  private readonly fog: Fog;
  private readonly lights: Group;
  private readonly burst = new PointLight(VIOLET, 0, 40, 1.6);
  private readonly ring: Ring;
  private readonly beams: Beams;
  private readonly collision: Collision;
  private readonly viewer: Viewer;
  private reflections: Texture;
  private readonly flightPath: CatmullRomCurve3;
  private readonly aimPath: CatmullRomCurve3;

  private readonly held = new Map<string, Held>();
  private readonly loading = new Map<string, Promise<Held | null>>();
  private readonly failed = new Set<string>();
  private viewing: { id: string; host: HTMLElement } | null = null;
  private timeline: Timeline = { arrive: [], leave: [], screen: 1 };
  private forms: number[];
  private position = 0;
  /* The station that the page has reached. */
  private near = 0;
  private flight = 0;
  private travel = 0;
  private blink = 0;
  private openings: HTMLElement[] = [];
  private readonly pointer = { x: 0, y: 0, easedX: 0, easedY: 0 };
  private width = 1;
  private height = 1;
  private readonly pace: Pace;
  private request = 0;
  private last = 0;
  private time = 0;
  private ready = false;
  private lost = false;
  /* The canvas has no size, as when a live demo has taken its place. */
  private covered = false;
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
    this.pace = new Pace(Math.min(window.devicePixelRatio || 1, options.light ? 1.75 : 2));
    this.reflections = studioReflections(this.renderer, tone);
    this.lights = studioLights(tone);
    this.fog = new Fog(tone.ground, 100, 400);

    this.forms = options.stations.map(() => 0);
    this.ring = new Ring(tone);
    this.beams = new Beams(options.light ? 500 : 1100, tone);
    this.collision = new Collision(options.light ? 2600 : 6500, tone);
    this.scene.fog = this.fog;
    this.scene.background = new Color(tone.ground);
    this.scene.add(this.ring.group, this.beams.group, this.collision.group, this.lights, this.burst);
    this.viewer = new Viewer(this.canvas, options.tag, options.calm);
    this.applyReflections();

    const gate = angleAt(0) - REACH / RING;
    const door = pointAt(gate);
    const along = headingAt(gate);
    const before = (distance: number, out: number, up: number) =>
      door.clone().addScaledVector(along, -distance).addScaledVector(door.clone().normalize(), out).setY(up);
    this.flightPath = new CatmullRomCurve3([new Vector3(4, 40, 124), before(74, 22, 26), before(34, 9, 7), door.clone().setY(RISE)], false, "centripetal");
    this.aimPath = new CatmullRomCurve3([new Vector3(4, 1, 0), pointAt(angleAt(0.35)), pointAt(angleAt(0.1)), pointAt(angleAt(0))], false, "centripetal");

    const { signal } = this.stop;
    window.addEventListener(
      "pointermove",
      (event) => {
        if (event.pointerType !== "mouse") return;
        this.pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
        this.pointer.y = (event.clientY / window.innerHeight) * 2 - 1;
      },
      { signal, passive: true }
    );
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
        this.applyReflections();
        this.lost = false;
        this.seen = "";
        options.onLost(false);
      },
      { signal }
    );
    this.watch = new ResizeObserver(() => this.resize());
    this.settle(host);
    this.request = requestAnimationFrame(this.frame);
  }

  private applyReflections() {
    this.scene.environment = this.viewer.scene.environment = this.reflections;
    this.scene.environmentIntensity = this.tone.reflection.scene;
    this.viewer.scene.environmentIntensity = this.tone.reflection.viewer;
  }

  /* Page positions of the station sections, measured by the page. */
  setStations(spans: Span[], screen: number) {
    this.timeline = layoutTimeline(spans, screen);
  }

  /* Links that sit over the floating objects, one for each entry in `opening`. */
  setOpenings(links: HTMLElement[]) {
    this.openings = links;
  }

  /* ---- Viewer ---- */

  /* Moves the canvas into `host` and shows one object there. */
  async view(id: string, host: HTMLElement) {
    const already = this.held.has(id);
    const known = this.viewing;
    this.viewer.close();
    this.viewing = { id, host };
    this.blink = 0;
    if (known?.host !== host) this.settle(host);
    const held = await this.fetch(id);
    /* The visitor may have closed the viewer or moved on while this loaded. */
    if (!held || this.viewing?.id !== id || this.viewing.host !== host) return;
    held.model.root.removeFromParent();
    this.viewer.open(held.model, held.dress, this.lights, !already || known !== null);
    this.options.onParts(
      id,
      held.model.parts.map((part) => part.label)
    );
    this.free();
  }

  leave() {
    if (!this.viewing) return;
    this.viewer.close();
    this.viewing = null;
    this.seen = "";
    this.scene.add(this.lights);
    this.settle(this.host);
  }

  explode(apart: boolean) {
    this.viewer.explode(apart);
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

  leaveRoom(inset: Insets) {
    this.viewer.leaveRoom(inset);
  }

  /* ---- Canvas and size ---- */

  private settle(host: HTMLElement) {
    this.watch.disconnect();
    host.prepend(this.canvas);
    this.watch.observe(host);
    this.resize();
  }

  private resize() {
    const host = this.canvas.parentElement;
    this.covered = !host?.clientWidth || !host.clientHeight;
    if (!host || this.covered) return;
    this.width = host.clientWidth;
    this.height = host.clientHeight;
    this.renderer.setPixelRatio(this.pace.ratio);
    this.renderer.setSize(this.width, this.height, false);
    this.viewer.resize(this.width, this.height);
    if (this.ready && !this.lost) this.draw();
  }

  /* ---- Objects ---- */

  private fetch(id: string) {
    const held = this.held.get(id);
    if (held) return Promise.resolve(held);
    /* The mode can change while a model loads, which ends this stage. */
    const ended = this.stop.signal;
    let wait = this.loading.get(id);
    if (!wait) {
      wait = loadModel(id, this.options.light, this.tone)
        .then(async (model) => {
          model.setReveal(1);
          if (!ended.aborted) await this.renderer.compileAsync(model.root, this.camera, this.scene);
          model.setReveal(0);
          if (ended.aborted) {
            model.dispose();
            return null;
          }
          const made = { model, dress: dressFor(model), turn: 0 };
          this.held.set(id, made);
          this.failed.delete(id);
          return made;
        })
        .catch(() => {
          if (!ended.aborted) {
            this.failed.add(id);
            this.options.onFail(id);
          }
          return null;
        })
        .finally(() => this.loading.delete(id));
      this.loading.set(id, wait);
    }
    return wait;
  }

  /* Loads what is about to be seen, nearest first and two at a time. */
  private stock(moment: Moment) {
    const { stations, opening } = this.options;
    /* On the way to somewhere else, nothing on the way is worth loading. */
    if (Math.abs(moment.position - this.position) > 1) return;
    const wanted: number[] = [];
    const here = (this.near = Math.max(0, moment.active));
    if (moment.flight < 0.95) wanted.push(...opening);
    if (moment.dim < 1) wanted.push(here);
    if (moment.active >= 0) wanted.push(here + 1, here - 1);
    for (const station of wanted) {
      const id = stations[station]?.model;
      if (!id || this.held.has(id) || this.loading.has(id) || this.failed.has(id)) continue;
      if (this.loading.size >= 2) break;
      void this.fetch(id);
    }
    this.free();
  }

  /* Frees every object that is neither in the viewer, nor at the opening, nor close to where the page is. */
  private free() {
    const { stations, opening } = this.options;
    for (const [id, { model }] of this.held) {
      const station = stations.findIndex((item) => item.model === id);
      if (id === this.viewing?.id || opening.includes(station) || Math.abs(station - this.near) <= 2) continue;
      model.dispose();
      this.held.delete(id);
    }
  }

  /* ---- Frames ---- */

  private readonly frame = (now: number) => {
    this.request = requestAnimationFrame(this.frame);
    const passed = (now - this.last) / 1000;
    this.last = now;
    if (this.lost || this.covered || document.hidden || passed <= 0) return;
    const dt = Math.min(0.1, passed);
    this.time += dt;
    if (this.viewing) {
      this.viewer.tick(this.time, dt, this.lights);
      this.viewer.render(this.renderer);
    } else if (!this.step(dt)) return;
    if (this.pace.frame(passed)) this.resize();
  };

  private draw() {
    if (this.viewing) this.viewer.render(this.renderer);
    else this.renderer.render(this.scene, this.camera);
  }

  /* Advances the scroll scene. Returns false if there was nothing to draw. */
  private step(dt: number) {
    const { calm } = this.options;
    const moment = sampleTimeline(this.timeline, window.scrollY);
    this.stock(moment);
    if (moment.dim >= 1) {
      this.host.style.opacity = "0";
      return false;
    }
    /* Without motion there is nothing to redraw until the page moves, changes size, or an object arrives. */
    if (calm) {
      const seen = `${window.scrollY} ${this.width} ${this.height} ${this.pace.ratio} ${[...this.held.keys()]}`;
      if (seen === this.seen) return false;
      this.seen = seen;
    }

    this.follow(moment, dt, calm);
    this.host.style.opacity = String((1 - moment.dim) * (1 - this.blink));
    this.placeCamera();
    this.placeObjects(moment, dt);
    this.renderer.render(this.scene, this.camera);
    this.placeLinks();
    if (!this.ready && this.held.size) {
      this.ready = true;
      this.options.onReady();
    }
    return true;
  }

  private follow(moment: Moment, dt: number, calm: boolean) {
    const ease = calm ? 1 : 1 - Math.exp(-dt * 7);
    if (calm) moment = { ...moment, position: Math.max(0, moment.active), flight: moment.active < 0 ? 0 : 1, forms: moment.forms.map((_, i) => (i === moment.active ? 1 : 0)) };
    const before = this.position;
    /* After a jump, cut to just short of the station instead of racing past the ones between, and fade in there. */
    if (Math.abs(moment.position - this.position) > 1.4) {
      this.position = moment.position + Math.sign(this.position - moment.position) * 0.5;
      this.flight = moment.flight;
      this.forms = this.forms.map(() => 0);
      this.blink = calm ? 0 : 1;
    }
    this.position += (moment.position - this.position) * ease;
    this.flight += (moment.flight - this.flight) * ease;
    if (Math.abs(moment.position - this.position) < 1e-4) this.position = moment.position;
    if (Math.abs(moment.flight - this.flight) < 1e-4) this.flight = moment.flight;
    this.forms = this.forms.map((form, i) => {
      const { model } = this.options.stations[i];
      const most = this.held.has(model) ? 1 : this.failed.has(model) ? 0 : HOLD;
      return form + MathUtils.clamp(Math.min(most, moment.forms[i]) - form, calm ? -1 : -dt * 1.8, calm ? 1 : dt * 0.95);
    });

    const step = angleAt(1) - angleAt(0);
    const speed = calm ? 0 : Math.abs(((this.position - before) * step * RING) / dt);
    this.travel += calm ? 0 : dt * (13 + speed * 1.4);
    this.blink = Math.max(0, this.blink - dt * 1.6);
    this.pointer.easedX += (this.pointer.x - this.pointer.easedX) * Math.min(1, dt * 3);
    this.pointer.easedY += (this.pointer.y - this.pointer.easedY) * Math.min(1, dt * 3);
    this.speed = speed;
  }
  private speed = 0;
  private seen = "";

  private readonly eye = new Vector3();
  private readonly aim = new Vector3();
  private readonly side = new Vector3();

  private placeCamera() {
    const { camera, eye, aim, flight } = this;
    const angle = angleAt(this.position);
    if (flight >= 1) {
      pointAt(angle - REACH / RING, eye).setY(RISE);
      pointAt(angle, aim);
    } else {
      this.flightPath.getPoint(flight, eye);
      this.aimPath.getPoint(flight, aim);
    }
    camera.position.copy(eye);
    camera.up.set(0, 1, 0);
    camera.lookAt(aim);
    if (!this.options.calm) {
      const lean = MathUtils.lerp(5, 0.22, Math.min(1, flight * 1.4));
      this.side.setFromMatrixColumn(camera.matrixWorld.makeRotationFromQuaternion(camera.quaternion), 0);
      camera.position.addScaledVector(this.side, this.pointer.easedX * lean);
      camera.position.y -= this.pointer.easedY * lean * 0.6;
      camera.lookAt(aim);
    }

    const inside = MathUtils.smoothstep(flight, 0.55, 1);
    const wide = this.width / this.height > 1;
    /* Beside the text on wide screens, above it on tall ones. */
    const shiftX = wide ? MathUtils.lerp(-0.1, -0.17, inside) : 0;
    const shiftY = wide ? 0 : 0.19 * inside;
    camera.fov = wide ? FOV : FOV * MathUtils.lerp(1, 1.18, inside);
    camera.aspect = this.width / this.height;
    camera.near = MathUtils.lerp(2, 0.08, inside);
    camera.setViewOffset(this.width, this.height, shiftX * this.width, shiftY * this.height, this.width, this.height);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    this.fog.near = MathUtils.lerp(70, 6, inside);
    this.fog.far = MathUtils.lerp(270, 46, inside);
    this.ring.near.value = MathUtils.lerp(9, 1.3, inside);
    const facing = Math.atan2(camera.position.x - aim.x, camera.position.z - aim.z);
    this.lights.position.copy(aim);
    this.lights.rotation.y = facing;
    this.scene.environmentRotation.y = facing;

    /* Clear the beam away from the object on show, and thicken it with speed. */
    const settled = Math.max(...this.forms);
    this.ring.level.value = MathUtils.lerp(0.95, MathUtils.lerp(1, 0.5, settled), inside);
    this.beams.update(this.travel, this.speed, MathUtils.lerp(1, 0.75, inside), aim, inside * settled, MathUtils.lerp(330, 60, inside));
  }

  private readonly spot = new Vector3();

  private placeObjects(moment: Moment, dt: number) {
    const { stations, opening, calm } = this.options;
    const floats = this.width / this.height > 1 ? WIDE : TALL;
    const shown = 1 - MathUtils.smoothstep(this.flight, 0.06, 0.42);
    /* On a narrow phone, objects shrink to the width of the view. */
    const room = Math.tan((this.camera.fov * Math.PI) / 360) * REACH * (this.width / this.height) * 1.02;
    let busy = -1;

    for (const [id, held] of this.held) {
      const { model } = held;
      const station = stations.findIndex((item) => item.model === id);
      const slot = opening.indexOf(station);
      const { root } = model;
      held.turn += calm ? 0 : dt * 0.22;
      let reveal: number;
      if (slot >= 0 && this.flight < 0.45) {
        const { x, y, depth, size } = floats[slot];
        const half = Math.tan((FOV * Math.PI) / 360) * depth;
        held.floated = Math.min(1, (held.floated ?? 0) + (calm ? 1 : dt / 1.5));
        reveal = held.floated * shown;
        this.anchor(x * half * (this.width / this.height), y * half, depth, this.spot);
        root.position.copy(this.spot);
        root.position.y += calm ? 0 : Math.sin(this.time * 0.55 + slot * 1.7) * half * 0.022;
        root.scale.setScalar(half * size);
        root.rotation.set(0.42, FACING[slot] + held.turn, 0);
      } else {
        const form = this.forms[station];
        reveal = MathUtils.smoothstep(form, 0.5, 0.94);
        /* Every object arrives showing its best side. */
        if (reveal === 0) held.turn = calm ? 0 : -0.35;
        const angle = angleAt(station);
        pointAt(angle, root.position);
        root.scale.setScalar(Math.min(stations[station].size, room));
        /* Face the arriving camera, tipped forward to show the top. */
        this.turner.rotation.set(0.36, 0.62 + held.turn, 0, "XYZ");
        root.quaternion.setFromAxisAngle(this.up, Math.atan2(-headingAt(angle, this.spot).x, -this.spot.z)).multiply(this.turner.quaternion);
        if (form > 0.001 && form < 0.999) busy = station;
      }
      if (root.parent !== this.scene) this.scene.add(root);
      model.setReveal(reveal);
      if (reveal > 0) held.dress.tick(this.time, dt, { explode: 0, reveal, calm });
    }

    if (busy < 0) busy = this.forms.findIndex((form) => form > 0.001 && form < 0.999);
    const form = busy < 0 ? 0 : this.forms[busy];
    const leaving = busy >= 0 && window.scrollY > this.timeline.leave[busy];
    const pixels = (this.height * this.pace.ratio) / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    this.collision.update(Math.max(0, busy), this.held.get(stations[Math.max(0, busy)]?.model)?.model ?? null, calm ? 0 : form, leaving, pixels);

    const lit = Math.max(0, moment.active);
    pointAt(angleAt(busy < 0 ? lit : busy), this.burst.position).y = 0.4;
    const flash = leaving ? 0 : MathUtils.smoothstep(form, 0, 0.08) * (1 - MathUtils.smoothstep(form, 0.12, 0.7));
    this.burst.intensity = flash * this.tone.flash;
  }

  private readonly up = new Vector3(0, 1, 0);
  private readonly turner = new Object3D();
  private readonly fixed = new PerspectiveCamera(FOV, 1);

  /* A point fixed in the opening view, so that the camera drifts past the objects instead of carrying them along. */
  private anchor(x: number, y: number, depth: number, out: Vector3) {
    const { fixed } = this;
    this.flightPath.getPoint(0, fixed.position);
    fixed.lookAt(this.aimPath.getPoint(0, out));
    fixed.updateMatrixWorld();
    return fixed.localToWorld(out.set(x, y, -depth));
  }

  /* Keeps the opening links over their objects. */
  private placeLinks() {
    const shown = this.flight < 0.12;
    this.openings.forEach((link, slot) => {
      const held = this.held.get(this.options.stations[this.options.opening[slot]].model);
      const visible = shown && held !== undefined;
      if (link.hidden === visible) link.hidden = !visible;
      if (!visible) return;
      const { root } = held.model;
      const depth = this.spot.copy(root.position).applyMatrix4(this.camera.matrixWorldInverse).z;
      this.spot.copy(root.position).project(this.camera);
      const size = ((root.scale.x * 1.7) / (-depth * Math.tan((this.camera.fov * Math.PI) / 360))) * (this.height / 2);
      const x = ((this.spot.x + 1) / 2) * this.width - size / 2;
      const y = ((1 - this.spot.y) / 2) * this.height - size / 2;
      link.style.width = link.style.height = `${Math.round(size)}px`;
      link.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    });
  }

  dispose() {
    cancelAnimationFrame(this.request);
    this.stop.abort();
    this.watch.disconnect();
    this.viewer.dispose();
    this.viewing = null;
    for (const { model } of this.held.values()) model.dispose();
    this.held.clear();
    this.ring.dispose();
    this.beams.dispose();
    this.collision.dispose();
    this.reflections.dispose();
    this.renderer.dispose();
    /* Browsers keep only a few of these alive at once. */
    this.renderer.forceContextLoss();
    this.canvas.remove();
  }
}
