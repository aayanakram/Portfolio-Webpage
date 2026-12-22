import type { ObjectModel } from "../model.ts";
import { AMBER, BEAM, VIOLET } from "../materials.ts";
import type { Dress } from "./index.ts";
import { chance, Extras, lamp, Screen, type Point } from "./kit.ts";

/* Breadboard columns and rows, as in the model. */
const col = (c: number) => -41 + (c - 1) * 2.54;
const TOP = 8.5;
const LEVER_TRAVEL = 2.4;
const SECONDS_EACH = 2.4;
/* Which of the seven bars light up for each digit: top, upper right, lower right, bottom, lower left, upper left, middle. */
const DIGITS = [0b0111111, 0b0000110, 0b1011011, 0b1001111, 0b1100110, 0b1101101, 0b1111101, 0b0000111, 0b1111111, 0b1101111];

/* Two switch blocks set two 4-bit numbers, and the display shows their sum. */
export function adder(model: ObjectModel): Dress {
  const extras = new Extras(model);
  wires(extras);
  const levers = ["lever0", "lever1"].map((piece) => model.pieces.get(piece) ?? []);
  const running = lamp(model, "lamp");
  const [display] = model.tagged("display");
  const screen = new Screen(model, display, [19, 11.4], 20, (mesh) => mesh.position.set(0, 0, 7.54));

  const values = [9, 5];
  let taken = false;
  let turn = 0;
  let drawn = "";

  const show = () => {
    const text = values.join(" + ");
    if (text === drawn) return;
    drawn = text;
    const sum = values[0] + values[1];
    screen.draw((c, w, h) => {
      c.fillStyle = "#070a1c";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#d7def5";
      c.font = "600 2.7px Inter, system-ui, sans-serif";
      c.fillText(text, 1.1, 4.6);
      c.fillText("=", 1.1, 8.4);
      digit(c, 9.6, 2, sum > 9 ? Math.floor(sum / 10) : null);
      digit(c, 14.2, 2, sum % 10);
    });
  };

  return {
    tick(time, dt, { explode, reveal, calm }) {
      extras.fade(reveal, explode);
      screen.fade(reveal);
      if (!taken && !calm) {
        const now = Math.floor(time / SECONDS_EACH);
        if (now !== turn) {
          turn = now;
          values[turn % 2] = Math.floor(chance(turn) * 16);
        }
      }
      show();
      levers.forEach((set, block) =>
        set.forEach((lever) => {
          const on = (values[block] >> (3 - lever.userData.n)) & 1;
          lever.position.y += (on * LEVER_TRAVEL - lever.position.y) * (calm ? 1 : Math.min(1, dt * 16));
        })
      );
      running.forEach((light) => light(calm || time % 2 < 1 ? 1.5 : 0.15));
    },
    /* A click flips the switch under it. From the keyboard, the block counts up by one. */
    press(part, mesh) {
      if (part.tag !== "switch") return false;
      const block = mesh ? levers.findIndex((set) => set.includes(mesh)) : part.label.endsWith("A") ? 0 : 1;
      if (block < 0) return false;
      values[block] = mesh ? values[block] ^ (1 << (3 - mesh.userData.n)) : (values[block] + 1) % 16;
      taken = true;
      return true;
    },
  };
}

function digit(c: CanvasRenderingContext2D, x: number, y: number, value: number | null) {
  const w = 3.3;
  const h = 7.2;
  const m = h / 2;
  const bars = [[0, 0, w, 0], [w, 0, w, m], [w, m, w, h], [0, h, w, h], [0, m, 0, h], [0, 0, 0, m], [0, m, w, m]];
  c.lineWidth = 0.85;
  c.lineCap = "round";
  bars.forEach(([x1, y1, x2, y2], i) => {
    const lit = value !== null && (DIGITS[value] >> i) & 1;
    c.strokeStyle = lit ? AMBER : "#1a1f38";
    /* Leaves a small gap where bars meet. */
    const [dx, dy] = [Math.sign(x2 - x1) * 0.55, Math.sign(y2 - y1) * 0.55];
    c.beginPath();
    c.moveTo(x + x1 + dx, y + y1 + dy);
    c.lineTo(x + x2 - dx, y + y2 - dy);
    c.stroke();
  });
}

function wires(extras: Extras) {
  const colors = [BEAM, AMBER, VIOLET, "#d9dce6", "#1d2030", "#c23a34"];
  let made = 0;
  const hop = (x1: number, y1: number, x2: number, y2: number, rise: number, z1 = TOP - 1, z2 = TOP - 1, color = colors[made % colors.length]) => {
    const lean = (chance(made++) - 0.5) * 6;
    const high = Math.max(z1, z2) + rise;
    const points: Point[] = [
      [x1, y1, z1],
      [x1, y1, z1 + rise * 0.45],
      [x1 + (x2 - x1) * 0.25, y1 + (y2 - y1) * 0.25 + lean, high],
      [x1 + (x2 - x1) * 0.75, y1 + (y2 - y1) * 0.75 + lean, high],
      [x2, y2, z2 + rise * 0.45],
      [x2, y2, z2],
    ];
    extras.wire(points, 1.3, color);
  };
  /* Switches to the first chips, then each chip on to the next, along both sides. */
  for (let k = 0; k < 4; k++) hop(col(53 + k), 11.43, col(44 + k * 2), 8.89, 9 + k * 1.4);
  for (let k = 0; k < 4; k++) hop(col(58 + k), 13.97, col(45 + k * 2), 11.43, 14 + k * 1.2);
  [44, 36, 28, 20].forEach((c, i) => {
    hop(col(c + 1), -8.89, col(c - 5), -11.43, 7);
    hop(col(c + 4), -11.43, col(c - 3), -8.89, 9);
    hop(col(c + 2), 13.97, col(c - 4), 11.43, 7 + (i % 2) * 2);
  });
  for (const c of [44, 36, 28, 20, 12]) {
    hop(col(c), 13.97, col(c), 20.3, 4, TOP - 1, TOP - 1, "#c23a34");
    hop(col(c + 6), -13.97, col(c + 6), -20.3, 4, TOP - 1, TOP - 1, "#1d2030");
  }
  /* The Arduino reads the sum and drives the display. */
  for (let k = 0; k < 7; k++) hop(-95.2 + (k + 2) * 2.54, 24, col(2 + k), 13.97 - (k % 2) * 2.54, 11 + k * 1.1, 14.6);
  for (let k = 0; k < 3; k++) hop(col(12 + k * 2), -13.97, -89 + 13.5 + k * 2.54, -24, 12 + k * 2, TOP - 1, 14.6);
  hop(-89 - 8 + 4 * 2.54, -24, col(3), -22.84, 9, 14.6, TOP - 1, "#c23a34");
  hop(-89 - 8 + 5 * 2.54, -24, col(4), -20.3, 11, 14.6, TOP - 1, "#1d2030");
}
