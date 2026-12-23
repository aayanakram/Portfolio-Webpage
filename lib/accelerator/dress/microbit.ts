import type { ObjectModel, Part } from "../model.ts";
import { Screen } from "./kit.ts";

/* What the 25 lights of a micro:bit show, row by row. */
export const LEFT = ["..#..", ".#...", "#####", ".#...", "..#.."];
export const SENT = ["..#..", ".###.", "#####", ".###.", "..#.."];
export const TICK = [".....", "....#", "...#.", "#.#..", ".#..."];
export const WAITING = [".....", ".....", "..#..", ".....", "....."];
export const WARNING = ["..#..", "..#..", "..#..", ".....", "..#.."];
/* The lowest `rows` lit, up to five. */
export const level = (rows: number) => Array.from({ length: 5 }, (_, i) => (i >= 5 - rows ? "#####" : "....."));

/* The lights of a micro:bit, which the model holds drawn flat about its middle. */
export function microbit(model: ObjectModel, part: Part) {
  const screen = new Screen(model, part, [23, 23], 9, (mesh) => mesh.position.set(0, 4, 2));
  let shown = "";
  return {
    show(rows: string[]) {
      const key = rows.join("");
      if (key === shown) return;
      shown = key;
      screen.draw((context) => draw(context, rows));
    },
    fade: (reveal: number) => screen.fade(reveal),
  };
}

function draw(context: CanvasRenderingContext2D, rows: string[]) {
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
