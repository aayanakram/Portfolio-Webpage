import type { ObjectModel } from "../model.ts";
import { AMBER, BEAM } from "../materials.ts";
import type { Dress } from "./index.ts";
import { Extras, lamp, type Point } from "./kit.ts";

const BRAIN: Point = [0, -92, 70];

/* Data travelling between the central computer and the sensors, battery, motors and wheels, seen through the body. */
export function car(model: ObjectModel): Dress {
  const extras = new Extras(model);
  const routes: Point[][] = [
    [BRAIN, [0, -128, 74], [0, -190, 70], [0, -222, 62]],
    [BRAIN, [-24, -130, 72], [-46, -190, 66], [-48, -221, 60]],
    [BRAIN, [24, -130, 72], [46, -190, 66], [48, -221, 60]],
    [BRAIN, [0, -60, 52], [0, 40, 46], [0, 100, 52], [0, 146, 70]],
    [BRAIN, [30, -112, 62], [62, -136, 48], [80, -142, 37]],
    [BRAIN, [-30, -112, 62], [-62, -136, 48], [-80, -142, 37]],
    [[0, 100, 52], [30, 124, 54], [60, 142, 46], [80, 146, 37]],
    [[0, 100, 52], [-30, 124, 54], [-60, 142, 46], [-80, 146, 37]],
  ];
  const curves = routes.map((route) => extras.curve(route));
  const line = extras.glow(BEAM, { through: true });
  for (const curve of curves) extras.trail(curve, 1.6, line, 40);
  const PER_ROUTE = 2;
  const bead = extras.beads(curves.length * PER_ROUTE, AMBER, true);
  const core = extras.ring(20, 22, AMBER, true);
  core.mesh.position.set(0, -92, 78);

  const wheels = model.tagged("wheel").flatMap((part) =>
    part.meshes.filter((mesh) => mesh.userData.piece).map((mesh) => ({ mesh, way: part.home.x > 0 ? 1 : -1 }))
  );
  const brain = lamp(model, "led");
  const at = curves[0].getPoint(0);

  return {
    tick(time, dt, { explode, reveal, calm }) {
      const shown = extras.fade(reveal, explode);
      line.opacity = shown * 0.34;
      core.material.opacity = shown * (0.35 + (calm ? 0.3 : 0.25 * Math.sin(time * 4)));
      curves.forEach((curve, i) => {
        for (let k = 0; k < PER_ROUTE; k++) {
          /* Every other pulse is a reading coming back. */
          const along = calm ? 0.3 + k * 0.4 : (time * (0.55 - i * 0.02) + k / PER_ROUTE + i * 0.13) % 1;
          curve.getPointAt((i + k) % 2 ? 1 - along : along, at);
          bead(i * PER_ROUTE + k, at, 2.8 * Math.min(1, along * 6, (1 - along) * 6));
        }
      });
      if (!calm) for (const { mesh, way } of wheels) mesh.rotation.x += way * dt * 2.6 * (1 - explode);
      brain.forEach((light) => light(calm ? 1.3 : 0.9 + 0.7 * Math.sin(time * 4)));
    },
  };
}
