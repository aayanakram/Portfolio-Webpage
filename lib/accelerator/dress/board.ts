import type { ObjectModel } from "../model.ts";
import type { Dress } from "./index.ts";
import { lamp } from "./kit.ts";

/* The status light double-blinks as flight controllers do, and the power light stays on. */
export function board(model: ObjectModel): Dress {
  const status = lamp(model, "led");
  const power = lamp(model, "power");
  return {
    tick(time, _dt, { calm }) {
      const phase = time % 1.6;
      status.forEach((light) => light(calm || phase < 0.1 || (phase > 0.24 && phase < 0.34) ? 1.8 : 0.12));
      power.forEach((light) => light(1.1));
    },
  };
}
