import {
  BufferGeometry,
  ConeGeometry,
  DoubleSide,
  FogExp2,
  Group,
  LineBasicMaterial,
  LineLoop,
  type Material,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  NeutralToneMapping,
  PerspectiveCamera,
  Raycaster,
  Scene,
  type Texture,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { entries } from "../../data/entries.ts";
import { AMBER } from "../accelerator/materials.ts";
import { loadModel } from "../accelerator/model.ts";
import { again } from "../again.ts";
import { Pace } from "../accelerator/pace.ts";
import { studioLights, studioReflections } from "../accelerator/studio.ts";
import { TONES } from "../accelerator/tone.ts";
import { Blazer } from "./blazer.ts";
import { type Car, drive, type Input, slices } from "./drive.ts";
import { Exhibit } from "./exhibit.ts";
import { BLOCK, type Box, buildings, COLUMNS, HILL, line, type Place, places, plots, ROWS, start } from "./map.ts";
import { DECK } from "./sites.ts";
import { CAR, stops } from "./story.ts";
import { FOG, light, NIGHT, person, town, Trail } from "./town.ts";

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
/* Seconds: the flight to the hill, finding the person, and the view of the city before the end. */
const FLIGHT = { lift: 2.6, there: 11, found: 13.5, back: 16.5, end: 22 };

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
  private readonly search: { cone: Mesh; frame: LineLoop; dispose(): void };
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
    this.scene.add(this.lights, town(this.houses), this.trail.mesh, this.blazer.group, ...this.exhibits.map(({ group }) => group), this.missing.group);
    this.search = searchlight();
    this.scene.add(this.search.cone, this.search.frame);
    /* A new visit begins in the dark, also if the page kept the last one. */
    for (const wave of light.uWave.value) wave.z = 0;
    light.uGlow.value = 0;
    light.uFine.value = 1;
    this.heading = this.car.heading;

    host.prepend(this.canvas);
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
    try {
      await fetched("car", (model) => this.blazer.fill(model), SOON);
      if (past()) return;
      options.onReady();
      for (const [i, exhibit] of this.exhibits.entries()) {
        if (!past()) await fetched(exhibit.model, (model) => exhibit.fill(model));
        const above = extra[i];
        if (above && !past()) await fetched(above, (model) => exhibit.float(model));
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

    /* Dragging turns the view. A press without a drag works the object under it, and with the right button asks about it. */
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
          if (event.pointerType === "mouse") canvas.style.cursor = this.under(event) ? "pointer" : "";
          return;
        }
        if (event.pointerId !== held.id) return;
        const [dx, dy] = [event.clientX - held.x, event.clientY - held.y];
        if (!held.moved && Math.hypot(dx, dy) < 6) return;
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
      held = null;
      if (!pressed) return;
      /* There is no right button on a touch screen, so a tap asks. */
      if (event.pointerType !== "mouse") return void this.ask(event);
      const found = this.under(event);
      if (found instanceof Exhibit) found.play(this.ray);
    };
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
    if (beside.running) return beside.play(null);
    if (this.phase === "end" || beside !== this.exhibits[this.next]) return;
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
    this.options.onNews({ phase: this.phase, next: this.next, here: this.here, gaze: this.gaze, at: this.at?.id ?? null });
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

  /* The drone leaves its base, crosses the city's edge and finds the person on the hill. */
  private fly(dt: number) {
    this.flown += dt;
    const t = this.flown;
    const drone = this.exhibits[this.exhibits.length - 1];
    const { x, z } = drone.place;
    const go = MathUtils.smootherstep(t, FLIGHT.lift, FLIGHT.there);
    const up = MathUtils.smoothstep(t, 0.6, FLIGHT.lift + 1.4);
    const [wx, wz] = [MathUtils.lerp(x, HILL.x, go), MathUtils.lerp(z, HILL.z + 2.5, go)];
    const wy = DECK + 30 * up - (30 - HILL.height - 7) * MathUtils.smoothstep(go, 0.55, 1);
    /* Its base is turned, so the way there is turned back. */
    const { group, mount } = drone;
    mount.position.set(wx - x, wy, wz - z).applyAxisAngle(new Vector3(0, 1, 0), -group.rotation.y);
    mount.scale.setScalar(MathUtils.lerp(1, 0.32, go));
    mount.rotation.x = 0.16 * Math.sin(Math.PI * go) * (Math.cos(group.rotation.y) > 0 ? -1 : 1);
    drone.middle.set(wx, wy + 1, wz);

    const { cone, frame } = this.search;
    const finding = MathUtils.smoothstep(t, FLIGHT.there - 1.6, FLIGHT.there);
    cone.position.set(wx, wy, wz);
    cone.scale.set(1, wy - HILL.height + 0.4, 1);
    (cone.material as MeshBasicMaterial).opacity = 0.1 * finding;
    cone.visible = finding > 0;
    const found = MathUtils.smoothstep(t, FLIGHT.found - 1, FLIGHT.found - 0.5);
    frame.visible = found > 0;
    frame.scale.setScalar(2.2 - 1.2 * found);
    (frame.material as LineBasicMaterial).opacity = found;
    frame.position.copy(this.missing.group.position).setY(HILL.height + 1.05);
    frame.quaternion.copy(this.camera.quaternion);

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
    mount.rotation.x = 0;
    drone.middle.set(x, DECK + 2, z);
    cone.visible = frame.visible = false;
    this.report();
  }

  /* Where the camera is and what it looks at. */
  private film(dt: number, input: Input) {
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
      const back = MathUtils.smootherstep(t, FLIGHT.back, FLIGHT.end);
      const near = MathUtils.smootherstep(t, FLIGHT.there - 3, FLIGHT.found);
      const off = MathUtils.smootherstep(t, 0, FLIGHT.lift + 2);
      /* From across the street, then behind the drone, then beside the person, then high over the city. */
      wantEye.set(place.x + place.out.x * 34, 7, place.z + place.out.z * 34);
      wantEye.lerp(new Vector3(middle.x + 4, middle.y + 7, middle.z + 24), off);
      wantEye.lerp(new Vector3(HILL.x + 9, HILL.height + 4.6, HILL.z + 17), near);
      wantEye.lerp(new Vector3((COLUMNS * BLOCK) / 2 - 40, 120, 150), back);
      wantAim.copy(middle).lerp(new Vector3(HILL.x, HILL.height + 3.6, HILL.z), near).lerp(new Vector3((COLUMNS * BLOCK) / 2, 0, (-ROWS * BLOCK) / 2 - 10), back);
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
      const turn = this.heading + look.turn;
      const lift = 0.36 + look.lift;
      const far = 11.5;
      const target = new Vector3(car.x, 1.6, car.z);
      const away = new Vector3(-Math.sin(turn) * Math.cos(lift), Math.sin(lift), Math.cos(turn) * Math.cos(lift));
      wantEye.copy(target).addScaledVector(away, Math.max(2.5, this.wall(this.walls, target, away, far + 1) - 1));
      wantAim.set(car.x + Math.sin(turn) * 7, 1.9 - look.lift * 2, car.z - Math.cos(turn) * 7);

      /* An object is looked at from across the street. The camera goes back when the car drives on. */
      const wanted = this.looking ? 1 : 0;
      this.regard += (wanted - this.regard) * Math.min(1, dt * (wanted ? 2.6 : 3));
      if (this.looking) this.shown = this.looking;
      if (this.shown && this.regard > 0.002) {
        const { place, aim: seen } = this.shown;
        /* A little to one side, or the lamp in the middle of the street would be in the way. */
        const angle = Math.atan2(place.out.x, place.out.z) + 0.2 + look.turn;
        const share = MathUtils.smoothstep(this.regard, 0, 1);
        wantEye.lerp(new Vector3(place.x + Math.sin(angle) * 31, 6.4 + look.lift * 18, place.z + Math.cos(angle) * 31), share);
        wantAim.lerp(seen, share);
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
    this.lights.position.copy(eye);
    this.lights.quaternion.copy(camera.quaternion);
  }
  private shown: Exhibit | null = null;

  private resize() {
    const { clientWidth: width, clientHeight: height } = this.host;
    if (!width || !height) return;
    this.renderer.setPixelRatio(this.pace.ratio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    /* A tall narrow screen sees further up and down, so that it still sees enough to each side. */
    this.camera.fov = MathUtils.clamp(2 * MathUtils.RAD2DEG * Math.atan(Math.tan(VIEW / 2 / MathUtils.RAD2DEG) / Math.min(1, this.camera.aspect)), VIEW, 80);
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
    this.search.dispose();
    this.scene.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      node.geometry.dispose();
      for (const material of [node.material].flat() as Material[]) material.dispose();
    });
    this.reflections.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.canvas.remove();
  }
}

