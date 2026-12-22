import type { ObjectModel } from "../model.ts";
import { AMBER, BEAM } from "../materials.ts";
import type { Dress } from "./index.ts";
import { Extras, lamp } from "./kit.ts";

const WAVES = 3;

/* Radio waves leaving the antenna at the back of the board, and the status light. */
export function esp(model: ObjectModel): Dress {
  const extras = new Extras(model);
  const waves = Array.from({ length: WAVES }, (_, i) => {
    const wave = extras.ring(0.955, 1, i % 2 ? AMBER : BEAM);
    wave.mesh.position.set(0, 28.6, 1.4);
    return wave;
  });
  const status = lamp(model, "led");
  return {
    tick(time, _dt, { explode, reveal, calm }) {
      const shown = extras.fade(reveal, explode);
      waves.forEach(({ mesh, material }, i) => {
        const life = calm ? (i + 0.6) / WAVES : (time * 0.36 + i / WAVES) % 1;
        mesh.scale.setScalar(2 + life * 21);
        material.opacity = shown * Math.min(1, life * 5) * (1 - life) ** 1.4;
      });
      const beat = calm ? 1 : 0.5 + 0.5 * Math.cos(time * Math.PI * 2 * 0.36);
      status.forEach((light) => light(0.3 + 1.5 * beat));
    },
  };
}
