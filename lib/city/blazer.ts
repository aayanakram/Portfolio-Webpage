import { Group, Matrix4, Object3D } from "three";
import { lamp, turnAbout, Z } from "../accelerator/dress/kit.ts";
import type { ObjectModel } from "../accelerator/model.ts";
import { LIE, rack } from "./cargo.ts";
import type { Car } from "./drive.ts";

/* Metres to a unit of the model, which makes the car 4.9 metres long. */
const SIZE = 2.95;
const WHEEL = 38.9;

/* The EcoCAR as the visitor drives it. */
export class Blazer {
  readonly group = new Group();
  private readonly body = new Group();
  /* What something can lie on, on its roof, only there when it is needed, and the place for that. */
  readonly rack = rack(1.35);
  readonly bed = new Object3D();
  private parts: ((car: Car, braking: boolean, dt: number) => void) | null = null;
  private pitch = 0;
  private speed = 0;

  constructor() {
    this.group.add(this.body);
    this.bed.position.set(0, LIE.high, 0);
    this.bed.rotation.set(-LIE.lean, Math.PI, 0);
    this.rack.add(this.bed);
    this.rack.visible = false;
    this.body.add(this.rack);
  }

  fill(model: ObjectModel) {
    model.root.scale.setScalar(SIZE);
    model.root.position.y = model.half.y * SIZE;
    this.body.add(model.root);
    this.rack.position.set(0, 2 * model.half.y * SIZE - 0.06, -0.35);
    const wheels = model.tagged("wheel").map((part) => ({
      part,
      front: part.home.y < 0,
      turning: part.meshes.filter((mesh) => mesh.userData.piece),
      way: part.home.x > 0 ? 1 : -1,
    }));
    const front = ["bar", "blades", "bowtie"].flatMap((piece) => lamp(model, piece));
    const rear = lamp(model, "lamps");
    const move = new Matrix4();
    this.parts = (car, braking, dt) => {
      for (const { part, front, turning, way } of wheels) {
        if (front) model.pose(part, turnAbout(part.home.toArray(), Z, -car.steer, move));
        for (const mesh of turning) mesh.rotation.x += (way * dt * car.speed * (model.radius / SIZE)) / WHEEL;
      }
      for (const light of front) light(1.5);
      for (const light of rear) light(braking ? 3.4 : 0.9);
    };
  }

  tick(car: Car, braking: boolean, dt: number, calm: boolean) {
    this.group.position.set(car.x, 0, car.z);
    this.group.rotation.y = Math.PI - car.heading;
    /* It dips when it brakes, and leans out of a bend. */
    const gain = dt > 0 ? (Math.abs(car.speed) - Math.abs(this.speed)) / dt : 0;
    this.speed = car.speed;
    this.pitch += (Math.max(-0.03, Math.min(0.03, gain * -0.0016)) - this.pitch) * Math.min(1, dt * 5);
    this.body.rotation.x = calm ? 0 : this.pitch * -1;
    this.body.rotation.z = calm ? 0 : car.steer * car.speed * -0.006;
    this.parts?.(car, braking, dt);
  }
}
