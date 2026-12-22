import { MANOEUVRES, simulate } from "../../droneSim.js";
import { AMBER } from "../materials.ts";
import { smooth } from "./kit.ts";

/* One step of the tracking simulation, in metres with height counted downwards. */
type Step = { returns: Point[]; cv: { position: Point } };
type Point = [number, number, number];
type Flight = {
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
  ["zshape", "#7f9cf0", 56, -40, 3, 0.62],
  ["horizdrop", AMBER, 82, 6, 5, 0.86],
  ["msmnew", "#b196ea", 14, -10, 8, 0.8],
];
const RATE = 10;
const SPEED = 2.4;
/* Seconds a finished track stays before it starts again. */
const REST = 5;
const FIELD = Math.PI / 3;
/* Metres behind the radar and above the ground. */
const EYE = { back: 34, up: 44 };
const RINGS = [34, 67, 100];

/*
 * A radar display in perspective, without a word on it. The flights, the
 * scattered detections and the filtered tracks through them come from the same
 * simulation as the live demo. Lines are a millimetre or wider and are not
 * blurred, because the whole display is often only a few hundred pixels wide.
 */
export class TrackView {
  private readonly flights: Flight[];

  constructor() {
    this.flights = CAST.map(([id, color, ahead, right, seed, lead]) => {
      const manoeuvre = MANOEUVRES.find((one: { id: string }) => one.id === id)!;
      const steps = simulate(manoeuvre, seed).steps as unknown as Step[];
      const move = ([x, y, z]: Point): Point => [x + ahead, y + right, -z];
      return {
        color,
        path: steps.map((step) => move(step.cv.position)),
        seen: steps.map((step) => move(step.returns[0] ?? step.cv.position)),
        length: steps.length / RATE,
        lead: lead * (steps.length / RATE),
      };
    });
  }

  readonly paint = (c: CanvasRenderingContext2D, w: number, h: number, time: number) => {
    c.fillStyle = "#060a18";
    c.fillRect(0, 0, w, h);

    /* The eye is behind the radar and above it, and drifts from side to side. */
    const turn = 0.16 * Math.sin(time * 0.17);
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    const pitch = 0.42;
    const [up, down] = [Math.cos(pitch), Math.sin(pitch)];
    const zoom = h * 1.28;
    const at = ([ahead, right, height]: Point): [number, number, number] => {
      const x = (ahead - 48) * cos + right * sin + 48;
      const y = -(ahead - 48) * sin + right * cos;
      const far = (x + EYE.back) * up - (height - EYE.up) * down;
      const over = (height - EYE.up) * up + (x + EYE.back) * down;
      return [w / 2 + (y / far) * zoom, h * 0.6 - (over / far) * zoom, far];
    };
    const line = (points: Point[]) => {
      c.beginPath();
      points.forEach((point, i) => {
        const [x, y] = at(point);
        if (i) c.lineTo(x, y);
        else c.moveTo(x, y);
      });
    };
    const arc = (radius: number, from = -FIELD, to = FIELD) => Array.from({ length: 33 }, (_, i): Point => {
      const angle = from + ((to - from) * i) / 32;
      return [Math.cos(angle) * radius, Math.sin(angle) * radius, 0];
    });

    /* The radar's field of view on the ground. */
    c.lineCap = c.lineJoin = "round";
    const edge = RINGS[RINGS.length - 1];
    line([[0, 0, 0], ...arc(edge)]);
    c.closePath();
    c.fillStyle = "#0f1a38";
    c.fill();
    c.lineWidth = 1;
    c.strokeStyle = "#33487f";
    for (const radius of RINGS.slice(0, -1)) {
      line(arc(radius));
      c.stroke();
    }
    line([[0, 0, 0], arc(edge, 0, 0)[0]]);
    c.stroke();

    /* The sweep, with its afterglow. */
    const beat = (time * 0.32) % 2;
    const forth = beat < 1;
    const sweep = (forth ? beat : 2 - beat) * 2 * FIELD - FIELD;
    /* Layer upon layer, each a little shorter, so that no seams show between them. */
    const LAYERS = 22;
    c.fillStyle = "#7f9cf0";
    c.globalAlpha = 0.018;
    for (let i = 1; i <= LAYERS; i++) {
      const behind = Math.max(-FIELD, Math.min(FIELD, sweep + (forth ? -1 : 1) * i * 0.024));
      line([[0, 0, 0], ...arc(edge, sweep, behind)]);
      c.closePath();
      c.fill();
    }
    c.globalAlpha = 1;
    c.strokeStyle = "#a9bcf4";
    c.lineWidth = 1.5;
    line([[0, 0, 0], arc(edge, sweep, sweep)[0]]);
    c.stroke();
    c.strokeStyle = "#6f8bdc";
    c.lineWidth = 1.8;
    line([[0, 0, 0], ...arc(edge)]);
    c.closePath();
    c.stroke();

    for (const flight of this.flights) this.flight(c, flight, (time * SPEED + flight.lead) % (flight.length + REST), at, line);
    c.globalAlpha = 1;
  };

