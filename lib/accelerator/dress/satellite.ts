import type { ObjectModel } from "../model.ts";
import { AMBER, BEAM } from "../materials.ts";
import type { Dress } from "./index.ts";
import { Extras, lamp, smooth, turnAbout, X } from "./kit.ts";

const WAVES = 4;

/* Radio pulses leave the antenna, and the solar wings follow the sun. */
export function satellite(model: ObjectModel): Dress {
  model.include([0, 0, 176]);
  const extras = new Extras(model);
  const waves = Array.from({ length: WAVES }, (_, i) => extras.ring(0.94, 1, i % 2 ? AMBER : BEAM));
  const wings = model.tagged("wing");
  const status = lamp(model, "led");
  return {
    tick(time, _dt, { explode, reveal, calm }) {
      const shown = extras.fade(reveal, explode);
      waves.forEach(({ mesh, material }, i) => {
        const life = calm ? (i + 0.5) / WAVES : (time * 0.34 + i / WAVES) % 1;
        mesh.position.z = 104 + life * 74;
        mesh.scale.setScalar(6 + life * 44);
        material.opacity = shown * Math.min(1, life * 6) * (1 - life) ** 1.2;
      });
      const angle = calm ? 0.24 : 0.24 + 0.3 * Math.sin(time * 0.35);
      const move = turnAbout([0, 0, 46], X, angle * (1 - smooth(0, 0.6, explode)));
      for (const wing of wings) model.pose(wing, move);
      status.forEach((light, i) => light(calm || (time * 1.4 + i / 3) % 1 < 0.4 ? 1.6 : 0.2));
    },
  };
}
