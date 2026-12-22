import { Matrix4 } from "three";
import type { ObjectModel } from "../model.ts";
import type { Dress } from "./index.ts";
import { lamp, smooth, turnAbout, Y, Z, type Point } from "./kit.ts";

/* The joints in the exported pose. */
const SHOULDER: Point = [0, 0, 92];
const ELBOW: Point = [-46, 0, 206];
const WRIST: Point = [64, 0, 252];

/* Slow movement at every joint, each link carrying the ones after it. */
export function robot(model: ObjectModel): Dress {
  const power = lamp(model, "lamp");
  const links = ["yaw", "upper", "elbow", "fore", "wrist", "grip", "leaf"].map((tag) => model.tagged(tag)[0]);
  const [base, upper, elbow, fore, wrist, grip, leaf] = links;
  const move = new Matrix4();
  const step = new Matrix4();

  return {
    tick(time, _dt, { explode, calm }) {
      const size = calm ? 0 : 1 - smooth(0, 0.6, explode);
      const swing = (pace: number, shift: number, reach: number) => reach * size * Math.sin(time * pace + shift);
      model.pose(base, turnAbout([0, 0, 0], Z, swing(0.42, 0, 0.5), move));
      model.pose(upper, move.multiply(turnAbout(SHOULDER, Y, swing(0.56, 1, 0.13), step)));
      model.pose(elbow, move);
      model.pose(fore, move.multiply(turnAbout(ELBOW, Y, swing(0.7, 2.2, 0.17), step)));
      model.pose(wrist, move);
      model.pose(grip, move.multiply(turnAbout(WRIST, Y, swing(0.9, 0.6, 0.2), step)));
      /* The leaf trembles a little as the arm moves. */
      model.pose(leaf, move.multiply(turnAbout([110, 0, 210], Y, swing(3.1, 0, 0.035), step)));
      power.forEach((light) => light(1.3));
    },
  };
}
