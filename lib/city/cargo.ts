import { BoxGeometry, Group, Mesh, MeshStandardMaterial, type Object3D, Quaternion, Vector3 } from "three";
import { dressFor, type Dress } from "../accelerator/dress/index.ts";
import type { ObjectModel } from "../accelerator/model.ts";

/* Seconds from one place to the next, and how high it goes on its way. */
const WAY = 1.7;
const HIGH = 3.2;

/* The flight controller that the car fetches for the drone. It lies at one place, moves in an arc to another, and goes along with whatever it lies on. */
export class Cargo {
  readonly group = new Group();
  private held: { model: ObjectModel; dress: Dress } | null = null;
  private to: Object3D | null = null;
  /* From the last place to `to`, 0 to 1. */
  private way = 1;
  private time = 0;
  private readonly from = { at: new Vector3(), turn: new Quaternion(), size: new Vector3() };

  constructor() {
    this.group.visible = false;
  }

  fill(model: ObjectModel) {
    this.group.add(model.root);
    this.held = { model, dress: dressFor(model) };
    this.group.visible = this.to !== null;
  }

  get ready() {
    return this.held !== null;
  }

  get moving() {
    return this.way < 1;
  }

  /* The place and size of `place` in the world are its own. */
  lie(place: Object3D) {
    this.to = place;
    this.way = 1;
    this.group.visible = this.held !== null;
  }

  go(place: Object3D) {
    const { at, turn, size } = this.from;
    this.group.matrixWorld.decompose(at, turn, size);
    this.to = place;
    this.way = 0;
  }

  tick(dt: number, bright: number, calm: boolean) {
    if (!this.to || !this.held) return;
    this.way = calm ? 1 : Math.min(1, this.way + dt / WAY);
    const [at, turn, size] = [new Vector3(), new Quaternion(), new Vector3()];
    this.to.updateWorldMatrix(true, false);
    this.to.matrixWorld.decompose(at, turn, size);
    if (this.way < 1) {
      const t = this.way * this.way * (3 - 2 * this.way);
      at.lerpVectors(this.from.at, at, t);
      at.y += HIGH * 4 * t * (1 - t);
      turn.slerpQuaternions(this.from.turn, turn, t);
      size.lerpVectors(this.from.size, size, t);
    }
    this.group.position.copy(at);
    this.group.quaternion.copy(turn);
    this.group.scale.copy(size);
    this.time += dt;
    this.held.model.materials.shared.power.value = bright;
    this.held.dress.tick(this.time, dt, { explode: 0, reveal: 1, calm });
  }

  dispose() {
    this.held?.model.dispose();
  }
}

/* What the board lies on, on the roof of the car: two bars across it, and a plate on them whose front is raised, so that the board can be seen from behind. */
export const LIE = { high: 0.36, lean: 0.36 };
export function rack(wide: number) {
  const group = new Group();
  const look = new MeshStandardMaterial({ color: "#20242c", roughness: 0.45, metalness: 0.6 });
  const add = (w: number, h: number, d: number, x: number, y: number, z: number, lean = 0) => {
    const mesh = new Mesh(new BoxGeometry(w, h, d), look);
    mesh.position.set(x, y, z);
    mesh.rotation.x = lean;
    group.add(mesh);
  };
  for (const z of [-0.45, 0.45]) {
    add(wide, 0.05, 0.09, 0, 0.13, z);
    for (const side of [-1, 1]) {
      add(0.07, 0.13, 0.13, side * (wide / 2 - 0.1), 0.065, z);
      const top = LIE.high - 0.1 + Math.tan(LIE.lean) * z;
      if (top > 0.16) add(0.06, top - 0.13, 0.06, side * 0.45, (top + 0.13) / 2, z);
    }
  }
  add(1.24, 0.03, 1.24, 0, LIE.high - 0.1, 0, -LIE.lean);
  return group;
}
