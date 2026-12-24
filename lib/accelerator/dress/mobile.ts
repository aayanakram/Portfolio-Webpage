import { Matrix4, Vector3 } from "three";
import { AMBER } from "../materials.ts";
import type { ObjectModel } from "../model.ts";
import type { Dress } from "./index.ts";
import { chance, Screen, smooth } from "./kit.ts";

/* The display, in millimetres, held sideways. */
const SIZE: [number, number] = [143.4, 66.4];
/* Seconds that one round takes. */
const ROUND = 24;
const RIVALS = 26;

/* A made-up game seen from above: a squad of four stays inside a circle that closes, while the others drop out. */
export function mobile(model: ObjectModel): Dress {
  const [display] = model.tagged("display");
  const screen = new Screen(model, display, SIZE, 8, (mesh) => {
    /* The phone is modelled upright, so the picture lies along its long side. */
    mesh.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(new Vector3(0, 0, 1), new Vector3(-1, 0, 0), new Vector3(0, -1, 0)));
    mesh.position.set(0, -3.46, 75);
  });

  const paint = (c: CanvasRenderingContext2D, w: number, h: number, time: number) => {
    const round = Math.floor(time / ROUND);
    const t = (time % ROUND) / ROUND;
    c.save();
    c.beginPath();
    c.roundRect(0, 0, w, h, 8);
    c.clip();
    c.fillStyle = "#0a1020";
    c.fillRect(0, 0, w, h);

    const [x, y] = [w * 0.5 + Math.sin(t * 2.2) * 4, h * 0.5 + Math.cos(t * 1.7) * 2];
    const zone = 58 - 40 * smooth(0.06, 0.86, t);
    c.fillStyle = "#1b2d59";
    c.beginPath();
    c.arc(x, y, zone, 0, 7);
    c.fill();

    /* A map's lines, over both. */
    c.strokeStyle = "rgba(159, 177, 220, 0.16)";
    c.lineWidth = 0.35;
    c.beginPath();
    for (let i = 1; i < 14; i++) {
      c.moveTo((i * w) / 14, 0);
      c.lineTo((i * w) / 14, h);
    }
    for (let i = 1; i < 7; i++) {
      c.moveTo(0, (i * h) / 7);
      c.lineTo(w, (i * h) / 7);
    }
    c.stroke();
    c.strokeStyle = "#dfe7ff";
    c.lineWidth = 0.9;
    c.beginPath();
    c.arc(x, y, zone, 0, 7);
    c.stroke();

    /* Everyone drifts towards the middle of the circle. */
    let left = 0;
    for (let i = 0; i < RIVALS; i++) {
      const seed = round * RIVALS + i;
      const out = 0.12 + 0.76 * chance(seed + 0.3);
      const angle = chance(seed) * Math.PI * 2 + t * 0.7;
      const far = zone * (0.42 + 0.5 * chance(seed + 0.7));
      const gone = smooth(out, out + 0.03, t);
      if (gone < 1) left++;
      c.globalAlpha = (1 - gone) * 0.85;
      c.fillStyle = "#8d9bbd";
      c.beginPath();
      c.arc(x + Math.cos(angle) * far, y + Math.sin(angle) * far, 1.25 + gone * 2.5, 0, 7);
      c.fill();
    }
    c.globalAlpha = 1;
    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI) / 2 + 0.5 + t * 1.6;
      const near = 5.2 + Math.sin(t * 9 + i) * 0.9;
      c.fillStyle = i ? "#ffffff" : AMBER;
      c.beginPath();
      c.arc(x + Math.cos(angle) * near, y + Math.sin(angle) * near, 1.9, 0, 7);
      c.fill();
    }

    /* Where the thumbs go. */
    c.strokeStyle = "rgba(255, 255, 255, 0.42)";
    c.fillStyle = "rgba(255, 255, 255, 0.24)";
    c.lineWidth = 0.6;
    const stick = [Math.cos(t * 13) * 2.6, Math.sin(t * 9) * 2.6];
    c.beginPath();
    c.arc(20, h - 18, 9, 0, 7);
    c.stroke();
    c.beginPath();
    c.arc(20 + stick[0], h - 18 + stick[1], 4, 0, 7);
    c.fill();
    for (const [dx, dy, r] of [[18, 16, 6.4], [32, 12, 3.8], [17, 31, 3.8]]) {
      c.beginPath();
      c.arc(w - dx, h - dy, r, 0, 7);
      c.fill();
      c.stroke();
    }

    c.fillStyle = "#ffffff";
    c.font = "600 5.4px Inter, system-ui, sans-serif";
    c.textAlign = "right";
    c.fillText(`${left + 4} left`, w - 9, 11);
    c.restore();
  };

  return {
    tick(time, _dt, { reveal, calm }) {
      screen.fade(reveal);
      screen.play(calm ? 9 : time + 5, paint);
    },
  };
}
