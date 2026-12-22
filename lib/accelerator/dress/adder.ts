import { Matrix4, Vector3 } from "three";
import type { ObjectModel } from "../model.ts";
import { AMBER } from "../materials.ts";
import type { Dress, Size } from "./index.ts";
import { chance, Extras, lamp, Screen, type Point } from "./kit.ts";

/* The breadboards' top, and the pitch of their holes. */
const TOP = 8.5;
const PITCH = 2.54;
const LEVER_TRAVEL = 2.7;
const SECONDS_EACH = 2.4;
/* Which of the seven bars light up for each digit: top, upper right, lower right, bottom, lower left, upper left, middle. */
const DIGITS = [0b0111111, 0b0000110, 0b1011011, 0b1001111, 0b1100110, 0b1101101, 0b1111101, 0b0000111, 0b1111111, 0b1101111];

/* Two switch blocks set two 4-bit numbers, and the display shows their sum. */
export function adder(model: ObjectModel, size: Size): Dress {
  const extras = new Extras(model);
  for (const [color, wires] of Object.entries(jumpers())) extras.bundle(wires, 1.35, color, size === "small" ? 9 : 20, size === "small" ? 4 : 7);
  const levers = ["lever0", "lever1"].map((piece) => model.pieces.get(piece) ?? []);
  const running = lamp(model, "lamp");
  const [display] = model.tagged("display");
  const screen = new Screen(model, display, [17, 24], size === "small" ? 8 : 20, (mesh) => mesh.position.set(-0.8, 0, 5.24));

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
      c.fillStyle = "#05070f";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#d7def4";
      c.font = "600 3.7px Inter, system-ui, sans-serif";
      c.textAlign = "center";
      c.fillText(text, w / 2, 5.4);
      digit(c, 2.2, 9.4, sum > 9 ? Math.floor(sum / 10) : null);
      digit(c, 9.8, 9.4, sum % 10);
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
          lever.position.x += (on * LEVER_TRAVEL - lever.position.x) * (calm ? 1 : Math.min(1, dt * 16));
        })
      );
      running.forEach((light) => light(calm || time % 2 < 1 ? 1.5 : 0.15));
    },
    /* A click flips the switch under it. From the keyboard, the block counts up by one. */
    press(part, mesh) {
      if (part.tag !== "switch") return false;
      const block = part.label.endsWith("A") ? 0 : 1;
      const lever = mesh ? levers[block].indexOf(mesh) : -1;
      values[block] = lever >= 0 ? values[block] ^ (1 << (3 - mesh!.userData.n)) : (values[block] + 1) % 16;
      taken = true;
      return true;
    },
  };
}

function digit(c: CanvasRenderingContext2D, x: number, y: number, value: number | null) {
  const w = 5;
  const h = 11.4;
  const m = h / 2;
  const bars = [[0, 0, w, 0], [w, 0, w, m], [w, m, w, h], [0, h, w, h], [0, m, 0, h], [0, 0, 0, m], [0, m, w, m]];
  c.lineWidth = 1.3;
  c.lineCap = "round";
  bars.forEach(([x1, y1, x2, y2], i) => {
    const lit = value !== null && (DIGITS[value] >> i) & 1;
    c.strokeStyle = lit ? AMBER : "#161a2a";
    /* Leaves a small gap where bars meet. */
    const [dx, dy] = [Math.sign(x2 - x1) * 0.85, Math.sign(y2 - y1) * 0.85];
    c.beginPath();
    c.moveTo(x + x1 + dx, y + y1 + dy);
    c.lineTo(x + x2 - dx, y + y2 - dy);
    c.stroke();
  });
}

