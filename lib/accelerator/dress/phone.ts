import type { ObjectModel } from "../model.ts";
import { AMBER, BEAM, VIOLET } from "../materials.ts";
import type { Dress } from "./index.ts";
import { Screen, smooth, X } from "./kit.ts";

const STEPS = ["Draft", "Review", "Published"];
const COLORS = [AMBER, VIOLET, BEAM];
/* Seconds a card rests in each section, and the time it takes to move on. */
const REST = 1.5;
const MOVE = 0.7;
const HEAD = 19;
const LANE = 41;

/* The newsroom app: each article card moves from draft to review to published. */
export function phone(model: ObjectModel): Dress {
  const [display] = model.tagged("display");
  const screen = new Screen(model, display, [67.2, 144.2], 8, (mesh) => {
    mesh.rotateOnAxis(X, Math.PI / 2);
    mesh.position.set(0, -3.42, 75);
  });
  let drawn = -1;

  const paint = (time: number) =>
    screen.draw((c, w, h) => {
      c.beginPath();
      c.roundRect(0, 0, w, h, 8);
      c.clip();
      c.fillStyle = "#050816";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#ffffff";
      c.font = "700 6px Geist, system-ui, sans-serif";
      c.fillText("Newsroom", 5, 15);
      STEPS.forEach((name, i) => {
        const top = HEAD + i * LANE;
        c.fillStyle = "#0d1430";
        c.beginPath();
        c.roundRect(3, top, w - 6, LANE - 2.5, 3);
        c.fill();
        c.fillStyle = COLORS[i];
        c.beginPath();
        c.arc(8, top + 5.6, 1.3, 0, 7);
        c.fill();
        c.fillStyle = "#e8ecf8";
        c.font = "600 4px Geist, system-ui, sans-serif";
        c.fillText(name, 11.4, top + 7);
      });
      /* Four cards, one step of the cycle apart: three at rest or moving on, one fading in as a new draft. */
      const beat = time / (REST + MOVE);
      const turn = Math.floor(beat);
      const slide = smooth(REST / (REST + MOVE), 1, beat - turn);
      for (let k = 3; k >= 0; k--) {
        const place = k - 1 + slide;
        const card = turn - k;
        const lane = Math.max(0, Math.min(2, place));
        c.globalAlpha = place < 0 ? 1 + place : place > 2 ? 3 - place : 1;
        if (c.globalAlpha <= 0) continue;
        const top = HEAD + 10 + lane * LANE + (place > 2 ? (place - 2) * 6 : 0);
        const near = Math.min(2, Math.round(lane));
        c.fillStyle = "#1a2350";
        c.beginPath();
        c.roundRect(6, top, w - 12, 25, 2.4);
        c.fill();
        c.fillStyle = COLORS[near];
        c.beginPath();
        c.roundRect(6, top, 1.6, 25, 0.8);
        c.fill();
        /* Picture and lines of text, drawn as plain blocks. */
        c.fillStyle = ["#2a3aa0", "#5a3796", "#94683a"][((card % 3) + 3) % 3];
        c.beginPath();
        c.roundRect(10.5, top + 3.5, 16, 18, 1.4);
        c.fill();
        c.fillStyle = "#c4cdee";
        for (const [row, wide, thick] of [[4, 25 - ((card * 5) % 7), 2.4], [9.4, 26, 1.4], [13, 23, 1.4], [16.6, 15 + ((card * 3) % 8), 1.4]]) {
          c.beginPath();
          c.roundRect(29.5, top + row, wide, thick, thick / 2);
          c.fill();
          c.fillStyle = "#6f7cae";
        }
      }
      c.globalAlpha = 1;
    });

  return {
    tick(time, _dt, { reveal, calm }) {
      screen.fade(reveal);
      /* Fifteen pictures a second is plenty for a sliding card. */
      const frame = calm ? 0 : Math.floor(time * 15);
      if (frame === drawn) return;
      drawn = frame;
      paint(calm ? 3 * (REST + MOVE) : time + 9);
    },
  };
}
