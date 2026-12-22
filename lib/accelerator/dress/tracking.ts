import type { ObjectModel } from "../model.ts";
import { BEAM } from "../materials.ts";
import type { Dress, Size } from "./index.ts";
import { Extras, lamp, Screen, X } from "./kit.ts";
import { TrackView } from "./tracks.ts";

const RADAR = { at: [226, 34, 74], turn: (26 * Math.PI) / 180 };
const PULSES = 3;

/* A laptop that shows drones being tracked, and the small radar beside it that sends out pulses. */
export function tracking(model: ObjectModel, size: Size): Dress {
  const small = size === "small";
  const [display] = model.tagged("lid");
  const screen = new Screen(model, display, [326, 206], small ? 2 : 5, (mesh) => {
    mesh.rotateOnAxis(X, Math.PI / 2);
    mesh.position.set(0, -0.1, 120);
  });
  const view = new TrackView();
  const extras = new Extras(model);
  const pulses = Array.from({ length: PULSES }, () => {
    const { mesh, material } = extras.ring(0.9, 1, BEAM);
    mesh.rotation.order = "ZXY";
    mesh.rotation.set(Math.PI / 2, 0, RADAR.turn);
    return { mesh, material };
  });
  const power = lamp(model, "lamp");
  let drawn = -1;

  return {
    tick(time, _dt, { explode, reveal, calm }) {
      const shown = extras.fade(reveal, explode);
      screen.fade(reveal);
      pulses.forEach(({ mesh, material }, i) => {
        const along = calm ? (i + 0.6) / PULSES : (time * 0.5 + i / PULSES) % 1;
        const out = 14 + along * 74;
        mesh.position.set(RADAR.at[0] + Math.sin(RADAR.turn) * out, RADAR.at[1] - Math.cos(RADAR.turn) * out, RADAR.at[2]);
        mesh.scale.setScalar(16 + along * 24);
        material.opacity = shown * 0.8 * Math.min(1, along * 6) * (1 - along) ** 1.4;
      });
      power.forEach((light) => light(calm || time % 2 < 1 ? 1.5 : 0.4));
      const frame = calm ? 0 : Math.floor(time * (small ? 15 : 30));
      if (frame === drawn) return;
      drawn = frame;
      screen.draw((c, w, h) => view.paint(c, w, h, calm ? 0 : time, small));
    },
  };
}
