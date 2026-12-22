import { Matrix4, Vector3 } from "three";
import type { ObjectModel } from "../model.ts";
import type { Dress, Size } from "./index.ts";
import { chance, Extras, turnAbout, Z } from "./kit.ts";

const STACKS = [82, 102].map((x) => new Vector3(x, 34, 113));
const RISE = 74;
const SECONDS = 6.5;
/* The belt's ends, with the distance after which the crates repeat. */
const BELT = { from: -73, length: 102, speed: 8 };

/* The automated line at work behind the glass, and nothing but clear steam from the stacks. */
export function factory(model: ObjectModel, size: Size): Dress {
  model.include([76, 34, 178], [122, 34, 178]);
  const extras = new Extras(model);
  const each = size === "small" ? 9 : 16;
  const puff = extras.puffs(STACKS.length * each, model.tone.steam);
  const crates = model.tagged("crate");
  const robots = model.tagged("robot");
  const slide = new Matrix4();
  const at = new Vector3();

  return {
    tick(time, _dt, { explode, reveal, calm }) {
      extras.fade(reveal, explode);
      const now = calm ? 2 : time;
      STACKS.forEach((top, s) => {
        for (let k = 0; k < each; k++) {
          const life = now / SECONDS + k / each + s * 0.37;
          const age = life % 1;
          const seed = chance(k * 7 + s * 131 + Math.floor(life));
          const wide = 3.6 + 21 * age ** 0.9;
          at.copy(top);
          at.x += 26 * age ** 1.7 + (seed - 0.5) * 9 * age;
          at.y += 5 * Math.sin(seed * 40 + age * 3) * age;
          at.z += RISE * age ** 0.86;
          puff(s * each + k, at, wide, 0.6 * Math.min(1, age * 14) * (1 - age) ** 2.6, seed);
        }
      });
      crates.forEach((part, i) => {
        const x = BELT.from + ((i * 17 + 3 + now * BELT.speed) % BELT.length);
        model.pose(part, slide.makeTranslation(x - part.home.x, 0, 0));
        /* They come and go behind the walls at both ends. */
        part.node.scale.setScalar(Math.max(0.001, Math.min(1, (x - BELT.from) / 6, (BELT.from + BELT.length - x) / 6)));
      });
      robots.forEach((part, i) => model.pose(part, turnAbout(part.home.toArray(), Z, calm ? 0.2 : 0.8 * Math.sin(now * 0.9 + i * 2.1))));
    },
  };
}
