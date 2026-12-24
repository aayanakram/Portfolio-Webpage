import { Group, type Object3D, type Raycaster, Vector3 } from "three";
import { dressFor, type Dress } from "../accelerator/dress/index.ts";
import type { ObjectModel } from "../accelerator/model.ts";
import { humanoid } from "./humanoid.ts";
import type { Place } from "./map.ts";
import { Plot } from "./plot.ts";
import { type Site, siteOf } from "./sites.ts";
import { PLOT } from "./yard.ts";

/* Seconds that it takes an object to come to life, and that it works harder after a press. */
const RISE = 1.6;
const HURRY = 3;
/* Up to this height a press on a plot counts as one on its object. */
const LOW = 5;

/* One object in its place in the city. Both stand still until the visitor starts them. */
export class Exhibit {
  readonly group = new Group();
  /* Carries the object, and can leave the plot. */
  readonly mount = new Group();
  readonly middle = new Vector3();
  /* What the camera looks at. */
  readonly aim: Vector3;
  readonly site: Site;
  private readonly plot: Plot;
  private held: { model: ObjectModel; dress: Dress } | null = null;
  private over: typeof this.held = null;
  private reach = 6;
  private awake = false;
  private life = 0;
  /* Seconds since it was started, and seconds that it has worked, which run faster after a press. */
  private since = -1;
  private time = 0;
  private hurry = 0;
  /* Whether it moved since the last picture was drawn. A sleeping one does not. */
  private fresh = true;

  constructor(readonly id: string, readonly model: string, readonly place: Place) {
    this.site = siteOf(id);
    this.plot = new Plot(this.site.yard, place);
    this.group.position.set(place.x, 0, place.z);
    this.group.rotation.y = Math.atan2(place.out.x, place.out.z);
    this.mount.position.set(...this.site.at);
    this.group.add(this.plot.group, this.mount);
    this.group.updateMatrixWorld();
    this.group.localToWorld(this.middle.set(...this.site.at));
    this.middle.y += 4;
    this.aim = new Vector3(place.x, this.site.look ?? 5, place.z);
  }

  /* The model has arrived. */
  fill(model: ObjectModel) {
    const { size, lean = 0, turn = 0, roll = 0, without = [], at, humanoid: body } = this.site;
    const dress = dressFor(model);
    const { x, y, z } = model.half;
    const high = (y * Math.cos(lean) + z * Math.sin(lean)) * size;
    const tilt = new Group();
    tilt.rotation.x = lean;
    tilt.position.y = high;
    model.root.scale.setScalar(size);
    model.root.rotation.set(0, turn, roll);
    for (const part of model.parts) if (without.includes(part.label)) part.node.visible = false;
    tilt.add(model.root);
    this.mount.add(tilt);
    if (body) {
      const whole = humanoid((name) => model.materials.get(name));
      whole.scale.setScalar(body.high);
      whole.position.set(body.x, body.y, body.z);
      this.group.add(whole);
    }
    this.reach = Math.max(x, y, z) * size * 1.12;
    this.middle.y = at[1] + high;
    this.held = { model, dress };
    this.fresh = true;
  }

  /* A second model, which floats over the first. */
  float(model: ObjectModel) {
    const size = 5 / Math.max(model.half.x, model.half.z);
    model.root.scale.setScalar(size);
    model.root.position.y = (this.site.above ?? 14) - this.site.at[1];
    this.mount.add(model.root);
    this.over = { model, dress: dressFor(model) };
    this.fresh = true;
  }

  /* Takes one part away and leaves `slot` where its middle was, for something else to go there. */
  leave(part: string, slot: Object3D) {
    const model = this.held?.model;
    const found = model?.parts.find(({ label }) => label.includes(part));
    if (!model || !found) return;
    found.node.visible = false;
    this.group.updateMatrixWorld(true);
    slot.position.copy(this.mount.worldToLocal(model.middleOf(found)));
    slot.rotation.y = model.root.rotation.y;
    this.mount.add(slot);
  }

  get ready() {
    return this.held !== null;
  }

  get running() {
    return this.awake;
  }

  get root(): Object3D | null {
    return this.held?.model.root ?? null;
  }

  start() {
    if (this.awake) return;
    this.awake = true;
    this.held?.dress.enter?.();
    this.play(null);
  }

  /* What pressing the object does: works the part that can be worked, or makes the whole place work harder for a while. */
  play(ray: Raycaster | null) {
    if (!this.held || !this.awake) return;
    const { model, dress } = this.held;
    const hit = ray && model.pick(ray);
    if (hit && dress.press?.(hit.part, hit.mesh)) return;
    if (model.id === "remote") {
      const [button] = model.tagged("button");
      return void dress.press?.(button, null);
    }
    /* The first time it only comes to life. */
    if (this.life === 0) return;
    this.hurry = HURRY;
  }

  /* How far along the ray it is hit, or nothing. Its whole plot counts, so that it is easy to hit. */
  hit(ray: Raycaster) {
    if (!this.held) return null;
    const { origin, direction } = ray.ray;
    const along = this.middle.clone().sub(origin).dot(direction);
    if (along < 0) return null;
    if (ray.ray.distanceToPoint(this.middle) < this.reach) return along;
    const down = (LOW - origin.y) / direction.y;
    for (const t of [down, -origin.y / direction.y]) {
      if (!(t > 0)) continue;
      const { x, z } = this.group.worldToLocal(origin.clone().addScaledVector(direction, t));
      if (x > PLOT.left && x < PLOT.right && z > PLOT.back && z < PLOT.front) return t;
    }
    return null;
  }

  /* `next` is the object that the line leads to. */
  tick(time: number, dt: number, near: boolean, next: boolean, calm: boolean) {
    this.hurry = Math.max(0, this.hurry - dt);
    const fast = dt * (1 + 3 * Math.min(1, this.hurry));
    if (this.awake) this.since += this.since < 0 ? 1 : dt;
    this.plot.tick(this.since, fast, this.awake ? 0.12 : next ? 0.7 + (calm ? 0.2 : 0.5 * Math.sin(time * 3)) : 0.06, calm);
    for (const one of [this.held, this.over]) if (one) one.model.materials.shared.power.value = 0.3 + 0.7 * this.plot.level;
    if (!this.held || (!near && !this.fresh)) return;
    const { dress } = this.held;
    if (this.awake) {
      this.life = Math.min(1, this.life + dt / RISE);
      this.time += fast;
    } else if (!this.fresh) return;
    this.fresh = false;
    /* The dress shows its lights and pictures over the last fifth. */
    const scene = { explode: 0, reveal: 0.8 + 0.2 * this.life, calm: calm || !this.awake };
    dress.tick(this.time, this.awake ? fast : 0, scene);
    this.over?.dress.tick(this.time, this.awake ? fast : 0, scene);
  }

  dispose() {
    this.held?.model.dispose();
    this.over?.model.dispose();
    this.plot.dispose();
  }
}
