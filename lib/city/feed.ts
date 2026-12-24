import { type PerspectiveCamera, Vector3 } from "three";
import { type Frame, framed, LEAST, sureness } from "./detect.ts";

/* Something that the drone can recognise: the corners of the space it takes up. */
export type Seen = { name: string; color: string; tall: number; middle: Vector3; corners: Vector3[] };
export type Flying = { seconds: number; high: number; fast: number; heading: number };

/* So often a second it looks again. In between the boxes stay where they were, as they do in such a recording. */
const RATE = 12;
/* Seconds that the picture takes to come up after a cut. */
const CUT = 0.3;
const TEXT = "#ffffff";

/* The eight corners of a box `w` wide, `h` high and `d` deep, which stands at `at` and is turned about the vertical. */
export const corners = (at: Vector3, w: number, h: number, d: number, turn = 0) =>
  [-1, 1].flatMap((x) => [0, 1].flatMap((y) => [-1, 1].map((z) => new Vector3((x * w) / 2, y * h, (z * d) / 2).applyAxisAngle(new Vector3(0, 1, 0), turn).add(at))));

/* One piece of picture noise, which is repeated. */
const GRAIN = 160;
function grain(pen: CanvasRenderingContext2D) {
  const tile = document.createElement("canvas");
  tile.width = tile.height = GRAIN;
  const small = tile.getContext("2d")!;
  const data = small.createImageData(GRAIN, GRAIN);
  for (let i = 0; i < data.data.length; i += 4) data.data.set([200, 210, 225, Math.random() ** 3 * 28], i);
  small.putImageData(data, 0, 0);
  return pen.createPattern(tile, "repeat");
}

/* What the drone's camera writes over its picture: what it recognises and how sure it is, and how it flies. */
export class Feed {
  readonly canvas = document.createElement("canvas");
  private readonly pen = this.canvas.getContext("2d");
  private boxes: { frame: Frame; name: string; color: string; sure: number }[] = [];
  private looked = -1;
  private readonly font: string;
  private readonly grain: CanvasPattern | null;

  constructor(host: HTMLElement) {
    this.canvas.className = "city-feed";
    this.canvas.setAttribute("aria-hidden", "true");
    this.font = getComputedStyle(host).fontFamily;
    this.grain = this.pen && grain(this.pen);
    this.show(false);
  }

  show(on: boolean) {
    this.canvas.hidden = !on;
    this.boxes = [];
    this.looked = -1;
  }

  /* How sure it was of something when it last looked. */
  sure(name: string) {
    return this.boxes.find((box) => box.name === name)?.sure ?? 0;
  }

  /* Looks for everything in `all`, if it is time to look again. */
  look(seconds: number, camera: PerspectiveCamera, all: Seen[], calm: boolean) {
    const now = Math.floor(seconds * RATE);
    if (now === this.looked) return;
    this.looked = now;
    const { clientWidth: width, clientHeight: height } = this.canvas;
    const off = () => (calm ? 0 : Math.random() * 2 - 1);
    this.boxes = all.flatMap(({ name, color, tall, middle, corners }) => {
      const frame = framed(corners.map((corner) => corner.clone().project(camera)), width, height);
      const sure = sureness(middle.distanceTo(camera.position), tall, off());
      if (!frame || sure < LEAST) return [];
      /* It never cuts out exactly the same piece twice. */
      const loose = 2 + 0.03 * (frame.right - frame.left);
      const shaken = { left: frame.left - loose + off() * 1.2, top: frame.top - loose + off() * 1.2, right: frame.right + loose + off() * 1.2, bottom: frame.bottom + loose + off() * 1.2 };
      return [{ frame: shaken, name, color, sure }];
    });
  }

  draw({ seconds, high, fast, heading }: Flying, calm: boolean) {
    const { canvas, pen, font } = this;
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!pen || !width) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) [canvas.width, canvas.height] = [Math.round(width * ratio), Math.round(height * ratio)];
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    pen.clearRect(0, 0, width, height);
    /* A small sensor at night. */
    if (this.grain && !calm) {
      const [dx, dy] = [Math.random(), Math.random()].map((v) => Math.floor(v * GRAIN));
      this.grain.setTransform(new DOMMatrix([1, 0, 0, 1, dx, dy]));
      pen.fillStyle = this.grain;
      pen.fillRect(0, 0, width, height);
    }
    const small = Math.min(width, height) < 600;
    const size = small ? 13 : 16;
    const side = Math.max(20, Math.min(48, width * 0.03));
    const write = (text: string, x: number, y: number, align: CanvasTextAlign = "left") => {
      pen.textAlign = align;
      pen.fillStyle = TEXT;
      pen.fillText(text, x, y);
    };

    pen.font = `500 ${size}px ${font}`;
    pen.textBaseline = "middle";
    pen.lineWidth = small ? 2 : 3;
    pen.lineJoin = "miter";
    for (const { frame, name, color, sure } of this.boxes) {
      const { left, top, right, bottom } = frame;
      pen.strokeStyle = pen.fillStyle = color;
      pen.strokeRect(left, top, right - left, bottom - top);
      const label = `${name} ${sure.toFixed(2)}`;
      const [w, h] = [pen.measureText(label).width + 12, size + 9];
      const x = left - pen.lineWidth / 2;
      /* Over the box, or inside it where there is no room above. */
      const y = top - h < 0 ? top : top - h;
      pen.fillRect(x, y, w, h);
      write(label, x + 6, y + h / 2 + 1);
    }

    /* The marks of a viewfinder. */
    pen.shadowColor = "rgb(4 7 14 / 0.9)";
    pen.shadowBlur = 5;
    pen.strokeStyle = "rgb(255 255 255 / 0.75)";
    pen.lineWidth = 1.5;
    const [mx, my] = [width / 2, height / 2];
    pen.beginPath();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      pen.moveTo(mx + dx * 7, my + dy * 7);
      pen.lineTo(mx + dx * 18, my + dy * 18);
    }
    /* On a phone held sideways they stay clear of the words above and the numbers below. */
    const [ex, ey] = height < 500 ? [width * 0.25, height * 0.25] : [width * (small ? 0.4 : 0.3), height * 0.32];
    for (const sx of [-1, 1])
      for (const sy of [-1, 1]) {
        pen.moveTo(mx + sx * ex, my + sy * (ey - 26));
        pen.lineTo(mx + sx * ex, my + sy * ey);
        pen.lineTo(mx + sx * (ex - 26), my + sy * ey);
      }
    pen.stroke();

    const line = size * 1.6;
    const top = 30;
    const two = (n: number) => String(Math.floor(n)).padStart(2, "0");
    if (seconds % 1 < 0.6) {
      pen.fillStyle = "#ff4b3e";
      pen.beginPath();
      pen.arc(side + 5, top, 5, 0, Math.PI * 2);
      pen.fill();
    }
    write(`REC ${two(seconds / 60)}:${two(seconds % 60)}`, side + 18, top);
    write("YOLOv8n", width - side, top, "right");
    const data = [`Heading ${String(Math.round(heading) % 360).padStart(3, "0")}°`, `Speed ${fast.toFixed(1)} m/s`, `Altitude ${high.toFixed(1)} m`];
    data.forEach((text, i) => write(text, width - side, height - top - line * i, "right"));
    pen.shadowBlur = 0;

    /* A cut comes up out of black. */
    if (seconds < CUT) {
      pen.fillStyle = `rgb(0 0 0 / ${(1 - seconds / CUT).toFixed(3)})`;
      pen.fillRect(0, 0, width, height);
    }
  }
}
