import type { ObjectModel } from "../model.ts";
import { AMBER } from "../materials.ts";
import type { Dress } from "./index.ts";
import { Extras, lamp } from "./kit.ts";

/* Turning propellers, blinking arm and board lights, and the power leads. */
export function drone(model: ObjectModel): Dress {
  const extras = new Extras(model);
  extras.wire([[4, 86, 60], [5, 78, 40], [6, 62, 26], [6, 40, 17], [6, 24, 15]], 3.4, "#b8302c");
  extras.wire([[-4, 86, 60], [-5, 78, 40], [-6, 62, 26], [-6, 40, 17], [-6, 24, 15]], 3.4, "#1b1c21");
  extras.wire([[0, 86, 60], [0, 78, 30], [0, 50, 23], [0, 20, 25]], 1.4, AMBER);

  const turning = (["propA", "propB"] as const).flatMap((tag, i) => model.tagged(tag).map((part) => ({ node: part.node, way: i ? -1 : 1 })));
  const bells = ["bell", "band", "shaft"].flatMap((piece) => model.pieces.get(piece) ?? []);
  const arms = lamp(model, "light");
  const boards = lamp(model, "led");
  let speed = 0;

  const tick: Dress["tick"] = (time, dt, { explode, reveal, calm }) => {
    extras.fade(reveal, explode);
    const wanted = calm ? 0 : 21 * Math.max(0, 1 - explode * 2.5);
    speed += (wanted - speed) * Math.min(1, dt * 2.5);
    for (const { node, way } of turning) node.rotation.z += way * speed * dt;
    bells.forEach((mesh, i) => (mesh.rotation.z += (i % 2 ? -1 : 1) * speed * dt));
    /* Two short flashes a second and a half apart, front arms and rear arms in turn. */
    arms.forEach((light, i) => {
      const phase = (time + (i < 2 ? 0 : 0.75)) % 1.5;
      light(calm || phase < 0.09 || (phase > 0.2 && phase < 0.29) ? 1.6 : 0.25);
    });
    boards.forEach((light, i) => light(calm || (time * (1.3 + i * 0.6)) % 1 < 0.5 ? 1.4 : 0.2));
  };
  return { tick };
}
