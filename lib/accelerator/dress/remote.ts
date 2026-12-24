import { MathUtils, Matrix4, QuadraticBezierCurve3, Vector3 } from "three";
import { BEAM, SPARK } from "../materials.ts";
import type { ObjectModel, Part } from "../model.ts";
import type { Dress } from "./index.ts";
import { Extras, lamp, type Point, turnAbout, X } from "./kit.ts";
import { LEFT, microbit, SENT, TICK, WAITING } from "./microbit.ts";

/* The front face of the pyramid, which has a square base and edges of 180 mm, leans back by this much. The door turns about a pin 65.5 mm up that face, whose foot is this far from the middle. */
const LEAN = Math.acos(1 / Math.sqrt(3));
const FOOT = 180 / 2;
const PIN = new Vector3(0, 65.5, 0).applyAxisAngle(X, LEAN).add(new Vector3(0, -FOOT, 0));
const OUT = new Vector3(0, -Math.sin(LEAN), Math.cos(LEAN));
/* On a micro:bit, drawn flat about its middle: the lights, and the left button with how far it goes in. */
const LIGHTS = new Vector3(0, 4, 2);
const BUTTON = new Vector3(-19.5, 4, 6);
const PUSH = new Vector3(0, 0, -1.4);
/* From the battery case behind the micro:bit over its upper edge to its plug. */
const LEADS = [10.8, 13.2].map((x): Point[] => [[x + 5, 13, -9], [x + 5, 20, -10], [x + 3, 27, -8], [x, 25, -4], [x, 19, -3]]);

/* Seconds for the signal to get there, and for the door to turn half round. Together they are no longer than an object moves after a press while its movement is paused. */
const TRAVEL = 0.45;
const TURN = 1;
/* Seconds that the button stays in. */
const HELD = 0.25;
const BEADS = 7;
const RINGS = 3;

/* The pyramid satellite and a micro:bit apart from it. Each press on the micro:bit's left button sends a signal that turns the door half round: open, and then on until it is closed again. */
export function remote(model: ObjectModel): Dress {
  const [[button], [hand], [door], [pyramid], [board]] = ["button", "remote", "door", "pyramid", "board"].map((tag) => model.tagged(tag));
  const place = (part: Part, at: Vector3) => at.clone().applyQuaternion(part.rest).add(part.home);

  const extras = new Extras(model);
  LEADS.forEach((lead, i) => extras.bundle([lead.map((at) => place(hand, new Vector3(...at)).toArray())], 1.5, i ? "#1d2028" : "#a8413a", 24, 7));
  const rings = Array.from({ length: RINGS }, () => extras.ring(0.975, 1, BEAM));
  const hint = extras.ring(0.84, 1, SPARK);
  hint.mesh.position.copy(place(hand, BUTTON));
  hint.mesh.quaternion.copy(hand.rest);
  const bead = extras.beads(BEADS, SPARK);
  const [mine, theirs] = [hand, board].map((part) => microbit(model, part));
  const [inside] = lamp(model, "light");

  const from = place(hand, LIGHTS);
  const to = place(board, LIGHTS);
  const path = new QuadraticBezierCurve3(from, from.clone().lerp(to, 0.5).add(new Vector3(0, -50, 45)), to);
  const pin = place(door, PIN).toArray();
  const outward = OUT.clone().applyQuaternion(door.rest);
  const push = PUSH.clone().applyQuaternion(button.rest);
  const [move, turn, shift] = [new Matrix4(), new Matrix4(), new Vector3()];

  let presses = 0;
  /* Seconds since the last press. */
  let since = Infinity;
  /* Half turns that the door has made. */
  let turned = 0;

  return {
    press(part) {
      if (part !== button && part !== hand) return false;
      presses++;
      since = 0;
      return true;
    },
    tick(time, dt, { explode, reveal, calm }) {
      const visible = extras.fade(reveal, explode);
      since += dt;
      turned = calm ? presses : Math.min(presses - (since < TRAVEL ? 1 : 0), turned + dt / TURN);
      const angle = Math.floor(turned) + MathUtils.smoothstep(turned % 1, 0, 1);

      shift.set(0, 0, calm ? 0 : 2.5 * Math.sin(time * 0.8));
      move.makeTranslation(shift);
      model.pose(pyramid, move);
      model.pose(board, move);
      model.pose(door, turnAbout(pin, outward, -angle * Math.PI, turn).premultiply(move));
      model.pose(button, move.makeTranslation(shift.copy(push).multiplyScalar(MathUtils.smoothstep(since, 0, 0.06) * (1 - MathUtils.smoothstep(since, HELD, HELD + 0.12)))));
      inside(0.15 + 3 * Math.abs(Math.sin((angle * Math.PI) / 2)));

      const sending = !calm && since < TRAVEL + TURN;
      mine.show(sending ? SENT : LEFT);
      theirs.show(Math.round(angle) % 2 ? TICK : WAITING);
      mine.fade(reveal);
      theirs.fade(reveal);

      /* The button asks to be pressed. */
      const beat = calm ? 0.35 : (time * 0.7) % 1;
      hint.mesh.scale.setScalar(5 + 7 * beat);
      hint.material.opacity = sending ? 0 : visible * (calm ? 0.8 : Math.min(1, beat * 6) * (1 - beat));

      const way = since / TRAVEL;
      for (let i = 0; i < BEADS; i++) {
        const along = way * 1.25 - i * 0.04;
        const flying = !calm && along > 0 && along < 1;
        bead(i, path.getPoint(MathUtils.clamp(along, 0, 1), shift), flying ? 3.4 - i * 0.4 : 0);
      }
      rings.forEach(({ mesh, material }, i) => {
        const along = MathUtils.clamp((since - i * 0.16) / 0.9, 0, 1);
        mesh.position.copy(hand.home);
        mesh.scale.setScalar(36 + 50 * along);
        material.opacity = sending ? visible * Math.min(1, along * 6) * (1 - along) : 0;
      });
    },
  };
}
