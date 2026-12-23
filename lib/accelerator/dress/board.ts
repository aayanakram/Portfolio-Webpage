import type { ObjectModel } from "../model.ts";
import type { Dress } from "./index.ts";
import { lamp } from "./kit.ts";

/* The row of amber lights stays on, and the two blue ones double-blink as flight controllers do. */
export function board(model: ObjectModel): Dress {
  const power = lamp(model, "led");
  const status = lamp(model, "signal");
  return {
    tick(time, _dt, { calm }) {
      const phase = time % 1.6;
      status.forEach((light) => light(calm || phase < 0.1 || (phase > 0.24 && phase < 0.34) ? 2 : 0.15));
      power.forEach((light) => light(1.1));
    },
  };
}
