import { Matrix4, Vector3 } from "three";
import type { ObjectModel, Part } from "../model.ts";
import { BEAM } from "../materials.ts";
import type { Dress } from "./index.ts";
import { Extras, lamp, smooth, turnAbout, X, Z } from "./kit.ts";

/*
 * How far each joint is bent, in degrees from where the model has it: three for
 * each finger, from the index to the little one, then for the thumb how far its
 * base has swung over the palm and how far its two joints are bent.
 */
type Grip = [index: number[], middle: number[], ring: number[], little: number[], thumb: number[]];
const REST: Grip = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
const OPEN: Grip = [[-12, -14, -8], [-17, -18, -10], [-23, -24, -13], [-28, -28, -16], [-8, -8, -6]];
/* The grips that a hand chooses between: round something thick, between thumb and two fingers, and with the fingertips of two. */
const ROUND: Grip = [[38, 42, 26], [36, 38, 24], [30, 32, 22], [24, 26, 18], [46, 14, 14]];
const THREE: Grip = [[36, 28, 12], [32, 24, 10], [36, 38, 22], [30, 32, 20], [52, 12, 12]];
const TIPS: Grip = [[38, 32, 14], [-6, -8, -4], [-10, -12, -6], [-14, -14, -8], [44, 14, 12]];
/* Opens, looks, takes hold, and opens again. */
const TURNS: Grip[] = [REST, OPEN, ROUND, OPEN, THREE, OPEN, TIPS, OPEN];
const EACH = 2.6;
const MOVES = 1;
const PULSES = 3;
const DEGREE = Math.PI / 180;

/* The hand opens, its palm camera looks, and it closes in the grip that suits, one after another. */
export function bionic(model: ObjectModel): Dress {
  const extras = new Extras(model);
  const fingers = [0, 1, 2, 3, 4].map((finger) => [0, 1, 2].map((link) => model.tagged(`f${finger}${link}`)[0]));
  const [camera] = model.tagged("camera");
  const light = lamp(model, "light");
  const seen = Array.from({ length: PULSES }, () => extras.ring(0.955, 1, BEAM));
  const axis = (part: Part, of: Vector3) => of.clone().applyQuaternion(part.rest);
  /* The palm looks along its own -y, and the arm runs along its z. */
  const out = axis(camera, new Vector3(0, -1, 0));
  const arm = axis(camera, Z);
  for (const { mesh } of seen) mesh.quaternion.setFromUnitVectors(Z, out);
  const move = new Matrix4();
  const next = new Matrix4();

  const bend = (part: Part, about: Vector3, degrees: number) => turnAbout(part.home.toArray(), about, degrees * DEGREE, next);

  return {
    tick(time, _dt, { explode, reveal, calm }) {
      const shown = extras.fade(reveal, explode);
      const turn = calm ? 0 : Math.floor(time / EACH);
      const into = calm ? EACH : time % EACH;
      const from = TURNS[(turn + TURNS.length - 1) % TURNS.length];
      const to = TURNS[turn % TURNS.length];
      fingers.forEach((links, finger) => {
        /* The fingers follow one another a little, as they do on a hand. */
        const done = calm ? 1 : smooth(finger * 0.07, finger * 0.07 + MOVES, into);
        const angle = (joint: number) => from[finger][joint] + (to[finger][joint] - from[finger][joint]) * done;
        move.identity();
        links.forEach((part, link) => {
          if (finger === 4 && link === 0) move.multiply(bend(part, arm, -angle(0)));
          else move.multiply(bend(part, axis(part, X), angle(link)));
          model.pose(part, move);
        });
      });

      /* It looks while the hand is open. */
      const looks = calm ? 0.7 : to === OPEN ? smooth(0.3, 1, into) : 1 - smooth(0, 0.6, into);
      seen.forEach(({ mesh, material }, i) => {
        const along = calm ? (i + 0.5) / PULSES : (time * 0.55 + i / PULSES) % 1;
        mesh.position.copy(camera.home).addScaledVector(out, 8 + along * 92);
        mesh.scale.setScalar(9 + along * 40);
        material.opacity = shown * looks * 0.7 * Math.min(1, along * 6) * (1 - along) ** 1.2;
      });
      light.forEach((set) => set(0.7 + 0.9 * looks));
    },
  };
}
