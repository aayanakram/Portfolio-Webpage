import { Color, MathUtils, Matrix4, QuadraticBezierCurve3, Vector3 } from "three";
import type { ObjectModel, Part } from "../model.ts";
import { AMBER, BEAM, SPARK } from "../materials.ts";
import type { Dress } from "./index.ts";
import { Extras, lamp, Screen, smooth, turnAbout, X } from "./kit.ts";

/* The front face of the pyramid, a tetrahedron with edges of 180 mm: how far its foot is from the middle, and how far it leans back. */
const FOOT = 180 / (2 * Math.sqrt(3));
const LEAN = Math.acos(1 / 3);
/* As in the model: the pin that the door turns about, 84 mm up that face, and on a micro:bit, drawn flat about its middle, the lights and the left button. */
const PIN = new Vector3(0, 84, 0).applyAxisAngle(X, LEAN).add(new Vector3(0, -FOOT, 0));
const OUT = new Vector3(0, -Math.sin(LEAN), Math.cos(LEAN));
const LIGHTS = new Vector3(0, 4, 2);
const BUTTON = new Vector3(-19.5, 4, 6);
/* The beads fly past the front of both, this far out on the middle of their way. */
const FRONT = new Vector3(0, -110, 0);

/* The model shows the two as close as they come. This is how much further each one moves away. */
const AWAY = 38;
/* One round, in seconds: a press on the box opens the door of the pyramid, a second one turns it on until it is closed again, then the two come close and part. */
const ROUND = 20;
const PRESSES = [1.6, 6.4];
const TRAVEL = 1;
const TURN = 1.5;
const NEAR = [9.4, 13, 15.8, 19.4] as const;
/* How strong the signal is when the warning starts, 0 to 1. */
const TOO_CLOSE = 0.88;
/* The smallest ring around the pyramid and around the box. */
const AROUND = [102, 82];
const PULSES = 3;
const BEADS = 7;

/* What the 25 lights of a micro:bit show. */
const LEFT = ["..#..", ".#...", "#####", ".#...", "..#.."];
const TICK = [".....", "....#", "...#.", "#.#..", ".#..."];
const WARNING = ["..#..", "..#..", "..#..", ".....", "..#.."];
const strength = (rows: number) => Array.from({ length: 5 }, (_, i) => (i >= 5 - rows ? "#####" : "....."));

function lights(context: CanvasRenderingContext2D, rows: string[]) {
  rows.forEach((row, y) =>
    [...row].forEach((dot, x) => {
      if (dot !== "#") return;
      const [cx, cy] = [2.3 + x * 4.6, 2.3 + y * 4.6];
      const glow = context.createRadialGradient(cx, cy, 0, cx, cy, 2.3);
      glow.addColorStop(0, "rgb(255 176 92 / 0.95)");
      glow.addColorStop(1, "rgb(255 176 92 / 0)");
      context.fillStyle = glow;
      context.fillRect(cx - 2.3, cy - 2.3, 4.6, 4.6);
      context.fillStyle = "#ffdcae";
      context.fillRect(cx - 1.2, cy - 1.6, 2.4, 3.2);
    }),
  );
}

