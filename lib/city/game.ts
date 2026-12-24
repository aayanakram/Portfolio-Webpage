import {
  BufferAttribute,
  ConeGeometry,
  DoubleSide,
  FogExp2,
  Group,
  type Material,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  NeutralToneMapping,
  Object3D,
  PerspectiveCamera,
  Raycaster,
  Scene,
  type Texture,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { entries } from "../../data/entries.ts";
import { loadModel } from "../accelerator/model.ts";
import { again } from "../again.ts";
import { Pace } from "../accelerator/pace.ts";
import { studioLights, studioReflections } from "../accelerator/studio.ts";
import { TONES } from "../accelerator/tone.ts";
import { Blazer } from "./blazer.ts";
import { Cargo } from "./cargo.ts";
import { type Car, drive, type Input, slices } from "./drive.ts";
import { Exhibit } from "./exhibit.ts";
import { corners, Feed, type Seen } from "./feed.ts";
import { Glance } from "./glance.ts";
import { hill, person, TALL } from "./hill.ts";
import { BLOCK, type Box, buildings, COLUMNS, HILL, line, type Place, places, plots, ROWS, start } from "./map.ts";
import { DECK } from "./sites.ts";
import { CAR, PICKUP, stops } from "./story.ts";
import { FOG, light, NIGHT, town, Trail } from "./town.ts";

export type Phase = "title" | "drive" | "flight" | "end";
export type News = {
  phase: Phase;
  /* The stop that the line leads to. */
  next: number;
  /* The car is there, or in the flight the drone. */
  here: boolean;
  /* Where the camera looks: behind the car, on its way to the object beside it, or at that object. */
  gaze: "road" | "turning" | "object";
  /* The entry whose place the car reached last, until the car leaves it or the drone does. */
  at: string | null;
  /* Where the flight controller is: not fetched yet, on the car or on its way there, on its way into the drone, or in it. */
  cargo: "stand" | "car" | "fitting" | "drone";
  /* The picture is the one from the drone's own camera. */
  feed: boolean;
};

export type GameOptions = {
  calm: boolean;
  light: boolean;
  onNews(news: News): void;
  /* The first models are there, so the story can begin. */
  onReady(): void;
  /* An entry's object was pressed with the right button. */
  onAsk(id: string): void;
  /* The city cannot go on: the browser does not draw it ("view"), or a part of it did not arrive ("files"). */
  onFail(why: "view" | "files"): void;
};

/* How long to wait before asking again for a model that did not arrive, in milliseconds: the car, without which nothing begins, and the objects after it. */
const SOON = [600, 1800];
const PATIENT = [1000, 2000, 4000, 8000, 15000, 15000, 15000];
/* A picture that the browser has taken away and not given back in this time is gone. */
const GONE = 5000;

/* How much the camera sees from its top to its bottom, in degrees. */
const VIEW = 50;
/* How near the car has to be to look at the object. */
const NEAR = 15;
/* How far the camera has turned to it, of 1, when it can be started. */
const SEEN = 0.94;
/* Also anywhere this near to the object, so that the pavement in front of it counts. */
const BESIDE = 24;
/* How far the power reaches from each object, and how fast it gets there, in metres and metres per second. */
const REACH = 105;
const SPREAD = 34;
/* After these stops a district is complete, and the camera rises to show it. */
const COMPLETE = [2, 6, 8];
const RISE = 5;
/* Seconds into the flight: seen from the street, then through the drone's camera, first back at the car, then round to the hill, over to it and round the person. Then from beside them, and up over the city. */
const FLIGHT = { cut: 2.8, turn: 5.2, go: 6.4, there: 15.5, found: 17.2, out: 21.5, back: 24, end: 30 };
/* How high the drone flies over its base, and how far from the person it stays and how far above their feet, in metres. */
const CRUISE = 25;
const KEEP = 6;
const OVER = 4.4;
/* What the drone's camera sees from top to bottom, in degrees. */
const LENS = 56;
/* How large the drone is beside the person, as a share of its size on the deck. */
const TRUE = 0.16;
/* The flight controller is drawn so many metres from its middle to its furthest corner, and is so much smaller in the drone. */
const BOARD = 1.05;
const FITTED = 0.42;
/* How far the mouse turns the view at the edge of the picture, in radians: behind the car, beside an object and in the drone's camera. */
const AROUND = { turn: 1.8, lift: 0.4 };
const ASIDE = { turn: 0.5, lift: 0.26 };
const GIMBAL = { turn: 0.42, lift: 0.22 };
const UP = new Vector3(0, 1, 0);
/* How far away the camera looks at an object from, and at the drone while the flight controller goes in. */
const LOOK = 31;
const CLOSE = 15;

const KEYS: Record<string, [keyof Input, number]> = {
  KeyW: ["go", 1], ArrowUp: ["go", 1], KeyS: ["go", -1], ArrowDown: ["go", -1],
  KeyA: ["turn", -1], ArrowLeft: ["turn", -1], KeyD: ["turn", 1], ArrowRight: ["turn", 1],
};

export class Game {
  readonly canvas = document.createElement("canvas");
  readonly car: Car = { ...start, speed: 0, steer: 0 };
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(VIEW, 1, 0.3, 1200);
  private readonly lights: Group;
  private reflections: Texture;
  private readonly pace: Pace;
  private readonly houses = buildings();
  /* What stops the car. */
  private readonly solids = [...this.houses, ...plots];
  private readonly exhibits = stops.map((stop, i) => new Exhibit(stop.id, stop.model ?? entries.find(({ id }) => id === stop.id)!.model, places[i]));
  /* What the camera must not end up behind: also the large buildings on the plots. */
  private readonly walls = [...this.houses, ...this.exhibits.flatMap(({ site, place }) => site.yard.walls.map((wall) => around(wall, place)))];
  private readonly blazer = new Blazer();
  private readonly trail = new Trail();
  private readonly missing = person();
  private readonly hill = hill();
  private readonly cone = searchlight();
  /* The flight controller, and two of the places where it lies: on its stand, and in the drone. The third is on the roof of the car. */
  private readonly cargo = new Cargo();
  private readonly stand = new Object3D();
  private readonly slot = new Object3D();
  private carried: News["cargo"] = "stand";
  private readonly feed: Feed;
  /* What the drone can recognise. */
  private readonly people: Seen;
  /* The picture comes from the drone. */
  private flying = false;
  private lens = VIEW;
  private readonly keys = new Set<string>();
  /* What a thumb on the screen asks for. */
  readonly touch: Input = { go: 0, turn: 0 };

  private phase: Phase = "title";
  private next = 0;
  private here = false;
  private at: Exhibit | null = null;
  private gaze: News["gaze"] = "road";
  /* The object that the visitor asked to look at, until the car drives on. */
  private looking: Exhibit | null = null;
  /* A key that was held when they asked does not count as driving on. */
  private held = false;
  private time = 0;
  /* Seconds since the last object was started, and since the flight began. */
  private since = Infinity;
  private flown = 0;
  /* 0 the camera follows the car, 1 it looks at the object beside it. */
  private regard = 0;
  private above = 0;
  /* How far the visitor has turned the view by dragging, in radians. */
  private readonly look = { turn: 0, lift: 0 };
  /* And with the mouse alone. */
  private readonly glance = new Glance();
  private readonly eye = new Vector3();
  private readonly aim = new Vector3();
  private heading = 0;
  private settled = false;
  private request = 0;
  private last = 0;
  private lost = false;
  private readonly watch: ResizeObserver;
  private readonly stop = new AbortController();
  private readonly ray = new Raycaster();

  /* Throws if the browser cannot provide a WebGL context. */
  constructor(private readonly host: HTMLElement, private readonly options: GameOptions) {
    this.renderer = new WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.setClearColor(NIGHT);
    this.pace = new Pace(Math.min(window.devicePixelRatio || 1, options.light ? 1.5 : 2));
    const tone = TONES.dark;
    this.scene.fog = new FogExp2(NIGHT, FOG);
    this.scene.environment = this.reflections = studioReflections(this.renderer, tone);
    this.scene.environmentIntensity = tone.reflection;
    this.lights = studioLights(tone);
    this.scene.add(this.lights, town(this.houses), this.trail.mesh, this.blazer.group, ...this.exhibits.map(({ group }) => group), this.hill.group, this.missing.group, this.cone, this.cargo.group);
    const { stand } = this.exhibits[PICKUP].site;
    if (stand) {
      this.stand.position.set(...stand.at);
      this.stand.rotation.x = stand.lean;
      this.stand.scale.setScalar(BOARD);
      this.exhibits[PICKUP].group.add(this.stand);
      this.cargo.lie(this.stand);
    }
    const feet = this.missing.group.position;
    this.people = { name: "person", color: "#ff3838", tall: TALL, middle: feet.clone().setY(feet.y + TALL / 2), corners: corners(feet, 0.95, 2.05, 0.5) };
    /* A new visit begins in the dark, also if the page kept the last one. */
    for (const wave of light.uWave.value) wave.z = 0;
    light.uGlow.value = 0;
    light.uFine.value = 1;
    light.uDrone.value.w = 0;
    this.heading = this.car.heading;

    this.feed = new Feed(host);
    host.prepend(this.canvas, this.feed.canvas);
    this.listen();
    this.watch = new ResizeObserver(() => this.resize());
    this.watch.observe(host);
    this.resize();
    this.request = requestAnimationFrame(this.frame);
    void this.load();
  }

  /* The car first, then the objects in the order in which the line reaches them. */
  private async load() {
    const { options } = this;
    const past = () => this.stop.signal.aborted;
    const fetched = async (model: string, fill: (model: Awaited<ReturnType<typeof loadModel>>) => void, waits = PATIENT) => {
      const made = await again(() => loadModel(model, options.light, TONES.dark), waits, undefined, past);
      if (past()) return made.dispose();
      fill(made);
      await this.renderer.compileAsync(made.root, this.camera, this.scene);
    };
    const extra = stops.map(({ above }) => above);
    const last = this.exhibits.length - 1;
    try {
      await fetched("car", (model) => this.blazer.fill(model), SOON);
      if (past()) return;
      options.onReady();
      for (const [i, exhibit] of this.exhibits.entries()) {
        if (!past()) await fetched(exhibit.model, (model) => exhibit.fill(model));
        const above = extra[i];
        if (above && !past()) await fetched(above, (model) => exhibit.float(model));
        if (i === PICKUP && !past()) await fetched(exhibit.model, (model) => this.cargo.fill(model));
        /* The drone waits for its flight controller, so the place for that is still empty. */
        if (i === last && !past()) exhibit.leave("flight controller", this.slot);
      }
    } catch {
      if (!past()) options.onFail("files");
    }
  }

  /* ---- What the visitor does ---- */

  private listen() {
    const { signal } = this.stop;
    const { canvas } = this;
    window.addEventListener(
      "keydown",
      (event) => {
        if (event.ctrlKey || event.metaKey || event.altKey || this.phase === "title") return;
        const typing = event.target instanceof HTMLElement && event.target.closest("a, button");
        if (KEYS[event.code]) {
          event.preventDefault();
          this.keys.add(event.code);
        } else if (event.code === "KeyE" && !event.repeat) this.act();
        else if (event.code === "KeyR" && !event.repeat) this.recover();
        else if (event.code === "Space" && !typing) event.preventDefault();
      },
      { signal }
    );
    window.addEventListener("keyup", (event) => this.keys.delete(event.code), { signal });
    window.addEventListener("blur", () => this.keys.clear(), { signal });

    /* The view follows the mouse, and dragging turns it all the way round. A press without a drag works the object under it, and with the right button asks about it. */
    let held: { id: number; x: number; y: number; moved: boolean } | null = null;
    canvas.addEventListener("contextmenu", (event) => event.preventDefault(), { signal });
    canvas.addEventListener(
      "pointerdown",
      (event) => {
        if (held) return;
        if (event.button === 2 || (event.button === 0 && event.ctrlKey)) return this.ask(event);
        if (event.button !== 0) return;
        held = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
        canvas.setPointerCapture(event.pointerId);
      },
      { signal }
    );
    canvas.addEventListener(
      "pointermove",
      (event) => {
        if (!held) {
          if (event.pointerType !== "mouse") return;
          const { left, top, width, height } = canvas.getBoundingClientRect();
          this.glance.move(((event.clientX - left) / width) * 2 - 1, 1 - ((event.clientY - top) / height) * 2);
          /* app/city.css draws it: a faint dot, and a ring over what can be clicked. */
          canvas.dataset.pointer = this.phase === "title" ? "" : this.flying ? "none" : this.under(event) ? "ring" : "dot";
          return;
        }
        if (event.pointerId !== held.id) return;
        const [dx, dy] = [event.clientX - held.x, event.clientY - held.y];
        if (!held.moved && Math.hypot(dx, dy) < 6) return;
        if (!held.moved && this.phase !== "flight" && !this.looking) {
          const { x, y } = this.glance.take();
          this.look.turn += x * AROUND.turn;
          this.look.lift = MathUtils.clamp(this.look.lift - y * AROUND.lift, -0.25, 0.9);
        }
        held.moved = true;
        held.x = event.clientX;
        held.y = event.clientY;
        this.look.turn -= dx * 0.005;
        this.look.lift = MathUtils.clamp(this.look.lift + dy * 0.004, -0.25, 0.9);
      },
      { signal }
    );
    const up = (event: PointerEvent) => {
      if (event.pointerId !== held?.id) return;
      const pressed = !held.moved && event.type === "pointerup";
      if (held.moved) this.glance.leave();
      held = null;
      if (!pressed) return;
      /* There is no right button on a touch screen, so a tap asks. */
      if (event.pointerType !== "mouse") return void this.ask(event);
      const found = this.under(event);
      if (found instanceof Exhibit) found.play(this.ray);
    };
    canvas.addEventListener("pointerleave", () => this.glance.leave(), { signal });
    canvas.addEventListener("pointerup", up, { signal });
    canvas.addEventListener("pointercancel", up, { signal });

    /* The browser may take the picture away, when the graphics card is busy elsewhere, and give it back a moment later. */
    let gone = 0;
    canvas.addEventListener(
      "webglcontextlost",
      (event) => {
        event.preventDefault();
        this.lost = true;
        gone = window.setTimeout(() => this.lost && this.options.onFail("view"), GONE);
      },
      { signal }
    );
    canvas.addEventListener(
      "webglcontextrestored",
      () => {
        window.clearTimeout(gone);
        this.scene.environment = this.reflections = studioReflections(this.renderer, TONES.dark);
        this.lost = false;
        this.last = 0;
      },
      { signal }
    );
    signal.addEventListener("abort", () => window.clearTimeout(gone));
  }

  private ask(event: PointerEvent) {
    const found = this.under(event);
    if (found) this.options.onAsk(found instanceof Exhibit ? found.id : CAR);
  }

  /* The object or the car under the pointer, unless a building is in front of it. */
  private under({ clientX, clientY }: PointerEvent): Exhibit | Blazer | null {
    if (this.phase === "title") return null;
    const { left, top, width, height } = this.canvas.getBoundingClientRect();
    this.ray.setFromCamera(new Vector2(((clientX - left) / width) * 2 - 1, 1 - ((clientY - top) / height) * 2), this.camera);
    let best: Exhibit | Blazer | null = null;
    let away = this.wall(this.houses, this.ray.ray.origin, this.ray.ray.direction, 400);
    const car = this.ray.ray.distanceToPoint(this.blazer.group.position.clone().setY(0.8)) < 1.6 ? this.eye.distanceTo(this.blazer.group.position) : Infinity;
    if (car < away) [best, away] = [this.blazer, car];
    for (const exhibit of this.exhibits) {
      const along = exhibit.hit(this.ray);
      if (along !== null && along < away) [best, away] = [exhibit, along];
    }
    return best;
  }

  /* How far one can see in a direction before a building is in the way, up to `most`. */
  private wall(boxes: Box[], { x, y, z }: Vector3, way: Vector3, most: number) {
    let nearest = most;
    for (const box of boxes) {
      let [enter, leave] = [0, nearest];
      const cut = (from: number, step: number, low: number, high: number) => {
        if (Math.abs(step) < 1e-9) {
          if (from < low || from > high) leave = -1;
          return;
        }
        const [a, b] = [(low - from) / step, (high - from) / step];
        enter = Math.max(enter, Math.min(a, b));
        leave = Math.min(leave, Math.max(a, b));
      };
      cut(x, way.x, box.x - box.w / 2, box.x + box.w / 2);
      cut(z, way.z, box.z - box.d / 2, box.z + box.d / 2);
      cut(y, way.y, 0, box.h);
      if (enter < leave) nearest = enter;
    }
    return nearest;
  }

  begin() {
    if (this.phase !== "title") return;
    this.phase = "drive";
    this.report();
  }

  /* First looks at the object beside the car. Then starts it if the line leads to it, or works it again. */
  act() {
    if (this.phase !== "drive" && this.phase !== "end") return;
    const beside = this.exhibits.find((exhibit) => this.beside(exhibit));
    if (!beside?.ready) return;
    if (this.looking !== beside) {
      this.looking = beside;
      this.held = true;
      return;
    }
    /* Not before the camera shows it, or its start would be missed. */
    if (this.gaze !== "object") return;
    const due = this.phase === "drive" && beside === this.exhibits[this.next];
    if (due && stops[this.next].before && this.carried !== "drone") {
      if (this.carried !== "car" || this.cargo.moving) return;
      this.slot.scale.setScalar(FITTED);
      this.cargo.go(this.slot);
      this.carried = "fitting";
      return this.report();
    }
    if (!due) {
      if (beside.running) beside.play(null);
      return;
    }
    if (this.next === PICKUP) {
      if (!this.cargo.ready) return;
      this.blazer.bed.scale.setScalar(BOARD);
      this.cargo.go(this.blazer.bed);
      this.carried = "car";
    }
    beside.start();
    this.since = 0;
    this.next++;
    this.here = false;
    if (this.next === stops.length) {
      this.phase = "flight";
      this.at = this.looking = null;
      this.gaze = "road";
      this.flown = 0;
      this.keys.clear();
    }
    this.report();
  }

  /* Back onto the line, facing the way it goes, for anyone who got stuck. */
  recover() {
    if (this.phase !== "drive") return;
    const { x, z } = this.car;
    let best = 0;
    line.forEach((point, i) => {
      if (Math.hypot(point.x - x, point.z - z) < Math.hypot(line[best].x - x, line[best].z - z)) best = i;
    });
    const from = Math.min(best, line.length - 2);
    const [a, b] = [line[from], line[from + 1]];
    Object.assign(this.car, { x: a.x, z: a.z, heading: Math.atan2(b.x - a.x, -(b.z - a.z)), speed: 0, steer: 0 });
    this.looking = null;
    this.settled = false;
  }

  private beside({ place }: Exhibit) {
    return Math.hypot(this.car.x - place.halt.x, this.car.z - place.halt.z) < NEAR || Math.hypot(this.car.x - place.x, this.car.z - place.z) < BESIDE;
  }

  private report() {
    this.options.onNews({ phase: this.phase, next: this.next, here: this.here, gaze: this.gaze, at: this.at?.id ?? null, cargo: this.carried, feed: this.flying });
  }

  /* ---- Every frame ---- */

  private readonly frame = (now: number) => {
    this.request = requestAnimationFrame(this.frame);
    const passed = this.last && (now - this.last) / 1000;
    this.last = now;
    if (this.lost || document.hidden || passed <= 0) return;
    for (const dt of slices(passed)) this.step(dt);
    this.renderer.render(this.scene, this.camera);
    if (this.pace.frame(passed)) this.resize();
    if (this.pace.spent) light.uFine.value = 0;
  };

  private step(dt: number) {
    const { car, options } = this;
    this.time += dt;
    this.glance.tick(dt);
    this.since += dt;

    const input: Input = { ...this.touch };
    for (const key of this.keys) input[KEYS[key][0]] += KEYS[key][1];
    input.go = MathUtils.clamp(input.go, -1, 1);
    input.turn = MathUtils.clamp(input.turn, -1, 1);
    const driving = this.phase === "drive" || this.phase === "end";
    if (!driving) input.go = input.turn = 0;
    if (!input.go) this.held = false;
    if ((input.go && !this.held) || (this.looking && !this.beside(this.looking))) this.looking = null;
    if (this.looking) {
      input.go = input.turn = 0;
      car.speed *= Math.exp(-3 * dt);
    }
    drive(car, input, this.solids, dt);
    this.blazer.tick(car, input.go < 0 && car.speed > 0, dt, options.calm);
    light.uCar.value.set(car.x, car.z, Math.sin(car.heading), -Math.cos(car.heading));

    const here = this.phase === "drive" && this.beside(this.exhibits[this.next]) && this.exhibits[this.next].ready;
    const at = here ? this.exhibits[this.next] : this.at && this.beside(this.at) ? this.at : null;
    const gaze = !this.looking ? "road" : this.shown === this.looking && this.regard > SEEN ? "object" : "turning";
    if ((here !== this.here || at !== this.at || gaze !== this.gaze) && this.phase !== "flight") {
      this.here = here;
      this.gaze = gaze;
      this.at = at;
      this.report();
    }

    this.blazer.rack.visible = this.carried === "car" || this.carried === "fitting";
    this.cargo.tick(dt, this.carried === "stand" ? 0.75 : 1, options.calm);
    if (this.carried === "fitting" && !this.cargo.moving) {
      this.carried = "drone";
      /* It wakes up. */
      this.exhibits[this.next].start();
      this.report();
    }

    light.uTime.value = options.calm ? 0 : this.time;
    let lit = 0;
    this.exhibits.forEach((exhibit, i) => {
      const wave = light.uWave.value[i];
      const most = this.phase === "flight" || this.phase === "end" ? 260 : REACH;
      if (exhibit.running) wave.z = options.calm ? most : Math.min(most, wave.z + SPREAD * dt);
      lit += exhibit.running ? 1 : 0;
      const away = Math.hypot(exhibit.place.x - this.eye.x, exhibit.place.z - this.eye.z);
      exhibit.mount.visible = away < 230;
      exhibit.tick(this.time, dt, away < 150, i === this.next, options.calm);
    });
    light.uGlow.value += (lit / stops.length - light.uGlow.value) * Math.min(1, dt);
    /* The next piece of the line grows out of the object that was just started. */
    const { uShown, uFrom } = this.trail.uniforms;
    const until = places[Math.min(this.next, places.length - 1)].along;
    uShown.value = options.calm ? until : Math.min(until, uShown.value + 90 * dt);
    uFrom.value = this.next === stops.length ? until + 10 : this.next ? places[this.next - 1].along : 0;

    this.missing.wave(options.calm ? 0 : this.time);
    if (this.phase === "flight") this.fly(dt);
    this.film(dt, input);
  }

  /* The drone leaves its base, crosses the city's edge, finds the person on the hill and stays with them. */
  private fly(dt: number) {
    this.flown += dt;
    const t = this.flown;
    const { calm } = this.options;
    const drone = this.exhibits[this.exhibits.length - 1];
    const { x, z } = drone.place;
    const { group, mount } = drone;
    const { feed, camera, cone, people } = this;

    const go = MathUtils.smootherstep(t, FLIGHT.go, FLIGHT.there);
    /* Round the person, slowly. */
    const turn = calm ? 0 : 0.13 * Math.max(0, t - FLIGHT.there) * MathUtils.smoothstep(t, FLIGHT.there, FLIGHT.there + 2);
    const up = MathUtils.smootherstep(t, 0.4, FLIGHT.go + 0.6);
    const at = new Vector3(MathUtils.lerp(x, HILL.x + Math.sin(turn) * KEEP, go), 0, MathUtils.lerp(z, HILL.z + Math.cos(turn) * KEEP, go));
    at.y = MathUtils.lerp(DECK + CRUISE * up, HILL.height + OVER, MathUtils.smoothstep(go, 0.35, 1)) + (calm ? 0 : 0.12 * Math.sin(t * 1.3) * up);
    const fast = dt > 0 ? at.distanceTo(this.drone) / dt : 0;
    this.drone.copy(at);
    const flying = t >= FLIGHT.cut && t < FLIGHT.out;
    if (flying !== this.flying) {
      this.flying = flying;
      this.canvas.dataset.pointer = flying ? "none" : "dot";
      feed.show(flying);
      this.lens = flying ? LENS : VIEW;
      this.settled = false;
      this.resize();
      this.report();
    }

    /* Its base is turned, so the way there is turned back. */
    mount.position.set(at.x - x, at.y, at.z - z).applyAxisAngle(new Vector3(0, 1, 0), -group.rotation.y);
    mount.scale.setScalar(t < FLIGHT.out ? 1 : TRUE);
    /* A camera does not see the drone that carries it. */
    mount.visible = !flying;
    this.cargo.group.visible = false;
    drone.middle.copy(at);

    /* Its lamp shines where its camera looks, or down at the person. */
    const way = new Vector3();
    if (flying) {
      const { car } = this;
      /* Which way the camera points: back at the car on the street, then north over the city, and more and more at the person. */
      const point = (to: Vector3) => {
        const off = to.clone().sub(at);
        return [Math.atan2(off.x, -off.z), Math.atan2(off.y, Math.hypot(off.x, off.z))];
      };
      const [homeTurn, homeTilt] = point(new Vector3(car.x, 0.8, car.z));
      const [thereTurn, thereTilt] = point(people.middle);
      const round = MathUtils.smootherstep(t, FLIGHT.turn - 0.9, FLIGHT.go + 0.9);
      const lean = MathUtils.smoothstep(go, 0.3, 0.72);
      const heading = this.glance.x * GIMBAL.turn + homeTurn + Math.atan2(Math.sin(thereTurn - homeTurn), Math.cos(thereTurn - homeTurn)) * round;
      const tilt = this.glance.y * GIMBAL.lift + MathUtils.lerp(homeTilt, MathUtils.lerp(-0.34, thereTilt, lean), round);
      /* The wind, and the motors. */
      const shake = (a: number, b: number) => (calm ? 0 : 0.0045 * Math.sin(t * a) + 0.0028 * Math.sin(t * b + 1.7));
      way.set(Math.sin(heading + shake(2.3, 7.1)) * Math.cos(tilt), Math.sin(tilt + shake(3.1, 9.7)), -Math.cos(heading) * Math.cos(tilt));
      camera.position.copy(at);
      camera.lookAt(at.clone().add(way));
      camera.rotateZ(shake(1.7, 5.3) * 2);
      camera.updateMatrixWorld();
      this.eye.copy(at);
      const turned = ((heading * MathUtils.RAD2DEG) % 360 + 360) % 360;
      const seconds = t - FLIGHT.cut;
      const parked = new Vector3(car.x, 0, car.z);
      feed.look(seconds, camera, [people, { name: "car", color: "#ff701f", tall: 4, middle: parked.clone().setY(0.8), corners: corners(parked, 2, 1.65, 4.9, -car.heading) }], calm);
      feed.draw({ seconds, high: at.y - DECK, fast, heading: turned }, calm);
    } else way.copy(people.middle).sub(at).normalize();
    light.uDrone.value.set(at.x, at.y, at.z, t < FLIGHT.cut ? 0 : 1.15 * MathUtils.smoothstep(t, FLIGHT.cut, FLIGHT.cut + 1.5) * (1 - MathUtils.smoothstep(t, FLIGHT.back + 2, FLIGHT.end)));
    light.uDroneWay.value.copy(way).normalize();

    cone.visible = t >= FLIGHT.out;
    if (cone.visible) {
      const long = at.distanceTo(people.middle) + 1;
      cone.position.copy(at);
      cone.quaternion.setFromUnitVectors(new Vector3(0, -1, 0), way);
      cone.scale.set(1, long, 1);
      (cone.material as MeshBasicMaterial).opacity = 0.16 * (1 - MathUtils.smoothstep(t, FLIGHT.back, FLIGHT.end));
    }

    if (t > FLIGHT.found && !this.here) {
      this.here = true;
      this.report();
    }
    if (t < FLIGHT.end) return;
    /* Everything is as it was, with the lights on, and the visitor can go on driving. */
    this.phase = "end";
    this.looking = drone;
    mount.position.set(0, DECK, 0);
    mount.scale.setScalar(1);
    drone.middle.set(x, DECK + 2, z);
    this.cargo.group.visible = true;
    cone.visible = false;
    light.uDrone.value.w = 0;
    this.report();
  }
  /* Where the drone was a moment ago. */
  private readonly drone = new Vector3();

  /* Where the camera is and what it looks at. */
  private film(dt: number, input: Input) {
    /* The drone's camera is where the drone is. */
    if (this.flying) return this.shine();
    const { car, look, eye, aim, camera } = this;
    const wantEye = new Vector3();
    const wantAim = new Vector3();
    let soft = 5;

    if (this.phase === "title") {
      const turn = -0.75 + (this.options.calm ? 0 : 0.1 * Math.sin(this.time * 0.2));
      wantEye.set(car.x + Math.sin(turn) * 9.5, 1.9, car.z - Math.cos(turn) * 9.5);
      /* Beside the words on a wide screen, and above them on a narrow one. */
      const side = camera.aspect > 1 ? -3.1 : 0;
      wantAim.set(car.x - Math.cos(turn) * side, camera.aspect > 1 ? 1.5 : 0.2, car.z - Math.sin(turn) * side);
    } else if (this.phase === "flight") {
      const t = this.flown;
      const { middle, place } = this.exhibits[this.exhibits.length - 1];
      if (t < FLIGHT.out) {
        /* It takes off, seen from across the street. */
        wantEye.set(place.x + place.out.x * 27 + 5, 4.5, place.z + place.out.z * 27);
        wantAim.set(place.x, Math.max(4, middle.y), place.z);
      } else {
        /* From beside the person, then high over the city. */
        const back = MathUtils.smootherstep(t, FLIGHT.back, FLIGHT.end);
        wantEye.set(HILL.x + 9.5, HILL.height + 2.4, HILL.z + 9).lerp(new Vector3((COLUMNS * BLOCK) / 2 - 40, 120, 150), back);
        /* Over the roofs between them. */
        wantEye.y += 55 * Math.sin(Math.PI * back) ** 2 * (1 - back);
        wantAim.set(HILL.x + 0.4, HILL.height + 2.3, HILL.z + 1).lerp(new Vector3((COLUMNS * BLOCK) / 2, 0, (-ROWS * BLOCK) / 2 - 10), back);
      }
      soft = 9;
    } else {
      const moving = Math.abs(car.speed) > 1;
      /* The view turns back behind the car as it drives. */
      if (moving) {
        const back = Math.min(1, dt * 1.4);
        look.turn -= Math.atan2(Math.sin(look.turn), Math.cos(look.turn)) * back;
        look.lift -= look.lift * back;
      }
      this.heading += Math.atan2(Math.sin(car.heading - this.heading), Math.cos(car.heading - this.heading)) * Math.min(1, dt * 3.2);
      const { glance } = this;
      const turn = this.heading + look.turn + glance.x * AROUND.turn;
      const lift = Math.max(0.08, 0.36 + look.lift - glance.y * AROUND.lift);
      const far = 11.5;
      const target = new Vector3(car.x, 1.6, car.z);
      const away = new Vector3(-Math.sin(turn) * Math.cos(lift), Math.sin(lift), Math.cos(turn) * Math.cos(lift));
      wantEye.copy(target).addScaledVector(away, Math.max(2.5, this.wall(this.walls, target, away, far + 1) - 1));
      wantAim.set(car.x + Math.sin(turn) * 7, 1.9 - look.lift * 2 + glance.y * (glance.y > 0 ? 5 : 1), car.z - Math.cos(turn) * 7);

      /* An object is looked at from across the street. The camera goes back when the car drives on. */
      const wanted = this.looking ? 1 : 0;
      this.regard += (wanted - this.regard) * Math.min(1, dt * (wanted ? 2.6 : 3));
      if (this.looking) this.shown = this.looking;
      if (this.shown && this.regard > 0.002) {
        const { place, aim: seen } = this.shown;
        /* A little to one side, or the lamp in the middle of the street would be in the way. */
        const angle = Math.atan2(place.out.x, place.out.z) + 0.2 + look.turn;
        const share = MathUtils.smoothstep(this.regard, 0, 1);
        const fitting = this.phase === "drive" && this.shown === this.exhibits[stops.length - 1] && (this.carried === "fitting" || this.carried === "drone");
        this.close += ((fitting ? 1 : 0) - this.close) * Math.min(1, dt * 1.8);
        const far = MathUtils.lerp(this.shown.site.far ?? LOOK, CLOSE, this.close);
        wantEye.lerp(new Vector3(place.x + Math.sin(angle) * far, 6.4 + look.lift * 18, place.z + Math.cos(angle) * far), share);
        /* The camera stands still there and only turns its head. */
        const way = seen.clone().sub(wantEye);
        way.applyAxisAngle(UP, -glance.x * ASIDE.turn).setY(way.y + Math.hypot(way.x, way.z) * glance.y * ASIDE.lift);
        wantAim.lerp(way.add(wantEye), share);
      }
      /* A district has its lights back. */
      const rising = COMPLETE.includes(this.next - 1) && this.since > 1.6 && this.since < RISE + 1.6 && !input.go && !this.options.calm;
      this.above += ((rising ? 1 : 0) - this.above) * Math.min(1, dt * (rising ? 1.3 : 2.2));
      if (this.above > 0.002 && this.shown) {
        const { place } = this.shown;
        const share = MathUtils.smoothstep(this.above, 0, 1);
        /* Straight up between the houses first. */
        const out = 30 + 26 * share * share;
        wantEye.lerp(new Vector3(place.x + place.out.x * out, 96, place.z + place.out.z * out), share);
        wantAim.lerp(new Vector3(place.x - place.out.x * 20, 0, place.z - place.out.z * 20), share);
      }
    }
    const follow = this.settled ? Math.min(1, dt * soft) : 1;
    /* It starts behind the car at once. */
    this.settled = true;
    eye.lerp(wantEye, follow);
    aim.lerp(wantAim, follow);
    camera.position.copy(eye);
    camera.lookAt(aim);
    camera.updateMatrixWorld();
    this.shine();
  }
  /* How near the camera is to an object that it looks at, 0 to 1. */
  private close = 0;

  /* The light on the objects comes from where the camera is. */
  private shine() {
    this.lights.position.copy(this.camera.position);
    this.lights.quaternion.copy(this.camera.quaternion);
  }
  private shown: Exhibit | null = null;

  private resize() {
    const { clientWidth: width, clientHeight: height } = this.host;
    if (!width || !height) return;
    this.renderer.setPixelRatio(this.pace.ratio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    /* A tall narrow screen sees further up and down, so that it still sees enough to each side. */
    this.camera.fov = MathUtils.clamp(2 * MathUtils.RAD2DEG * Math.atan(Math.tan(this.lens / 2 / MathUtils.RAD2DEG) / Math.min(1, this.camera.aspect)), this.lens, 80);
    this.camera.updateProjectionMatrix();
    if (!this.lost) this.renderer.render(this.scene, this.camera);
  }

  /* For tests: moves the story on without waiting for the screen, and draws one picture. */
  skip(seconds: number) {
    for (let t = 0; t < seconds; t += 1 / 30) this.step(1 / 30);
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    cancelAnimationFrame(this.request);
    this.stop.abort();
    this.watch.disconnect();
    for (const exhibit of this.exhibits) exhibit.dispose();
    this.cargo.dispose();
    this.hill.dispose();
    this.scene.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      node.geometry.dispose();
      for (const material of [node.material].flat() as Material[]) material.dispose();
    });
    this.reflections.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.canvas.remove();
    this.feed.canvas.remove();
  }
}

/* A box on a plot, as it lies in the city. Plots only ever turn by right angles. */
function around({ x, z, w, d, h }: Box, { x: px, z: pz, out }: Place): Box {
  const across = out.x !== 0;
  return { x: px + out.z * x + out.x * z, z: pz - out.x * x + out.z * z, w: across ? d : w, d: across ? w : d, h };
}

/* The light of the drone's lamp in the air. */
function searchlight() {
  const geometry = new ConeGeometry(1.9, 1, 64, 8, true).translate(0, -0.5, 0);
  /* It thins out on its way down. */
  const { position } = geometry.attributes;
  const thin = (y: number) => Math.max(0, 1 + y * 1.12) ** 1.4;
  geometry.setAttribute("color", new BufferAttribute(new Float32Array(Array.from({ length: position.count }, (_, i) => [1, 1, 1, thin(position.getY(i))]).flat()), 4));
  const cone = new Mesh(
    geometry,
    new MeshBasicMaterial({ color: "#dfe8ff", vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide, fog: false })
  );
  cone.visible = false;
  return cone;
}
