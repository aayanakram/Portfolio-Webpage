import { Group, Vector3 } from "three";
import type { ObjectModel } from "../model.ts";
import { VIOLET } from "../materials.ts";
import type { Dress } from "./index.ts";
import { Extras, lamp, turnAbout, Z } from "./kit.ts";

const CUP = new Vector3(-65.2, -62, 218.4);
const HALF = 19;
/* How far the head turns towards the mug, in radians. */
const LOOK = -0.72;

/* The robot looks from the visitor to the mug in its hand, which its vision has found and named. */
export function humanoid(model: ObjectModel): Dress {
  const extras = new Extras(model);
  const found = new Group();
  found.position.copy(CUP);
  extras.group.add(found);
  const box = extras.corners(HALF, 1.5, VIOLET);
  const name = extras.label("Mug", 11);
  name.position.set(0, 0, HALF + 10);
  found.add(box, name);
  const head = model.tagged("head");
  const eyes = lamp(model, "eyes");
  const chest = lamp(model, "lamp");

  return {
    tick(time, _dt, { explode, reveal, calm }) {
      extras.fade(reveal, explode);
      /* Looks at the mug for most of each nine seconds. */
      const beat = time % 9;
      const away = calm ? 0 : Math.max(0, Math.min(1, Math.min(beat - 5.4, 8.6 - beat) * 1.4));
      const look = LOOK * (1 - away * away * (3 - 2 * away)) + (calm ? 0 : 0.03 * Math.sin(time * 0.9));
      const move = turnAbout([0, 0, 276], Z, look);
      for (const part of head) model.pose(part, move);
      const blink = !calm && (time % 3.7 < 0.12 || (time + 1.1) % 8.3 < 0.12);
      eyes.forEach((light) => light(blink ? 0.05 : 1.3));
      chest.forEach((light) => light(calm ? 1.2 : 1 + 0.4 * Math.sin(time * 2)));
      /* The frame tightens round the mug each time the robot looks back at it. */
      box.scale.setScalar(1 + away * 0.5);
      box.rotation.z = calm ? 0 : look * 0.25;
    },
  };
}