/* A pyramid and a box, two satellites with a micro:bit each. A button on the box turns the door of the pyramid, and both warn when the signal between them gets too strong. */
export function satellite(model: ObjectModel): Dress {
  const [[pyramid], [box], [door], boards, buttons] = ["pyramid", "box", "door", "board", "button"].map((tag) => model.tagged(tag));
  const bodies = [pyramid, box];
  const apart = box.home.clone().sub(pyramid.home).normalize();
  const place = (part: Part, at: Vector3) => at.clone().applyQuaternion(part.rest).add(part.home);

  const extras = new Extras(model);
  const [calmInk, alarmInk] = [model.tone.ink(BEAM), model.tone.ink(AMBER)];
  const paint = (color: Color, alarm: number) => color.lerpColors(calmInk, alarmInk, alarm);
  /* Around each satellite its signal, level with its floor. A press goes from one to the other as a row of beads. */
  const waves = bodies.map(() => Array.from({ length: PULSES }, () => extras.ring(0.982, 1, BEAM)));
  const bead = extras.beads(BEADS, SPARK);
  const touch = extras.ring(0.8, 1, SPARK);
  touch.mesh.quaternion.copy(buttons[1].rest);

  const screens = boards.map((part) => new Screen(model, part, [23, 23], 9, (mesh) => mesh.position.copy(LIGHTS)));
  const shown = ["", ""];
  const show = (i: number, rows: string[]) => {
    const key = rows.join("");
    if (key === shown[i]) return;
    shown[i] = key;
    screens[i].draw((context) => lights(context, rows));
  };
  const [inside] = lamp(model, "light");

  const button = place(buttons[1], BUTTON);
  const path = new QuadraticBezierCurve3();
  const arrival = place(boards[0], LIGHTS);
  const shifts = bodies.map(() => new Vector3());
  const pin = place(door, PIN).toArray() as [number, number, number];
  const outward = OUT.clone().applyQuaternion(door.rest);
  const inward = new Vector3(0, 0, -1.4).applyQuaternion(buttons[1].rest);
  const [move, turn, push] = [new Matrix4(), new Matrix4(), new Vector3()];
  let seconds = 0;

  return {
    enter() {
      seconds = 0;
    },
    tick(time, dt, { explode, reveal, calm }) {
      const visible = extras.fade(reveal, explode);
      seconds += dt;
      const now = seconds % ROUND;
      /* With reduced motion the two stand close, with the warning on and the door open. */
      const near = calm ? 1 : smooth(NEAR[0], NEAR[1], now) - smooth(NEAR[2], NEAR[3], now);
      const alarm = smooth(TOO_CLOSE - 0.04, TOO_CLOSE + 0.04, near);
      const opened = calm ? 0.5 : PRESSES.reduce((sum, at) => sum + 0.5 * smooth(0, TURN, now - at - TRAVEL), 0);
      const pressed = calm ? 0 : Math.max(...PRESSES.map((at) => smooth(0, 0.12, now - at) * (1 - smooth(0.35, 0.5, now - at))));

      bodies.forEach((part, i) => {
        const shift = shifts[i].copy(apart).multiplyScalar((i ? AWAY : -AWAY) * (1 - near));
        if (!calm) shift.z += 2.5 * Math.sin(time * 0.8 + i * 2);
        move.makeTranslation(shift);
        model.pose(part, move);
        model.pose(boards[i], move);
        if (part === pyramid) model.pose(door, turnAbout(pin, outward, -opened * Math.PI * 2, turn).premultiply(move));
        model.pose(buttons[i], part === box ? move.makeTranslation(push.copy(shift).addScaledVector(inward, pressed)) : move);
      });

      inside(0.15 + 3 * Math.sin(Math.PI * opened));

      /* The micro:bits: the strength of the other's signal, an arrow for the press, a tick once the door is open, and the warning. */
      const since = PRESSES.map((at) => now - at).find((after) => after >= 0 && after < TRAVEL);
      const warn = alarm > 0.5 ? (calm || time % 0.6 < 0.4 ? WARNING : strength(0)) : null;
      const bars = strength(1 + Math.round(4 * near));
      show(0, warn ?? (!calm && opened > 0.49 && opened < 0.51 ? TICK : bars));
      show(1, warn ?? (!calm && since !== undefined ? LEFT : bars));
      for (const screen of screens) screen.fade(reveal);

      waves.forEach((rings, i) =>
        rings.forEach(({ mesh, material }, k) => {
          const along = calm ? (k + 1) / (PULSES + 0.5) : (time * MathUtils.lerp(0.16, 0.4, alarm) + (k + i * 0.5) / PULSES) % 1;
          mesh.position.copy(bodies[i].home).add(shifts[i]);
          mesh.scale.setScalar(AROUND[i] + along * 40);
          paint(material.color, alarm);
          material.opacity = visible * MathUtils.lerp(0.5, 1.1, alarm) * Math.min(1, along * 5) * (1 - along);
        }),
      );
      const way = (since ?? 0) / TRAVEL;
      path.v0.copy(button).add(shifts[1]);
      path.v2.copy(arrival).add(shifts[0]);
      path.v1.copy(path.v0).lerp(path.v2, 0.5).add(FRONT);
      for (let i = 0; i < BEADS; i++) {
        const along = way * 1.25 - i * 0.04;
        const flying = !calm && since !== undefined && along > 0 && along < 1;
        bead(i, path.getPoint(MathUtils.clamp(along, 0, 1), push), flying ? 3.8 - i * 0.45 : 0);
      }
      touch.mesh.position.copy(path.v0);
      touch.mesh.scale.setScalar(5 + 9 * way);
      touch.material.opacity = !calm && since !== undefined ? visible * (1 - way) : 0;
    },
  };
}
