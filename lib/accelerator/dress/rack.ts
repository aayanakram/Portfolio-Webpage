import type { ObjectModel } from "../model.ts";
import { AMBER, BEAM, VIOLET } from "../materials.ts";
import type { Dress } from "./index.ts";
import { chance, Extras, lamp, Screen, X, type Point } from "./kit.ts";

/* Patch cables, drive and network lights, the power unit's screen, and turning fans. */
export function rack(model: ObjectModel): Dress {
  const extras = new Extras(model);
  /* Twelve cables from the patch panel down to the switch, each hanging a little differently. */
  const FRONT = -75.6;
  const socket = (i: number) => -53.5 + i * 4 + Math.floor(i / 6) * 1.6;
  const colors = [BEAM, BEAM, AMBER, BEAM, VIOLET, BEAM];
  for (let k = 0; k < 12; k++) {
    const [from, to] = [socket(k * 2), socket(k * 2 + (k % 3 === 0 ? 1 : 0))];
    const sag = 9 + chance(k) * 5;
    const points: Point[] = [
      [from, FRONT + 0.6, 213.6],
      [from, FRONT - 6, 213],
      [(from + to) / 2 + (chance(k + 40) - 0.5) * 5, FRONT - sag, 201],
      [to, FRONT - 6, 191.8],
      [to, FRONT + 0.6, 191.4],
    ];
    extras.wire(points, 1.5, colors[k % colors.length]);
  }

  const drives = lamp(model, "lamp");
  const states = lamp(model, "state");
  const fans = model.pieces.get("blades") ?? [];
  const [power] = model.tagged("power");
  const screen = new Screen(model, power, [33, 13], 14, (mesh) => {
    mesh.rotateOnAxis(X, Math.PI / 2);
    mesh.position.set(28, -2.86, 18.25);
  });
  screen.draw((c, w, h) => {
    c.fillStyle = "#060b22";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#e8ecf8";
    c.font = "600 4px Inter, system-ui, sans-serif";
    c.fillText("100%", 2.2, 8);
    for (let i = 0; i < 6; i++) {
      c.fillStyle = i < 5 ? AMBER : BEAM;
      c.fillRect(14 + i * 2.9, 3.4, 2, 6.2);
    }
  });

  return {
    tick(time, dt, { explode, reveal, calm }) {
      extras.fade(reveal, explode);
      screen.fade(reveal);
      drives.forEach((light, i) => {
        /* Each light holds on or off for a short beat of its own. */
        const beat = Math.floor(time * (5 + chance(i) * 6) + i * 3.7);
        light(calm || chance(beat * 1.7 + i) > 0.42 ? 1.5 : 0.12);
      });
      states.forEach((light, i) => light(calm || i % 2 === 0 || time % 2 < 1 ? 1.3 : 0.15));
      for (const fan of fans) fan.rotation.z -= calm ? 0 : dt * 11 * (1 - explode * 0.85);
    },
  };
}
