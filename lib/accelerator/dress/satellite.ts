import { Color, MathUtils, Matrix4, Vector3 } from "three";
import { AMBER, BEAM } from "../materials.ts";
import type { ObjectModel } from "../model.ts";
import type { Dress } from "./index.ts";
import { Extras, smooth } from "./kit.ts";
import { level, microbit, WARNING } from "./microbit.ts";

/* The model shows the two as close as they come. This is how much further each one moves away, in millimetres. */
const AWAY = 38;
/* One round, in seconds: the two come close from the first to the second, and part again from the third to the last. */
const ROUND = 13;
const NEAR = [1.2, 5.4, 8.4, 12.6] as const;
/* How strong the signal is when the warning starts, 0 to 1. */
const TOO_CLOSE = 0.88;
/* The rings of radio around the pyramid and around the box: the smallest, and how much they grow. */
const AROUND = [102, 82];
const GROWTH = 40;
const PULSES = 3;

/* A pyramid and a box, two satellites with a micro:bit each. The micro:bits show how strong the other's signal is, and warn when it gets too strong because the two are too close. */
export function satellite(model: ObjectModel): Dress {
  const [[pyramid], [box], boards] = ["pyramid", "box", "board"].map((tag) => model.tagged(tag));
  const bodies = [pyramid, box];
  const apart = box.home.clone().sub(pyramid.home).normalize();

  const extras = new Extras(model);
  const [calmInk, alarmInk] = [model.tone.ink(BEAM), model.tone.ink(AMBER)];
  const paint = (color: Color, alarm: number) => color.lerpColors(calmInk, alarmInk, alarm);
  /* Around each satellite its signal, level with its floor. */
  const waves = bodies.map(() => Array.from({ length: PULSES }, () => extras.ring(0.982, 1, BEAM)));
  const lights = boards.map((part) => microbit(model, part));

  const shift = new Vector3();
  const move = new Matrix4();
  let seconds = 0;

  return {
    enter() {
      seconds = 0;
    },
    tick(time, dt, { explode, reveal, calm }) {
      const visible = extras.fade(reveal, explode);
      seconds += dt;
      const now = seconds % ROUND;
      /* With reduced motion the two stand close, with the warning on. */
      const near = calm ? 1 : smooth(NEAR[0], NEAR[1], now) - smooth(NEAR[2], NEAR[3], now);
      const alarm = smooth(TOO_CLOSE - 0.04, TOO_CLOSE + 0.04, near);
      const rows = alarm <= 0.5 ? level(1 + Math.round(4 * near)) : calm || time % 0.6 < 0.4 ? WARNING : level(0);

      bodies.forEach((part, i) => {
        shift.copy(apart).multiplyScalar((i ? AWAY : -AWAY) * (1 - near));
        if (!calm) shift.z += 2.5 * Math.sin(time * 0.8 + i * 2);
        move.makeTranslation(shift);
        model.pose(part, move);
        model.pose(boards[i], move);
        lights[i].show(rows);
        lights[i].fade(reveal);
        waves[i].forEach(({ mesh, material }, k) => {
          const along = calm ? (k + 1) / (PULSES + 0.5) : (time * MathUtils.lerp(0.16, 0.4, alarm) + (k + i * 0.5) / PULSES) % 1;
          mesh.position.copy(part.home).add(shift);
          mesh.scale.setScalar(AROUND[i] + along * GROWTH);
          paint(material.color, alarm);
          material.opacity = visible * MathUtils.lerp(0.5, 1.1, alarm) * Math.min(1, along * 5) * (1 - along);
        });
      });
    },
  };
}
