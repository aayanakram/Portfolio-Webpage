import type { ObjectModel } from "../model.ts";
import type { Dress } from "./index.ts";
import { lamp, turnAbout, Z } from "./kit.ts";

const SECONDS = 0.85;
/* Radians to each side at the first shake. */
const SWING = 0.2;

/* Sealed. Anyone who tries to open it gets a shake of the whole box for a no, and its light flashes. */
export function box(model: ObjectModel): Dress {
  const light = lamp(model, "light");
  let left = 0;
  const refuse = () => {
    left = SECONDS;
    return true;
  };
  return {
    greet: refuse,
    press: refuse,
    tick(time, dt, { calm }) {
      left = Math.max(0, left - dt);
      const done = 1 - left / SECONDS;
      const swing = calm ? 0 : SWING * Math.sin(done * Math.PI * 6) * (1 - done) ** 0.7;
      const move = turnAbout([0, 0, 0], Z, swing);
      for (const part of model.parts) model.pose(part, move);
      const breath = calm ? 1 : 0.75 + 0.35 * Math.sin(time * 1.6);
      light.forEach((set) => set(left > 0 ? 3.2 : breath));
    },
  };
}
