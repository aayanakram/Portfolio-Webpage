import { EdgesGeometry, Group, LineBasicMaterial, LineSegments } from "three";
import type { ObjectModel } from "../model.ts";
import { AMBER, BEAM } from "../materials.ts";
import type { Dress } from "./index.ts";
import { Extras, turnAbout, X } from "./kit.ts";

/* Height of the shaft, and how far above the motor its twin floats. */
const SHAFT = 72;
const LIFT = 158;

/* The rotor turns inside the motor, and a wireframe twin above it turns with it. */
export function motor(model: ObjectModel): Dress {
  model.include([0, 0, LIFT + SHAFT + 56]);
  const extras = new Extras(model);
  const twin = new Group();
  const rotor = new Group();
  twin.position.z = LIFT;
  rotor.position.z = SHAFT;
  twin.add(rotor);
  extras.group.add(twin);
  const still = new LineBasicMaterial({ color: model.tone.ink(BEAM), transparent: true, fog: false });
  const turning = new LineBasicMaterial({ color: model.tone.ink(AMBER), transparent: true, fog: false });
  model.owned.push(still, turning);
  for (const part of model.parts) {
    const spins = part.tag === "rotor";
    for (const mesh of part.meshes) {
      const lines = new LineSegments(new EdgesGeometry(mesh.geometry, 32), spins ? turning : still);
      lines.position.copy(part.home);
      lines.quaternion.copy(part.rest);
      if (spins) lines.position.z -= SHAFT;
      (spins ? rotor : twin).add(lines);
    }
  }

  const parts = model.tagged("rotor");
  let angle = 0;
  return {
    tick(_time, dt, { explode, reveal, calm }) {
      const shown = extras.fade(reveal, explode);
      still.opacity = shown * 0.42;
      turning.opacity = shown * 0.85;
      angle += calm ? 0 : dt * 2.4;
      rotor.rotation.x = angle;
      /* The parts keep turning about the shaft's line while the motor is apart. */
      for (const part of parts) model.pose(part, turnAbout([0, 0, SHAFT], X, angle));
    },
  };
}
