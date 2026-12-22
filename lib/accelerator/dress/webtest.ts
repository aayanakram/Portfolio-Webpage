import type { ObjectModel } from "../model.ts";
import { AMBER } from "../materials.ts";
import type { Dress } from "./index.ts";
import { chance, Screen, smooth, X } from "./kit.ts";

const SIZE: [number, number] = [597, 336];
const REQUESTS = 26;
/* The shield is this many millimetres high from its middle. */
const TALL = 104;

/* Half of a shield's outline round 0, 0, from the top to the point, for a height of 1. */
function outline(c: CanvasRenderingContext2D, scale: number) {
  const at = (x: number, y: number): [number, number] => [x * scale, y * scale];
  c.beginPath();
  c.moveTo(...at(0, -1));
  for (const side of [1, -1]) {
    const [a, b, d, e] = [[0.3, -0.84], [0.62, -0.76], [0.84, -0.74], [0.84, 0.36]] as const;
    if (side === 1) {
      c.bezierCurveTo(...at(a[0], a[1]), ...at(b[0], b[1]), ...at(d[0], d[1]));
      c.bezierCurveTo(...at(0.86, -0.1), ...at(e[0], e[1]), ...at(0, 1.02));
    } else {
      c.bezierCurveTo(...at(-e[0], e[1]), ...at(-0.86, -0.1), ...at(-d[0], d[1]));
      c.bezierCurveTo(...at(-b[0], b[1]), ...at(-a[0], a[1]), ...at(0, -1));
    }
  }
  c.closePath();
}

/* The shield's edge from its middle, in a direction. Near enough for what bounces off it. */
const edge = (angle: number) => TALL * (0.86 + 0.13 * Math.sin(angle) ** 2 * (Math.sin(angle) > 0 ? 1.1 : 0.7));

/* A monitor with a shield on it. What comes from all sides stops at the shield. */
export function webtest(model: ObjectModel): Dress {
  const [monitor] = model.tagged("monitor");
  const screen = new Screen(model, monitor, SIZE, 2.4, (mesh) => {
    mesh.rotateOnAxis(X, Math.PI / 2);
    mesh.position.set(0, 0.05, 333);
  });
  let drawn = -1;

  const paint = (c: CanvasRenderingContext2D, w: number, h: number, time: number) => {
    const ground = c.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, w * 0.56);
    ground.addColorStop(0, "#16244d");
    ground.addColorStop(1, "#050813");
    c.fillStyle = ground;
    c.fillRect(0, 0, w, h);
    c.save();
    c.translate(w / 2, h / 2 + 2);
    c.lineCap = c.lineJoin = "round";

    /* Requests come in from outside the screen, and the harmful ones flash where the shield stops them. */
    for (let i = 0; i < REQUESTS; i++) {
      const life = time * 0.34 + i / REQUESTS;
      const [age, which] = [life % 1, i + REQUESTS * Math.floor(life)];
      const angle = chance(which) * Math.PI * 2;
      const [x, y] = [Math.cos(angle), Math.sin(angle)];
      const stop = edge(angle) + 9;
      const start = 330;
      const at = start + (stop - start) * Math.min(1, age / 0.72);
      const [tail, color] = [Math.min(start, at + 34), which % 3 ? "#8fa8ee" : AMBER];
      c.strokeStyle = color;
      if (age < 0.72) {
        const beam = c.createLinearGradient(x * at, y * at, x * tail, y * tail);
        beam.addColorStop(0, color);
        beam.addColorStop(1, "rgba(0, 0, 0, 0)");
        c.strokeStyle = beam;
        c.lineWidth = 4;
        c.globalAlpha = smooth(0, 0.12, age);
        c.beginPath();
        c.moveTo(x * at, y * at);
        c.lineTo(x * tail, y * tail);
        c.stroke();
      } else {
        const gone = (age - 0.72) / 0.28;
        c.globalAlpha = (1 - gone) ** 1.5;
        c.lineWidth = 3.4 * (1 - gone) + 0.6;
        c.beginPath();
        c.arc(x * stop, y * stop, 4 + gone * 22, 0, 7);
        c.stroke();
      }
    }
    c.globalAlpha = 1;

    outline(c, TALL);
    const fill = c.createLinearGradient(-TALL, -TALL, TALL, TALL);
    fill.addColorStop(0, "#5476c9");
    fill.addColorStop(0.5, "#2c4a94");
    fill.addColorStop(1, "#1b2f66");
    c.fillStyle = fill;
    c.fill();
    c.strokeStyle = "#dfe7ff";
    c.lineWidth = 5;
    c.stroke();
    outline(c, TALL * 0.86);
    c.strokeStyle = "rgba(223, 231, 255, 0.35)";
    c.lineWidth = 2.4;
    c.stroke();
    c.strokeStyle = "#ffffff";
    c.lineWidth = 15;
    c.beginPath();
    c.moveTo(-36, -4);
    c.lineTo(-10, 24);
    c.lineTo(40, -32);
    c.stroke();
    c.restore();
  };

  return {
    tick(time, _dt, { reveal, calm }) {
      screen.fade(reveal);
      const frame = calm ? 0 : Math.floor(time * 30);
      if (frame === drawn) return;
      drawn = frame;
      screen.draw((c, w, h) => paint(c, w, h, calm ? 3 : time));
    },
  };
}
