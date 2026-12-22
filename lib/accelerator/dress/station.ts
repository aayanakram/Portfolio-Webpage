import type { ObjectModel } from "../model.ts";
import type { Dress } from "./index.ts";
import { lamp, smooth, Z } from "./kit.ts";

/* The knob turns up and down, and the three status lights come on in turn as the level rises. */
export function station(model: ObjectModel): Dress {
  const [knob] = model.tagged("knob");
  const lights = ["lens_ledblue", "lens_ledamber", "lens_ledviolet"].flatMap((piece) => lamp(model, piece));
  const board = lamp(model, "led");
  const caps = model.tagged("button");
  let level = 0.5;
  return {
    tick(time, dt, { explode, calm }) {
      /* Rests at each end, as a hand would. */
      const wave = 0.5 - 0.5 * Math.cos(time * 0.8);
      const target = calm ? 1 : smooth(0.12, 0.88, wave);
      level += (target - level) * (calm ? 1 : Math.min(1, dt * 6));
      knob.node.quaternion.copy(knob.rest);
      knob.node.rotateOnAxis(Z, (0.5 - level) * 4.5 * (1 - explode));
      lights.forEach((light, i) => light(0.08 + 1.7 * smooth(i * 0.3 + 0.05, i * 0.3 + 0.22, level)));
      board.forEach((light) => light(calm || time % 1 < 0.5 ? 1.4 : 0.2));
      caps.forEach((button, i) => {
        /* The button for the light that has just come on is pressed for a moment. */
        const press = calm ? 0 : smooth(i * 0.3 + 0.02, i * 0.3 + 0.1, level) * (1 - smooth(i * 0.3 + 0.2, i * 0.3 + 0.3, level));
        for (const mesh of button.meshes) if (["green", "amber", "red"].includes(mesh.userData.material)) mesh.position.z = -2.4 * press;
      });
    },
  };
}
