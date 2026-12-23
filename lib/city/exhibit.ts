import { CylinderGeometry, Group, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, type Object3D, type Raycaster, RingGeometry, Vector3 } from "three";
import { dressFor, type Dress } from "../accelerator/dress/index.ts";
import type { ObjectModel } from "../accelerator/model.ts";
import { viewOf } from "../accelerator/views.ts";
import { BASE, type Place } from "./map.ts";

/* The largest an object gets, in metres: half its width, and its height. */
const HALF = 7.2;
const HIGH = 12.5;
export const STAND = 0.8;
/* Flat objects lean towards the street, in radians. */
const LEAN: Record<string, number> = { board: 0.85, adder: 0.85 };
/* Seconds that it takes an object to come to life, and one turn of it. */
const RISE = 1.6;
const TURN = 2.6;

const stone = new MeshStandardMaterial({ color: "#1a1e29", roughness: 0.7, metalness: 0.2 });
const base = new CylinderGeometry(BASE - 0.5, BASE - 0.5, STAND, 96).translate(0, STAND / 2, 0);
const rim = new RingGeometry(BASE - 0.72, BASE - 0.6, 128).rotateX(-Math.PI / 2);

/* One object on its round base. It stands still until the visitor starts it. */
export class Exhibit {
  readonly group = new Group();
  /* Carries the object, and can leave the base. */
  readonly mount = new Group();
  readonly middle = new Vector3();
  private readonly ring = new MeshBasicMaterial({ color: "#39435c" });
  private readonly spin = new Group();
  private held: { model: ObjectModel; dress: Dress } | null = null;
  private over: typeof this.held = null;
  private reach = HALF;
  private awake = false;
  private life = 0;
  private time = 0;
  private apart = false;
  private turn = 1;
  /* Whether it moved since the last picture was drawn. A sleeping one does not. */
  private fresh = true;

  constructor(readonly id: string, readonly model: string, readonly place: Place) {
    this.group.position.set(place.x, 0, place.z);
    this.group.rotation.y = Math.atan2(place.out.x, place.out.z);
    const edge = new Mesh(rim, this.ring);
    edge.position.y = STAND + 0.02;
    this.mount.position.y = STAND;
    this.group.add(new Mesh(base, stone), edge, this.mount);
    this.mount.add(this.spin);
    this.middle.set(place.x, STAND + 4, place.z);
  }

  /* The model has arrived. */
  fill(model: ObjectModel) {
    const dress = dressFor(model);
    const lean = LEAN[model.id] ?? 0;
    const { x, y, z } = model.half;
    const [high, deep] = [y * Math.cos(lean) + z * Math.sin(lean), z * Math.cos(lean) + y * Math.sin(lean)];
    const size = Math.min(HALF / Math.hypot(x, deep), HIGH / 2 / high);
    const tilt = new Group();
    tilt.rotation.x = lean;
    tilt.position.y = high * size;
    model.root.scale.setScalar(size);
    model.root.rotation.y = lean ? 0 : -MathUtils.clamp(viewOf(model.id).turn, -0.6, 0.6);
    tilt.add(model.root);
    this.spin.add(tilt);
    if (lean) {
      const post = new Mesh(new CylinderGeometry(0.22, 0.22, high * size, 20).translate(0, (high * size) / 2, -0.35), stone);
      this.spin.add(post);
    }
    this.reach = Math.max(x, y, z) * size * 1.12;
    this.middle.y = STAND + high * size;
    this.held = { model, dress };
    this.fresh = true;
  }

  /* A second model, which floats over the first. */
  float(model: ObjectModel) {
    const size = 5 / Math.max(model.half.x, model.half.z);
    model.root.scale.setScalar(size);
    model.root.position.y = this.middle.y * 2 + 3.5;
    this.spin.add(model.root);
    this.over = { model, dress: dressFor(model) };
    this.fresh = true;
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

  /* What pressing the object does: works the part that can be worked, takes it apart, or turns it round. */
  play(ray: Raycaster | null) {
    if (!this.held || !this.awake) return;
    const { model, dress } = this.held;
    const hit = ray && model.pick(ray);
    if (hit && dress.press?.(hit.part, hit.mesh)) return;
    if (model.id === "box") return void dress.greet?.();
    if (model.id === "remote") {
      const [button] = model.tagged("button");
      return void dress.press?.(button, null);
    }
    /* The first time it only comes to life. */
    if (this.life === 0) return;
    if (viewOf(model.id).apart) this.apart = !this.apart;
    else if (this.turn >= 1) this.turn = 0;
  }

  /* How far along the ray it is hit, or nothing. Generous, so that thin objects are easy to hit too. */
  hit(ray: Raycaster) {
    if (!this.held) return null;
    const { origin, direction } = ray.ray;
    const along = this.middle.clone().sub(origin).dot(direction);
    if (along < 0) return null;
    return ray.ray.distanceToPoint(this.middle) < this.reach ? along : null;
  }

  /* `next` is the object that the line leads to. */
  tick(time: number, dt: number, near: boolean, next: boolean, calm: boolean) {
    this.ring.color.setScalar(this.awake ? 1 : next ? 0.35 + (calm ? 0.2 : 0.25 * Math.sin(time * 3)) : 0.12);
    if (!this.held || (!near && !this.fresh)) return;
    const { model, dress } = this.held;
    if (this.awake) {
      this.life = Math.min(1, this.life + dt / RISE);
      this.time += dt;
      const wanted = this.apart ? 1 : 0;
      if (model.amount !== wanted) model.setExplode(calm ? wanted : model.amount + Math.sign(wanted - model.amount) * Math.min(Math.abs(wanted - model.amount), dt / 1.1));
      if (this.turn < 1) this.turn = Math.min(1, this.turn + dt / TURN);
      this.spin.rotation.y = calm ? 0 : MathUtils.smootherstep(this.turn, 0, 1) * Math.PI * 2;
    } else if (!this.fresh) return;
    this.fresh = false;
    /* The dress shows its lights and pictures over the last fifth. */
    const scene = { reveal: 0.8 + 0.2 * this.life, calm: calm || !this.awake };
    dress.tick(this.time, this.awake ? dt : 0, { explode: model.amount, ...scene });
    this.over?.dress.tick(this.time, this.awake ? dt : 0, { explode: 0, ...scene });
  }

  dispose() {
    this.held?.model.dispose();
    this.over?.model.dispose();
    this.ring.dispose();
  }
}
