import { Vector3 } from "three";
import type { ObjectModel } from "../model.ts";
import { AMBER, BEAM } from "../materials.ts";
import type { Dress } from "./index.ts";
import { chance, Extras, lamp, smooth } from "./kit.ts";

const GAS = 26;
const BUNCHES = 5;

/* The last gas molecules find their way down into the pump, while a beam passes through the copper screen. */
export function vacuum(model: ObjectModel): Dress {
  const extras = new Extras(model);
  const beam = extras.glow(BEAM);
  extras.trail(extras.curve([[-200, 0, 0], [0, 0, 0], [200, 0, 0]]), 3, beam, 8);
  const bunch = extras.beads(BUNCHES, "#ffffff");
  const gas = extras.beads(GAS, AMBER);
  const gauge = lamp(model, "lamp");
  const at = new Vector3();

  return {
    tick(time, _dt, { explode, reveal, calm }) {
      const shown = extras.fade(reveal, explode);
      beam.opacity = shown * 0.75;
      for (let i = 0; i < BUNCHES; i++) {
        const along = calm ? (i + 0.5) / BUNCHES : (time * 0.55 + i / BUNCHES) % 1;
        bunch(i, at.set(-200 + along * 400, 0, 0), 2.6 * Math.min(1, along * 8, (1 - along) * 8));
      }
      for (let i = 0; i < GAS; i++) {
        const life = calm ? i / GAS : i / GAS + time * 0.09;
        const age = life % 1;
        /* Each time round, a molecule starts somewhere else. */
        const which = i + GAS * Math.floor(life);
        const [a, b, d] = [chance(which * 3), chance(which * 3 + 1), chance(which * 3 + 2)];
        const pull = smooth(0.35, 1, age);
        const drift = calm ? 0 : 6 * Math.sin(time * (1 + a) + i);
        /* In front of the screen, where the wall is cut away, and then into the opening below. */
        at.set((a * 190 - 95 + drift) * (1 - pull) + (a - 0.5) * 60 * pull, (-32 - b * 34) * (1 - pull) + (b - 0.5) * 50 * pull, (d * 84 - 26 + drift) * (1 - pull) - 118 * pull);
        gas(i, at, 2.1 * Math.min(1, age * 8, (1 - age) * 10));
      }
      gauge.forEach((light) => light(calm ? 1.2 : 1 + 0.6 * Math.sin(time * 1.4)));
    },
  };
}
