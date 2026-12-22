import { MANOEUVRES, simulate } from "../../droneSim.js";
import { AMBER } from "../materials.ts";
import { smooth } from "./kit.ts";

/* One step of the tracking simulation, in metres with height counted downwards. */
type Step = { returns: Point[]; cv: { position: Point } };
type Point = [number, number, number];
type Flight = {
  label: string;
  color: string;
  /* Positions in metres from the radar: ahead, to the right, up. */
  path: Point[];
  seen: Point[];
  /* Seconds for the whole flight, and how far into it the picture starts. */
  length: number;
  lead: number;
};

/* Which manoeuvres are on the display, and where each one starts: metres ahead of the radar and to its right. */
const CAST: [id: string, color: string, ahead: number, right: number, seed: number, lead: number][] = [
  ["zshape", "#7f9cf0", 60, -50, 3, 0.62],
  ["horizdrop", AMBER, 90, -24, 5, 0.86],
  ["msmnew", "#b196ea", 14, -10, 8, 0.8],
  ["vsv", "#8fd0d8", 52, 40, 2, 0.6],
];
const RATE = 10;
const SPEED = 2.4;
/* Seconds a finished track stays before it starts again. */
const REST = 5;
const FIELD = Math.PI / 3;
/* Metres behind the radar and above the ground. */
const EYE = { back: 34, up: 44 };
const RINGS = [25, 50, 75, 100];

/*
 * A radar display in perspective. The flights, the scattered detections and the
 * filtered tracks through them come from the same simulation as the live demo.
 */
export class TrackView {
  private readonly flights: Flight[];

  constructor() {
    this.flights = CAST.map(([id, color, ahead, right, seed, lead]) => {
      const manoeuvre = MANOEUVRES.find((one: { id: string }) => one.id === id)!;
      const steps = simulate(manoeuvre, seed).steps as unknown as Step[];
      const move = ([x, y, z]: Point): Point => [x + ahead, y + right, -z];
      return {
        label: manoeuvre.label,
        color,
        path: steps.map((step) => move(step.cv.position)),
        seen: steps.map((step) => move(step.returns[0] ?? step.cv.position)),
        length: steps.length / RATE,
        lead: lead * (steps.length / RATE),
      };
    });
  }

  /* `bold` thickens the lines for a display that is shown very small, and leaves out the words. */
  paint(c: CanvasRenderingContext2D, w: number, h: number, time: number, bold: boolean) {
    const back = c.createLinearGradient(0, 0, 0, h);
    back.addColorStop(0, "#04060f");
    back.addColorStop(1, "#0b1228");
    c.fillStyle = back;
    c.fillRect(0, 0, w, h);

    /* The eye is behind the radar and above it, and drifts from side to side. */
    const turn = 0.16 * Math.sin(time * 0.17);
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    const pitch = 0.42;
    const [up, down] = [Math.cos(pitch), Math.sin(pitch)];
    const zoom = h * 1.16;
    const at = ([ahead, right, height]: Point): [number, number, number] => {
      const x = (ahead - 48) * cos + right * sin + 48;
      const y = -(ahead - 48) * sin + right * cos;
      const far = (x + EYE.back) * up - (height - EYE.up) * down;
      const over = (height - EYE.up) * up + (x + EYE.back) * down;
      return [w / 2 + (y / far) * zoom, h * 0.53 - (over / far) * zoom, far];
    };
    const line = (points: Point[]) => {
      c.beginPath();
      points.forEach((point, i) => {
        const [x, y] = at(point);
        if (i) c.lineTo(x, y);
        else c.moveTo(x, y);
      });
    };
    const thick = bold ? 2.4 : 1.3;
    const arc = (radius: number, from = -FIELD, to = FIELD) => Array.from({ length: 25 }, (_, i): Point => {
      const angle = from + ((to - from) * i) / 24;
      return [Math.cos(angle) * radius, Math.sin(angle) * radius, 0];
    });

    /* The radar's field of view on the ground. */
    const edge = RINGS[RINGS.length - 1];
    line([[0, 0, 0], ...arc(edge)]);
    c.closePath();
    c.fillStyle = "rgba(91, 116, 186, 0.1)";
    c.fill();
    c.lineWidth = 0.35 * thick;
    c.strokeStyle = "rgba(127, 150, 214, 0.42)";
    const draw = (points: Point[]) => {
      line(points);
      c.stroke();
    };
    for (const radius of RINGS) draw(arc(radius));
    c.strokeStyle = "rgba(127, 150, 214, 0.22)";
    for (let i = -3; i <= 3; i++) draw([[0, 0, 0], arc(edge, (i * FIELD) / 3, (i * FIELD) / 3)[0]]);

    /* The sweep, with its afterglow. */
    c.globalCompositeOperation = "lighter";
    const beat = (time * 0.32) % 2;
    const forth = beat < 1;
    const sweep = (forth ? beat : 2 - beat) * 2 * FIELD - FIELD;
    for (let i = 0; i < 9; i++) {
      const behind = sweep + (forth ? -1 : 1) * i * 0.045;
      if (Math.abs(behind) > FIELD) continue;
      line([[0, 0, 0], arc(edge, behind, behind)[0], arc(edge, behind - 0.045, behind - 0.045)[0]]);
      c.closePath();
      c.fillStyle = `rgba(110, 140, 220, ${0.16 * (1 - i / 9)})`;
      c.fill();
    }
    line([[0, 0, 0], arc(edge, sweep, sweep)[0]]);
    c.strokeStyle = "rgba(170, 190, 245, 0.8)";
    c.lineWidth = 0.5 * thick;
    c.stroke();

    c.lineCap = c.lineJoin = "round";
    for (const flight of this.flights) this.flight(c, flight, time, at, line, bold, thick);
    c.globalCompositeOperation = "source-over";
    c.globalAlpha = 1;
  }

