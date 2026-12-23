import type { ObjectModel } from "../model.ts";
import type { Dress } from "./index.ts";
import { turnAbout, Z } from "./kit.ts";

const SECONDS = 0.85;
/* Radians to each side at the first shake. */
const SWING = 0.2;

/* A solid cube. Anyone who tries to open it gets a shake of the whole thing for a no. */
export function box(model: ObjectModel): Dress {
  let left = 0;
  const refuse = () => {
    left = SECONDS;
    return true;
  };
  return {
    greet: refuse,
    press: refuse,
    tick(_time, dt, { calm }) {
      left = Math.max(0, left - dt);
      const done = 1 - left / SECONDS;
      const swing = calm ? 0 : SWING * Math.sin(done * Math.PI * 6) * (1 - done) ** 0.7;
      const move = turnAbout([0, 0, 0], Z, swing);
      for (const part of model.parts) model.pose(part, move);
    },
  };
}