  private flight(
    c: CanvasRenderingContext2D,
    { path, seen, color, length }: Flight,
    now: number,
    at: (point: Point) => [number, number, number],
    line: (points: Point[]) => void
  ) {
    const fade = 1 - smooth(length + REST * 0.6, length + REST, now);
    const last = Math.min(path.length - 1, Math.floor(now * RATE));
    if (last < 2 || fade <= 0) return;
    const track = path.slice(0, last + 1);
    const head = track[last];
    const [x, y, far] = at(head);
    const size = 860 / far;
    c.strokeStyle = c.fillStyle = color;

    /* Its shadow on the ground, and a post up to the drone. */
    c.globalAlpha = 0.35 * fade;
    c.lineWidth = 1.3;
    line(track.map(([a, r]): Point => [a, r, 0]));
    c.stroke();
    c.globalAlpha = 0.6 * fade;
    line([head, [head[0], head[1], 0]]);
    c.stroke();
    const [gx, gy] = at([head[0], head[1], 0]);
    c.beginPath();
    c.ellipse(gx, gy, 2.6, 1.5, 0, 0, 7);
    c.fill();

    /* What the radar saw: one point in three, or they run together. */
    for (let i = last - (last % 3); i > Math.max(0, last - 110); i -= 3) {
      const [sx, sy] = at(seen[i]);
      c.globalAlpha = (0.15 + 0.6 * smooth(last - 110, last, i)) * fade;
      c.beginPath();
      c.arc(sx, sy, 1.5, 0, 7);
      c.fill();
    }

    /* The filtered track, brighter and wider towards the drone. */
    const PIECES = 16;
    for (let k = 0; k < PIECES; k++) {
      const from = Math.floor((last * k) / PIECES);
      const to = Math.floor((last * (k + 1)) / PIECES);
      if (to <= from) continue;
      const near = (k + 1) / PIECES;
      c.lineWidth = 2 + 2.4 * near;
      c.globalAlpha = fade * (0.4 + 0.6 * near ** 1.4);
      line(track.slice(from, to + 1));
      c.stroke();
    }

    /* The drone, a cross with four rotors, inside the corners that mark it as found. */
    c.globalAlpha = fade;
    const arm = size * 0.62;
    const half = size * 1.75;
    c.lineWidth = 1.7;
    c.beginPath();
    for (const [sx, sy] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) {
      c.moveTo(x + sx * half, y + sy * half * 0.5);
      c.lineTo(x + sx * half, y + sy * half);
      c.lineTo(x + sx * half * 0.5, y + sy * half);
    }
    c.stroke();
    c.strokeStyle = c.fillStyle = "#ffffff";
    c.lineWidth = 1.8;
    for (const [dx, dy] of [[1, 0.6], [1, -0.6], [-1, 0.6], [-1, -0.6]]) {
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + dx * arm, y + dy * arm);
      c.stroke();
      c.beginPath();
      c.ellipse(x + dx * arm, y + dy * arm, arm * 0.6, arm * 0.34, 0, 0, 7);
      c.stroke();
    }
    c.beginPath();
    c.arc(x, y, arm * 0.3, 0, 7);
    c.fill();
  }
}