  private flight(
    c: CanvasRenderingContext2D,
    { path, seen, color, label, length, lead }: Flight,
    time: number,
    at: (point: Point) => [number, number, number],
    line: (points: Point[]) => void,
    bold: boolean,
    thick: number
  ) {
    const now = (time * SPEED + lead) % (length + REST);
    const fade = 1 - smooth(length + REST * 0.6, length + REST, now);
    const last = Math.min(path.length - 1, Math.floor(now * RATE));
    if (last < 2 || fade <= 0) return;
    const track = path.slice(0, last + 1);
    const head = track[last];
    const [x, y, far] = at(head);
    const size = 460 / far;
    c.strokeStyle = c.fillStyle = color;

    /* Its shadow on the ground, and a post every so often to show the height. */
    c.globalAlpha = 0.3 * fade;
    c.lineWidth = 0.5 * thick;
    line(track.map(([a, r]): Point => [a, r, 0]));
    c.stroke();
    c.globalAlpha = 0.16 * fade;
    for (let i = 0; i < last; i += 14) {
      line([track[i], [track[i][0], track[i][1], 0]]);
      c.stroke();
    }
    c.globalAlpha = 0.6 * fade;
    line([head, [head[0], head[1], 0]]);
    c.stroke();

    /* What the radar saw. */
    for (let i = Math.max(0, last - 90); i <= last; i++) {
      const [sx, sy] = at(seen[i]);
      c.globalAlpha = (0.2 + 0.6 * smooth(last - 90, last, i)) * fade;
      c.beginPath();
      c.arc(sx, sy, (bold ? 0.9 : 0.55) * (size / 4), 0, 7);
      c.fill();
    }

    /* The filtered track, brighter towards the drone: a wide glow, a narrower one, and the line itself. */
    const PIECES = 12;
    for (const [width, strength] of [[7, 0.1], [3.4, 0.26], [1.5, 1]]) {
      c.lineWidth = width * (bold ? 1.4 : 1);
      for (let k = 0; k < PIECES; k++) {
        const from = Math.floor((last * k) / PIECES);
        const to = Math.floor((last * (k + 1)) / PIECES);
        if (to <= from) continue;
        c.globalAlpha = strength * fade * (0.22 + 0.78 * ((k + 1) / PIECES) ** 1.6);
        line(track.slice(from, to + 1));
        c.stroke();
      }
    }

    /* Where the filter expects the drone next. */
    const before = track[Math.max(0, last - 5)];
    const ahead = [1, 2, 3].map((k): Point => [0, 1, 2].map((axis) => head[axis] + (head[axis] - before[axis]) * k * 0.9) as Point);
    ahead.forEach((point, k) => {
      const [px, py] = at(point);
      c.globalAlpha = (0.7 - k * 0.2) * fade;
      c.lineWidth = 0.45 * thick;
      c.beginPath();
      c.ellipse(px, py, size * (1 + k * 0.55), size * (0.62 + k * 0.34), 0, 0, 7);
      c.stroke();
    });

    /* The drone: a cross with four rotors. */
    c.globalAlpha = fade;
    c.strokeStyle = c.fillStyle = "#ffffff";
    c.lineWidth = 0.7 * thick;
    const arm = size * (bold ? 1 : 0.72);
    for (const [dx, dy] of [[1, 0.55], [1, -0.55], [-1, 0.55], [-1, -0.55]]) {
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + dx * arm, y + dy * arm);
      c.stroke();
      c.beginPath();
      c.ellipse(x + dx * arm, y + dy * arm, arm * 0.55, arm * 0.3, 0, 0, 7);
      c.stroke();
    }
    if (bold) return;
    c.fillStyle = color;
    c.font = "600 8px Inter, system-ui, sans-serif";
    c.textAlign = "left";
    c.fillText(label, x + arm * 2.4, y - arm * 1.2);
  }
}
