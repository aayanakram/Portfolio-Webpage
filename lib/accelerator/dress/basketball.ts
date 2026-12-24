import type { ObjectModel } from "../model.ts";
import type { Dress } from "./index.ts";
import { turnAbout } from "./kit.ts";
import { Vector3 } from "three";

/* It leans a little and spins, as on a fingertip. */
const AXIS = new Vector3(0.34, -0.12, 1).normalize();
/* Radians a second. */
const SPEED = 0.55;

export function basketball(model: ObjectModel): Dress {
  const [ball] = model.tagged("ball");
  return {
    tick: (time, _dt, { calm }) => model.pose(ball, turnAbout([0, 0, 0], AXIS, 0.5 + (calm ? 0 : time * SPEED))),
  };
}
