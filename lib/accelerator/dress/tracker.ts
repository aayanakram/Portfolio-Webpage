import { Vector3 } from "three";
import type { ObjectModel } from "../model.ts";
import { AMBER, VIOLET } from "../materials.ts";
import type { Dress } from "./index.ts";
import { chance, Extras, lamp, smooth, turnAbout, Y } from "./kit.ts";

const DOTS = 13;
/* The flight path in the model's millimetres. The drone is at 0, where it has been is below 0, and where it is going is above. */
const path = (s: number, out = new Vector3()) => out.set(44 * s * s * Math.sin(s * 2.4), -s * 172, 22 + (s > 0 ? 62 * s + 84 * s * s : 46 * s * s));

/* Violet: the predicted path, widening as it becomes less certain. Amber: measured positions falling behind. */
export function tracker(model: ObjectModel): Dress {
  model.include([0, -190, 190], [0, 158, 0]);
  const extras = new Extras(model);
  const ahead = extras.curve(Array.from({ length: 8 }, (_, i) => path(0.4 + (i / 7) * 0.68).toArray()));
  const line = extras.glow(VIOLET);
  extras.trail(ahead, 2.2, line);
  const rings = Array.from({ length: 4 }, (_, i) => {
    const { mesh, material } = extras.ring(0.91, 1, VIOLET);
    const along = (i + 1) / 4;
    ahead.getPointAt(along, mesh.position);
    mesh.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), ahead.getTangentAt(along));
    mesh.scale.setScalar(4 + along * 14);
    return { material, along };
  });
  const bead = extras.beads(DOTS, AMBER);
  const at = new Vector3();

  const props = (["propA", "propB"] as const).flatMap((tag, i) => model.tagged(tag).map((part) => ({ part, way: i ? -1 : 1 })));
  const bells = ["bell", "shaft"].flatMap((piece) => model.pieces.get(piece) ?? []);
  const status = lamp(model, "led");
  let spun = 0;

  return {
    tick(time, dt, { explode, reveal, calm }) {
      const shown = extras.fade(reveal, explode);
      const whole = 1 - smooth(0, 0.6, explode);
      line.opacity = shown * 0.85;
      rings.forEach(({ material, along }, i) => {
        material.opacity = shown * (1 - along * 0.55) * (calm ? 0.8 : 0.6 + 0.4 * Math.sin(time * 2.6 - i * 1.1));
      });
      for (let i = 0; i < DOTS; i++) {
        const age = calm ? (i + 0.5) / DOTS : (i / DOTS + time * 0.14) % 1;
        /* Each measurement keeps its own small error for as long as it is shown. */
        const which = i + DOTS * Math.floor(calm ? 0 : i / DOTS + time * 0.14);
        const error = (k: number) => (chance(which * 3 + k) - 0.5) * 11;
        path(-0.36 - age * 0.56, at);
        at.x += error(0);
        at.z += error(1);
        bead(i, at, 2.4 * Math.min(1, age * 8) * (1 - age * 0.7));
      }

      spun += calm ? 0 : dt * 24 * whole;
      const sway = calm ? 0 : 0.05 * Math.sin(time * 1.1) * whole;
      const lean = turnAbout([0, 0, 10], Y, sway);
      lean.elements[14] += calm ? 0 : 2.4 * Math.sin(time * 1.7) * whole;
      for (const part of model.parts) model.pose(part, lean);
      for (const { part, way } of props) part.node.rotateZ(way * spun);
      bells.forEach((mesh, i) => (mesh.rotation.z = (i % 2 ? -1 : 1) * spun));
      status.forEach((light) => light(calm || time % 0.8 < 0.4 ? 1.5 : 0.2));
    },
  };
}
