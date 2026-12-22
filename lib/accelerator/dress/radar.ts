import { CatmullRomCurve3, CylinderGeometry, Mesh, Vector3 } from "three";
import type { ObjectModel } from "../model.ts";
import { AMBER, BEAM } from "../materials.ts";
import type { Dress } from "./index.ts";
import { chance, Extras, lamp, smooth, turnAbout, Z } from "./kit.ts";

/* The drone's distance from the radar's axis and its angle in the exported model. */
const RANGE = 187.2;
const START = Math.atan2(112, 150);
const SWEEP = 0.66;
const DOTS = 19;

const height = (angle: number) => 372 + 24 * Math.sin(angle * 3.1) - 20 * angle * angle;
const path = (angle: number, out = new Vector3()) => out.set(Math.sin(angle) * RANGE, -Math.cos(angle) * RANGE, height(angle));

/* The dish follows the drone. Blue line: the drone's true path. Amber dots: where the radar measured it. */
export function radar(model: ObjectModel): Dress {
  model.include([0, -212, 404]);
  const extras = new Extras(model);
  const line = extras.glow(BEAM);
  const points = Array.from({ length: 24 }, (_, i) => path(SWEEP * ((i / 23) * 2 - 1)));
  extras.trail(new CatmullRomCurve3(points), 1.7, line, 90);

  const beamLight = extras.glow(BEAM, { flat: true });
  const beam = new Mesh(new CylinderGeometry(20, 3, 1, 32, 1, true).translate(0, 0.5, 0), beamLight);
  extras.group.add(beam);

  const dots = Array.from({ length: DOTS }, (_, i) => {
    const angle = SWEEP * ((i / (DOTS - 1)) * 2 - 1);
    const off = (k: number) => (chance(i * 3 + k) - 0.5) * 15;
    return { angle, at: path(angle).add(new Vector3(off(0), off(1), off(2))), level: 0.75 };
  });
  const bead = extras.beads(DOTS, AMBER);

  const yawing = model.tagged("yaw");
  const [target] = model.tagged("target");
  const blades = ["bladesa", "bladesb"].flatMap((piece, i) => (model.pieces.get(piece) ?? []).map((mesh) => ({ mesh, way: i ? -1 : 1 })));
  const power = lamp(model, "lamp");
  const at = new Vector3();
  const from = new Vector3();
  const up = new Vector3(0, 1, 0);
  let yaw = START;

  return {
    tick(time, dt, { explode, reveal, calm }) {
      const shown = extras.fade(reveal, explode);
      const whole = 1 - smooth(0, 0.6, explode);
      const angle = calm ? START : SWEEP * Math.sin(time * 0.62);
      yaw += (angle - yaw) * (calm ? 1 : Math.min(1, dt * 7));

      const move = turnAbout([0, 0, 0], Z, yaw * whole);
      for (const part of yawing) model.pose(part, move);
      const carry = turnAbout([0, 0, 0], Z, (angle - START) * whole);
      carry.elements[14] = (path(angle, at).z - 372) * whole;
      model.pose(target, carry);
      /* Each blade turns about its own hub, which is not the middle of the drone. */
      if (!calm) for (const { mesh, way } of blades) spin(mesh, way * dt * 26 * whole);

      const tilt = (22 * Math.PI) / 180;
      from.set(Math.sin(yaw) * Math.cos(tilt), -Math.cos(yaw) * Math.cos(tilt), Math.sin(tilt)).multiplyScalar(128);
      from.y -= 6;
      from.z += 250;
      beam.position.copy(from);
      beam.scale.set(1, at.sub(from).length(), 1);
      beam.quaternion.setFromUnitVectors(up, at.normalize());
      beamLight.opacity = shown * 0.24;
      line.opacity = shown * 0.8;
      dots.forEach((dot, i) => {
        if (Math.abs(angle - dot.angle) < 0.045) dot.level = 1;
        else if (!calm) dot.level = Math.max(0.3, dot.level - dt * 0.2);
        bead(i, dot.at, 3 * dot.level);
      });
      power.forEach((light) => light(1.2));
    },
  };
}

/* Turns a mesh about the upright axis through its own middle. */
function spin(mesh: Mesh, angle: number) {
  const { x, y } = mesh.geometry.boundingSphere!.center;
  mesh.rotation.z += angle;
  mesh.position.set(x, y, 0).sub(new Vector3(x, y, 0).applyAxisAngle(Z, mesh.rotation.z));
}