/* A box on a plot, as it lies in the city. Plots only ever turn by right angles. */
function around({ x, z, w, d, h }: Box, { x: px, z: pz, out }: Place): Box {
  const across = out.x !== 0;
  return { x: px + out.z * x + out.x * z, z: pz - out.x * x + out.z * z, w: across ? d : w, d: across ? w : d, h };
}

/* The drone's light, and the frame that it draws round what it recognises. */
function searchlight() {
  const cone = new Mesh(
    new ConeGeometry(4.2, 1, 48, 1, true).translate(0, -0.5, 0),
    new MeshBasicMaterial({ color: "#dfe8ff", transparent: true, depthWrite: false, side: DoubleSide, fog: false })
  );
  const [w, h] = [0.75, 1.25];
  const frame = new LineLoop(
    new BufferGeometry().setFromPoints([new Vector3(-w, -h, 0), new Vector3(w, -h, 0), new Vector3(w, h, 0), new Vector3(-w, h, 0)]),
    new LineBasicMaterial({ color: AMBER, transparent: true, depthTest: false, fog: false, toneMapped: false })
  );
  cone.visible = frame.visible = false;
  return {
    cone,
    frame,
    dispose() {
      for (const one of [cone, frame]) {
        one.geometry.dispose();
        (one.material as Material).dispose();
      }
    },
  };
}
