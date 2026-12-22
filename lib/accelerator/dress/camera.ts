import { BoxGeometry, ConeGeometry, Mesh, SphereGeometry, Vector3 } from "three";
import type { ObjectModel } from "../model.ts";
import { AMBER, BEAM, VIOLET } from "../materials.ts";
import type { Dress } from "./index.ts";
import { Extras, lamp, type Point } from "./kit.ts";

/* The lens looks along -y from here. */
const EYE: Point = [-10, -74, 92];

/* Three plain shapes drift in front of the lens, each held in a detection box. */
export function camera(model: ObjectModel): Dress {
  model.include([-62, -152, 50], [50, -152, 128]);
  const extras = new Extras(model);
  const items = [
    { geometry: new SphereGeometry(10, 40, 24), color: "#dfe3ec", half: 12.5, at: [-42, -134, 74], tint: AMBER, pace: 0.7 },
    { geometry: new BoxGeometry(15, 15, 15).rotateX(0.5).rotateZ(0.6), color: BEAM, half: 14.5, at: [-6, -138, 106], tint: BEAM, pace: 0.9 },
    { geometry: new ConeGeometry(9.5, 20, 40).rotateX(Math.PI / 2), color: "#f0a03c", half: 13, at: [32, -130, 80], tint: VIOLET, pace: 0.8 },
  ].map(({ geometry, color, half, at, tint, pace }) => {
    const shape = new Mesh(geometry, extras.paint(color, 0.35));
    extras.group.add(shape);
    const box = extras.corners(half, 0.7, tint);
    const seen = extras.glow(tint);
    const sight = new Mesh(new BoxGeometry(1, 1, 1).translate(0, 0.5, 0), seen);
    extras.group.add(sight);
    return { shape, box, sight, seen, half, at: new Vector3(...(at as Point)), pace };
  });

  const lamps = lamp(model, "lamp");
  const base = lamp(model, "ring");
  const eye = new Vector3(...EYE);
  const up = new Vector3(0, 1, 0);
  const way = new Vector3();

  return {
    tick(time, _dt, { explode, reveal, calm }) {
      const shown = extras.fade(reveal, explode);
      items.forEach(({ shape, box, sight, seen, half, at, pace }, i) => {
        const t = calm ? 0 : time * pace + i * 2;
        shape.position.set(at.x + 7 * Math.sin(t), at.y, at.z + 5 * Math.cos(t * 0.8));
        shape.rotation.z = calm ? 0 : t * 0.4;
        /* The box follows a moment behind. */
        const late = calm ? 0 : t - 0.16;
        box.position.set(at.x + 7 * Math.sin(late), at.y - half, at.z + 5 * Math.cos(late * 0.8));
        way.copy(shape.position).sub(eye);
        sight.position.copy(eye);
        sight.scale.set(0.5, way.length(), 0.5);
        sight.quaternion.setFromUnitVectors(up, way.normalize());
        seen.opacity = shown * 0.3;
      });
      lamps.forEach((light, i) => light(calm || Math.sin(time * items[i].pace * 2 + i * 2) > -0.4 ? 1.5 : 0.2));
      base.forEach((light) => light(0.9));
    },
  };
}
