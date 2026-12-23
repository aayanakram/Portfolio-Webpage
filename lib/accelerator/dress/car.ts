import type { ObjectModel } from "../model.ts";
import type { Dress, Shot } from "./index.ts";
import { drive } from "./drive.ts";
import { AMBER } from "../materials.ts";
import { Extras, lamp, smooth, turnAbout, Z } from "./kit.ts";
import { Road } from "./road.ts";
import { Vector3 } from "three";

const WHEEL = 38.9;
/* The view from the front left, and from behind, where the car faces into the screen. */
const FRONT = -0.72;
const BACK = -Math.PI;
/* Seconds: the car turns round slowly, and before it has quite come to rest the road appears and it drives off. */
const TURN = 8;
const ROAD = 7;
const APPEAR = 3.2;
/* What a still picture shows, in seconds of the drive: overtaking. */
const STILL = 7.1;

/* The car turns until it faces into the screen. Then its view of the road fades in round it, and it drives by itself. */
export function car(model: ObjectModel): Dress {
  const extras = new Extras(model);
  const road = new Road(model);
  const wheels = model.tagged("wheel").flatMap((part) => part.meshes.filter((mesh) => mesh.userData.piece).map((mesh) => ({ mesh, way: part.home.x > 0 ? 1 : -1 })));
  const front = ["bar", "blades", "bowtie"].flatMap((piece) => lamp(model, piece));
  const rear = lamp(model, "lamps");
  const blinkers = extras.beads(2, AMBER);
  const corner = new Vector3();
  let seconds = 0;
  let driven = 0;

  const shot = (calm: boolean): Shot => {
    const wide = calm ? 1 : smooth(TURN - 1.6, TURN + 1.8, seconds);
    return {
      turn: calm ? BACK : FRONT + (BACK - FRONT) * smooth(0, TURN, seconds),
      tilt: 1.3 + (1.13 - 1.3) * wide,
      wide,
      distance: 2500 / model.radius,
      /* Ahead of the car, so that the road takes up most of the picture. */
      target: [0, 0.1 * wide, (330 / model.radius) * wide],
    };
  };

  return {
    ready: road.ready,
    enter() {
      seconds = driven = 0;
    },
    shot,
    tick(time, dt, { explode, reveal, calm, port }) {
      const shown = extras.fade(reveal, explode);
      seconds += dt;
      const start = smooth(ROAD, ROAD + 2.4, seconds);
      driven += dt * start;
      const moment = drive.at(calm ? STILL : driven);
      road.update(moment, shown * (calm ? 1 : smooth(ROAD, ROAD + 0.8, seconds)), calm ? 1.4 : 1.4 * smooth(ROAD, ROAD + APPEAR, seconds), port ?? null);

      const turned = calm || start > 0 ? moment.turned : 0;
      const move = turnAbout([0, 0, 0], Z, turned);
      for (const part of model.parts) model.pose(part, move);
      for (const { mesh, way } of wheels) mesh.rotation.x += (way * dt * moment.speed * start) / WHEEL;
      for (const light of front) light(1.25);
      const braking = start > 0.9 || calm ? moment.braking : 0;
      for (const light of rear) light(0.9 + 2.4 * braking);
      const lit = moment.signal !== 0 && start > 0.9 && time % 0.8 < 0.45;
      for (const side of [0, 1]) blinkers(side, corner.set(side ? -88 : 88, 233, 95).applyMatrix4(move), lit && (side ? 1 : -1) === moment.signal ? 5 : 0);
    },
  };
}