/* The wiring, after a photograph of the real one. Holes are named as on the breadboards: board, column and row. */
function jumpers() {
  const YELLOW = "#b39c48";
  const RED = "#934239";
  const BLACK = "#1c1d22";
  const GREEN = "#2f7358";
  const wires: Record<string, Point[][]> = { [YELLOW]: [], [RED]: [], [BLACK]: [], [GREEN]: [] };
  const columns: Record<string, number> = { "+l": -22.84, "-l": -20.3, a: -13.97, b: -11.43, c: -8.89, d: -6.35, e: -3.81, f: 3.81, g: 6.35, h: 8.89, i: 11.43, j: 13.97, "+r": 20.3, "-r": 22.84 };
  const hole = (board: "left" | "right", column: string, row: number): Point => [(board === "left" ? -27.6 : 27.6) + columns[column], 78.74 - (row - 1) * PITCH, TOP - 1];
  /* The Arduino stands above the breadboards, turned half round. */
  const board = new Matrix4().makeRotationZ((185 * Math.PI) / 180).setPosition(-13, 118.5, 0);
  const pin = (x: number, y: number): Point => new Vector3(x, y, 14).applyMatrix4(board).toArray();
  const digital = (n: number) => pin(n > 7 ? -14 + (15 - n) * PITCH : 13.4 + (7 - n) * PITCH, 24);
  const power = (n: number) => pin(-6.4 + n * PITCH, -24);
  const analog = (n: number) => pin(18.5 + n * PITCH, -24);

  let made = 0;
  /* Up out of one hole, over in a loose bow, and down into the other. */
  const wire = (color: string, from: Point, to: Point, rise: number, bow = 0) => {
    const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
    const long = Math.hypot(dx, dy) || 1;
    const lean = bow + (chance(made++) - 0.5) * Math.min(5, long * 0.16);
    const [nx, ny] = [(-dy / long) * lean, (dx / long) * lean];
    const over = (share: number, bend: number, z: number): Point => [from[0] + dx * share + nx * bend, from[1] + dy * share + ny * bend, z];
    const high = Math.max(from[2], to[2]) + rise;
    wires[color].push([from, over(0.02, 0, from[2] + rise * 0.55), over(0.24, 0.8, high), over(0.74, 0.9, high - rise * 0.1), over(0.98, 0, to[2] + rise * 0.55), to]);
  };
  const { abs } = Math;

  /* Power, and three long signals from the far side of the Arduino. */
  wire(RED, power(4), hole("left", "+l", 6), 15, 9);
  wire(BLACK, power(5), hole("left", "-l", 4), 13, 7);
  wire(YELLOW, analog(5), hole("left", "e", 25), 12, -4);
  wire(YELLOW, analog(4), hole("left", "f", 26), 13, -5);
  wire(YELLOW, analog(0), hole("left", "h", 40), 14, 6);
  /* The Arduino reads and drives the adder's inputs. */
  for (let k = 0; k < 8; k++) wire(RED, digital(9 - (k >> 1)), hole("right", k % 2 ? "b" : "a", 8 + k), 7 + (k % 3));
  for (let k = 0; k < 4; k++) wire(YELLOW, digital(3 + k), hole("right", "bcde"[k], 6 - k), 10 + k);
  wire(GREEN, pin(-11.46, 24), hole("left", "g", 28), 9, 2);
  ["g", "i", "j"].forEach((column, k) => wire(YELLOW, digital(13 - k), hole("left", column, 35 - k * 7), 8 + k * 1.5, -2));
  /* Across from the resistors to the switches' rows. */
  for (let k = 0; k < 9; k++) wire(YELLOW, hole("left", k % 2 ? "c" : "b", 9 + k), hole("right", "bcde"[k % 4], 5 + k), 9 + (k % 4) * 1.5, 3);
  /* Between the switches and the first rows. */
  for (let k = 0; k < 4; k++) {
    wire(YELLOW, hole("right", "e", 4 + k * 2), hole("right", "h", 4 + k * 2), 4);
    wire(BLACK, hole("right", "d", 5 + k * 2), hole("right", "g", 5 + k * 2), 3.4);
  }
  /* The carry and sum signals run up and down on both sides of the chips. */
  for (let k = 0; k < 24; k++) {
    const from = 12 + Math.floor(k * 1.75);
    wire(YELLOW, hole("right", "abcd"[k % 4], from), hole("right", "abcd"[(k + 1 + (k % 2)) % 4], Math.min(61, from + 7 + ((k * 5) % 8))), 4 + (k % 4) * 1.6);
  }
  for (let k = 0; k < 17; k++) {
    const from = 10 + Math.floor(k * 2.35);
    wire(YELLOW, hole("right", "ghij"[k % 4], from), hole("right", "ghij"[(k + 1) % 4], Math.min(59, from + 7 + ((k * 3) % 6))), 4 + (k % 3) * 1.7);
  }
  for (const [a, row, b, end] of [["j", 15, "g", 21], ["j", 29, "g", 37], ["j", 32, "d", 37], ["j", 35, "a", 41], ["j", 41, "a", 58]] as const) wire(GREEN, hole("left", a, row), hole("right", b, end), 7, abs(end - row) > 10 ? 3 : 0);
  /* Each chip's supply. */
  for (const row of [25, 33, 41, 49, 57]) wire(BLACK, hole("right", "-l", row), hole("right", "a", row), 3.2);
  for (const row of [19, 27, 35, 43, 51]) wire(RED, hole("right", "j", row), hole("right", "+r", row), 3.2);
  /* The display, and the links between the supply rails. */
  wire(YELLOW, hole("left", "b", 25), hole("left", "-l", 34), 6, -5);
  wire(YELLOW, hole("left", "c", 26), hole("left", "+l", 37), 7, -8);
  wire(YELLOW, hole("left", "-l", 51), hole("left", "+r", 56), 8);
  wire(YELLOW, hole("left", "-l", 61), hole("right", "-l", 55), 9, 4);
  wire(RED, hole("left", "+r", 53), hole("right", "+l", 53), 4);
  wire(RED, hole("right", "+l", 59), hole("right", "+r", 59), 6, 3);
  return wires;
}
