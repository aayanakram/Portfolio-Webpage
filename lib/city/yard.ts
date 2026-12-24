import { BufferAttribute, BufferGeometry, Color, CylinderGeometry, ExtrudeGeometry, LatheGeometry, Matrix4, Quaternion, ShapeUtils, SphereGeometry, Vector2, Vector3 } from "three";
import { Font, type FontData } from "three/addons/loaders/FontLoader.js";
import { random as seeded } from "../accelerator/random.ts";
import { LETTERS } from "./letters.ts";

/*
 * What stands round an object, so that it is a place in the city and not a
 * thing on show. Everything on a plot is drawn as one mesh. Metres, seen from
 * the street: x to the right, y up, z towards the street, with 0, 0 a little
 * nearer to the street than the plot's middle.
 */
export const PLOT = { left: -20, right: 20, back: -25, front: 15 };
/* The pavement between the plot and the street. */
const APRON = 3.2;

/* How a surface is drawn, see plot.ts. */
export const KINDS = { plain: 0, ribs: 1, panels: 2, glass: 3, hazard: 4, grass: 5, paving: 6, water: 8, leds: 9, edge: 10, pulse: 11, metal: 12, foliage: 13 } as const;
export type Look = {
  color: string;
  kind?: keyof typeof KINDS;
  /* Light of its own, once the street has power. */
  glow?: number;
  /* Seconds after the object was started at which that light goes on, and off again. */
  from?: number;
  until?: number;
  /* 0 like a mirror, 1 like chalk. */
  rough?: number;
  /* Behind glass: how wide and high each room is, in metres. */
  room?: [number, number];
};
export type Light = { x: number; y: number; z: number; strength: number; color: string };
export type Mover = { yard: Yard; at: [number, number, number]; tick(node: { rotation: { x: number; y: number; z: number }; position: { x: number; y: number; z: number } }, time: number): void };
type Spot = [x: number, y: number, z: number];

const LOOKS = {
  concrete: { color: "#8d939e", kind: "panels", rough: 0.75 },
  smooth: { color: "#8d939e", rough: 0.5 },
  dark: { color: "#2b303c", rough: 0.35 },
  steel: { color: "#a4adbd", kind: "metal", rough: 0.32 },
  white: { color: "#cfd4dd", rough: 0.4 },
  cladding: { color: "#8f99ab", kind: "ribs", rough: 0.45 },
  navy: { color: "#24386a", kind: "ribs", rough: 0.4 },
  blue: { color: "#2f4b8c", rough: 0.3 },
  amber: { color: "#c1985f", rough: 0.35 },
  copper: { color: "#c98d63", kind: "metal", rough: 0.3 },
  red: { color: "#9c5148", rough: 0.35 },
  rubber: { color: "#171a20", rough: 0.5 },
  black: { color: "#0a0b0f", rough: 0.12 },
  glass: { color: "#ffc58a", kind: "glass", glow: 0.75 },
  cool: { color: "#b9d0ff", kind: "glass", glow: 0.7 },
  paving: { color: "#767d8b", kind: "paving", rough: 0.42 },
  floor: { color: "#9aa2b1", rough: 0.16 },
  grass: { color: "#43573f", kind: "grass", rough: 0.95 },
  leaves: { color: "#5f7f58", kind: "foliage", rough: 0.7 },
  bark: { color: "#4b3c34", rough: 0.9 },
  water: { color: "#1c2a4a", kind: "water" },
  line: { color: "#c9ced8", rough: 0.6 },
  letters: { color: "#fff3e2", glow: 1.25 },
  strip: { color: "#ffe2bd", glow: 1.9 },
  coolStrip: { color: "#d4e2ff", glow: 1.9 },
  beacon: { color: "#ff5a48", kind: "pulse", glow: 4 },
} satisfies Record<string, Look>;
export const L: Record<keyof typeof LOOKS, Look> = LOOKS;

const up = new Vector3(0, 1, 0);
const font = new Font(LETTERS as unknown as FontData);
/* How high a capital letter is, as a share of the font's size. */
const CAPITAL = LETTERS.capHeight / LETTERS.resolution;

export class Yard {
  readonly lights: Light[] = [];
  readonly movers: Mover[] = [];
  /* What throws a shadow: its corners seen from above, and its lowest and highest point. */
  readonly shades: { corners: Vector2[]; low: number; high: number }[] = [];
  /* Walls that the camera must not end up behind. */
  readonly walls: { x: number; z: number; w: number; d: number; h: number }[] = [];
  private readonly points: number[] = [];
  private readonly normals: number[] = [];
  private readonly uvs: number[] = [];
  private readonly colors: number[] = [];
  private readonly glows: number[] = [];
  private readonly rooms: number[] = [];
  private readonly random = seeded(29);
  private frame = new Matrix4();

  /* The same, tipped forward or back by so many radians. */
  tip(x: number, y: number, z: number, lean: number, build: (yard: this) => void) {
    const before = this.frame;
    this.frame = before.clone().multiply(new Matrix4().makeRotationX(lean).setPosition(x, y, z));
    build(this);
    this.frame = before;
    return this;
  }

  /* Builds something whose own middle is here, turned by so many radians. */
  put(x: number, y: number, z: number, turn: number, build: (yard: this) => void) {
    const before = this.frame;
    this.frame = before.clone().multiply(new Matrix4().makeRotationY(turn).setPosition(x, y, z));
    build(this);
    this.frame = before;
    return this;
  }

  private corner(point: Vector3, normal: Vector3, u: number, v: number, { color, kind = "plain", glow = 0, from = -9, until = 1e6, rough = 0.55, room = [4, 3] }: Look) {
    const p = point.clone().applyMatrix4(this.frame);
    const n = normal.clone().transformDirection(this.frame);
    const c = new Color(color);
    this.points.push(p.x, p.y, p.z);
    this.normals.push(n.x, n.y, n.z);
    this.uvs.push(u, v);
    this.colors.push(c.r, c.g, c.b, KINDS[kind] + rough * 0.98);
    this.glows.push(glow, from, until);
    this.rooms.push(...room);
  }

  private shade(x1: number, z1: number, x2: number, z2: number, low: number, high: number) {
    const corners = [[x1, z1], [x2, z1], [x2, z2], [x1, z2]].map(([x, z]) => new Vector3(x, low, z).applyMatrix4(this.frame));
    const rise = corners[0].y - low;
    this.shades.push({ corners: corners.map(({ x, z }) => new Vector2(x, z)), low: low + rise, high: high + rise });
  }

  /* Something else that stands on the ground here, such as the object itself. */
  cover(x: number, z: number, w: number, d: number, high = 6) {
    this.shade(x - w / 2, z - d / 2, x + w / 2, z + d / 2, 0, high);
    return this;
  }

  /* Four corners, against the clock seen from the front. `u` and `v` count what is drawn on it, usually metres. */
  quad(a: Spot, b: Spot, c: Spot, d: Spot, look: Look, u?: number, v?: number) {
    const [p, q, r, s] = [a, b, c, d].map((spot) => new Vector3(...spot));
    const normal = q.clone().sub(p).cross(s.clone().sub(p)).normalize();
    const [uu, vv] = [u ?? q.distanceTo(p), v ?? s.distanceTo(p)];
    for (const [point, x, y] of [[p, 0, 0], [q, uu, 0], [r, uu, vv], [p, 0, 0], [r, uu, vv], [s, 0, vv]] as const) this.corner(point, normal, x, y, look);
    return this;
  }

  /* Corners with a direction each, so that light runs round an edge. */
  private patch(points: Spot[], normals: Spot[], uvs: [number, number][], look: Look) {
    for (const i of points.length === 3 ? [0, 1, 2] : [0, 1, 2, 0, 2, 3]) this.corner(new Vector3(...points[i]), new Vector3(...normals[i]), ...uvs[i], look);
  }

  /* `x` and `z` are its middle, `y` its foot. Its edges are a little rounded. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, look: Look, top: Look = look) {
    const small = Math.min(w, h, d);
    const b = small < 0.16 ? 0 : Math.min(0.07, small * 0.12);
    const [hw, hd] = [w / 2, d / 2];
    const stands = y < 0.3;
    /* Round the four sides, starting at the front, each as the corners that it has from left to right. */
    const sides: { from: [number, number]; to: [number, number]; out: [number, number] }[] = [
      { from: [-hw + b, hd], to: [hw - b, hd], out: [0, 1] },
      { from: [hw, hd - b], to: [hw, -hd + b], out: [1, 0] },
      { from: [hw - b, -hd], to: [-hw + b, -hd], out: [0, -1] },
      { from: [-hw, -hd + b], to: [-hw, hd - b], out: [-1, 0] },
    ];
    const [low, high] = [stands ? y : y + b, y + h - b];
    const plain: Look = look.kind === "ribs" ? { ...look, kind: "plain" } : look;
    const cap = top.kind === "ribs" ? { ...top, kind: "plain" as const } : top;
    let u = 0;
    sides.forEach(({ from, to, out }, i) => {
      const next = sides[(i + 1) % 4];
      const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
      const n: Spot = [out[0], 0, out[1]];
      const m: Spot = [next.out[0], 0, next.out[1]];
      const at = ([px, pz]: [number, number], py: number): Spot => [x + px, py, z + pz];
      const pull = ([px, pz]: [number, number], [ox, oz]: [number, number]): [number, number] => [px - ox * b, pz - oz * b];
      this.patch([at(from, low), at(to, low), at(to, high), at(from, high)], [n, n, n, n], [[u, low - y], [u + long, low - y], [u + long, high - y], [u, high - y]], look);
      u += long;
      if (!b) return;
      this.patch([at(to, low), at(next.from, low), at(next.from, high), at(to, high)], [n, m, m, n], [[u, low - y], [u, low - y], [u, high - y], [u, high - y]], plain);
      const [a, c] = [pull(from, out), pull(to, out)];
      this.patch([at(from, high), at(to, high), at(c, y + h), at(a, y + h)], [n, n, [0, 1, 0], [0, 1, 0]], [[0, 0], [long, 0], [long, b], [0, b]], plain);
      this.patch([at(to, high), at(next.from, high), at(c, y + h)], [n, m, [0, 1, 0]], [[0, 0], [0, 0], [0, 0]], plain);
      if (stands) return;
      this.patch([at(a, y), at(c, y), at(to, low), at(from, low)], [[0, -1, 0], [0, -1, 0], n, n], [[0, 0], [long, 0], [long, b], [0, b]], plain);
      this.patch([at(c, y), at(next.from, low), at(to, low)], [[0, -1, 0], m, n], [[0, 0], [0, 0], [0, 0]], plain);
    });
    const [l, r, f, k] = [x - hw + b, x + hw - b, z + hd - b, z - hd + b];
    this.quad([l, y + h, f], [r, y + h, f], [r, y + h, k], [l, y + h, k], cap);
    if (!stands) this.quad([l, y, k], [r, y, k], [r, y, f], [l, y, f], plain);
    this.shade(x - hw, z - hd, x + hw, z + hd, y, y + h);
    return this;
  }

  /* A block with round corners in plan, such as a roof, a plinth or a whole building. */
  slab(x: number, y: number, z: number, w: number, h: number, d: number, r: number, look: Look, top: Look = look) {
    const b = Math.min(0.12, h * 0.25);
    const outline: { at: [number, number]; out: [number, number]; u: number }[] = [];
    const steps = Math.max(4, Math.round(r * 3));
    let u = 0;
    for (const [cx, cz, from] of [[w / 2 - r, d / 2 - r, 0], [w / 2 - r, r - d / 2, 1], [r - w / 2, r - d / 2, 2], [r - w / 2, d / 2 - r, 3]])
      for (let i = 0; i <= steps; i++) {
        const a = ((from + i / steps) * Math.PI) / 2;
        const out: [number, number] = [Math.sin(a), Math.cos(a)];
        const at: [number, number] = [x + cx + out[0] * r, z + cz + out[1] * r];
        const last = outline[outline.length - 1];
        if (last) u += Math.hypot(at[0] - last.at[0], at[1] - last.at[1]);
        outline.push({ at, out, u });
      }
    const cap: Look = top.kind === "ribs" ? { ...top, kind: "plain" } : top;
    const plain: Look = look.kind === "ribs" ? { ...look, kind: "plain" } : look;
    const under = y > 0.3;
    const t = y + h;
    outline.forEach((p, i) => {
      const q = outline[(i + 1) % outline.length];
      const v = i === outline.length - 1 ? p.u + Math.hypot(q.at[0] - p.at[0], q.at[1] - p.at[1]) : q.u;
      const spot = (one: typeof p, py: number, inwards = 0): Spot => [one.at[0] - one.out[0] * inwards, py, one.at[1] - one.out[1] * inwards];
      const [n, m]: Spot[] = [[p.out[0], 0, p.out[1]], [q.out[0], 0, q.out[1]]];
      const low = under ? y + b : y;
      this.patch([spot(p, low), spot(q, low), spot(q, t - b), spot(p, t - b)], [n, m, m, n], [[p.u, low - y], [v, low - y], [v, h - b], [p.u, h - b]], look);
      this.patch([spot(p, t - b), spot(q, t - b), spot(q, t, b), spot(p, t, b)], [n, m, [0, 1, 0], [0, 1, 0]], [[p.u, 0], [v, 0], [v, b], [p.u, b]], plain);
      const flat = ([px, , pz]: Spot): [number, number] => [px - x + 200, 200 - pz + z];
      const face = (py: number, way: number) => {
        const [a, c] = way > 0 ? [spot(p, py, b), spot(q, py, b)] : [spot(q, py, b), spot(p, py, b)];
        const o: Spot = [x, py, z];
        this.patch([a, c, o], [[0, way, 0], [0, way, 0], [0, way, 0]], [flat(a), flat(c), flat(o)], way > 0 ? cap : plain);
      };
      face(t, 1);
      if (!under) return;
      this.patch([spot(p, y, b), spot(q, y, b), spot(q, low), spot(p, low)], [[0, -1, 0], [0, -1, 0], m, n], [[p.u, 0], [v, 0], [v, b], [p.u, b]], plain);
      face(y, -1);
    });
    this.shade(x - w / 2, z - d / 2, x + w / 2, z + d / 2, y, t);
    return this;
  }

  /* A round plinth or roof. */
  disc(x: number, y: number, z: number, r: number, h: number, look: Look, top: Look = look) {
    return this.slab(x, y, z, r * 2, h, r * 2, r - 0.001, look, top);
  }

  /* A line of light round the edge of a slab, set back under it. */
  rim(x: number, y: number, z: number, w: number, d: number, r: number, look: Look = L.strip) {
    return this.slab(x, y, z, w, 0.07, d, r, look);
  }

  /* A profile turned about the vertical, from its foot to its top. */
  lathe(x: number, y: number, z: number, profile: [r: number, y: number][], look: Look, sides = 40) {
    return this.solid(new LatheGeometry(profile.map(([r, h]) => new Vector2(r, h)), sides).translate(x, y, z), look, [6, 6], true);
  }

  wall(x: number, z: number, w: number, d: number, h: number) {
    this.walls.push({ x, z, w, d, h });
    return this;
  }

  private solid(geometry: BufferGeometry, look: Look, scale: [number, number], round: boolean) {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    const [at, normal, uv] = ["position", "normal", "uv"].map((name) => flat.attributes[name] as BufferAttribute);
    const box = new Vector3();
    const [low, high] = [new Vector3(Infinity, Infinity, Infinity), new Vector3(-Infinity, -Infinity, -Infinity)];
    for (let i = 0; i < at.count; i++) {
      box.fromBufferAttribute(at, i);
      low.min(box);
      high.max(box);
      this.corner(box, new Vector3().fromBufferAttribute(normal, i), uv.getX(i) * scale[0], uv.getY(i) * scale[1], look);
    }
    const slim = round ? 0.12 : 0;
    const [sx, sz] = [(high.x - low.x) * slim, (high.z - low.z) * slim];
    this.shade(low.x + sx, low.z + sz, high.x - sx, high.z - sz, low.y, high.y);
    geometry.dispose();
    flat.dispose();
    return this;
  }

  /* A round post, tank or chimney, `y` its foot. */
  tube(x: number, y: number, z: number, r: number, h: number, look: Look, top = r, sides = 20) {
    return this.solid(new CylinderGeometry(top, r, h, sides).translate(x, y + h / 2, z), look, [2 * Math.PI * r, h], true);
  }

  ball(x: number, y: number, z: number, r: number, look: Look, high = r) {
    return this.solid(new SphereGeometry(r, 18, 12).scale(1, high / r, 1).translate(x, y, z), look, [6 * r, 3 * r], true);
  }

  /* Round, from one point to another: pipes, cables, struts. */
  rod(a: Spot, b: Spot, r: number, look: Look, sides = 8) {
    const [from, to] = [new Vector3(...a), new Vector3(...b)];
    const long = from.distanceTo(to);
    const turn = new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromUnitVectors(up, to.clone().sub(from).normalize()));
    return this.solid(new CylinderGeometry(r, r, long, sides).applyMatrix4(turn).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), look, [2 * Math.PI * r, long], true);
  }

  /* A cable that hangs by so much. */
  cable(a: Spot, b: Spot, sag: number, look: Look = L.rubber, r = 0.05) {
    const steps = 8;
    const at = (i: number): Spot => {
      const t = i / steps;
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
    };
    for (let i = 0; i < steps; i++) this.rod(at(i), at(i + 1), r, look, 5);
    return this;
  }

  /* A side view, against the clock, drawn out from z = back to z = front. Gentle bends look round. */
  prism(points: [number, number][], back: number, front: number, look: Look, end: Look = look) {
    const outline = points.map(([x, y]) => new Vector2(x, y));
    const count = points.length;
    const outward = points.map(([x, y], i) => {
      const [bx, by] = points[(i + 1) % count];
      const long = Math.hypot(bx - x, by - y) || 1;
      return new Vector2((by - y) / long, (x - bx) / long);
    });
    const soft = (a: Vector2, b: Vector2) => (a.dot(b) > 0.85 ? a.clone().add(b).normalize() : a);
    let v = 0;
    for (const [i, a] of points.entries()) {
      const b = points[(i + 1) % count];
      const [n, m] = [soft(outward[i], outward[(i + count - 1) % count]), soft(outward[i], outward[(i + 1) % count])];
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      this.patch([[a[0], a[1], front], [a[0], a[1], back], [b[0], b[1], back], [b[0], b[1], front]], [[n.x, n.y, 0], [n.x, n.y, 0], [m.x, m.y, 0], [m.x, m.y, 0]], [[0, v], [front - back, v], [front - back, v + long], [0, v + long]], look);
      v += long;
    }
    for (const face of ShapeUtils.triangulateShape(outline, []))
      for (const [z, way] of [[front, 1], [back, -1]] as const)
        for (const i of way > 0 ? face : [...face].reverse()) this.corner(new Vector3(...points[i], z), new Vector3(0, 0, way), points[i][0] + 50, points[i][1], end);
    const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
    this.shade(Math.min(...xs), back, Math.max(...xs), front, Math.min(...ys), Math.max(...ys));
    return this;
  }

  /* A piece of ground. Later ones lie on top of earlier ones. */
  ground(x: number, z: number, w: number, d: number, look: Look) {
    const y = 0.05 + this.layer++ * 0.006;
    return this.quad([x - w / 2, y, z + d / 2], [x + w / 2, y, z + d / 2], [x + w / 2, y, z - d / 2], [x - w / 2, y, z - d / 2], look);
  }
  private layer = 0;

  /* The whole plot, with its kerb, and the strip of light in the pavement that says where to go next. */
  plot(look: Look) {
    const { left, right, back, front } = PLOT;
    this.ground(0, (back + front) / 2, right - left, front - back, look);
    this.box(0, 0, front - 0.45, right - left - 0.4, 0.09, 0.2, { color: "#ffffff", kind: "edge" });
    return this;
  }

  /* The way in from the street. */
  gate(x: number, w: number, look: Look = L.paving) {
    return this.ground(x, PLOT.front + APRON / 2 - 0.5, w, APRON + 1, look);
  }

  /* A front of glass in a frame, facing the street before any turn, with rooms behind it. */
  glass(x: number, y: number, z: number, w: number, h: number, columns: number, rows: number, look: Look = L.glass, frame: Look = L.dark) {
    const [pw, ph] = [w / columns, h / rows];
    const room: [number, number] = [pw * Math.max(1, Math.round(4.2 / pw)), ph * Math.max(1, Math.round(3.4 / ph))];
    this.quad([x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z], { ...look, room }, w, h);
    for (let i = 0; i <= columns; i++) this.bar(x - w / 2 + i * pw, y, z, 0.08, h, 0.16, frame);
    for (let i = 0; i <= rows; i++) this.bar(x, y + i * ph - 0.04, z, w, 0.08, 0.13, frame);
    return this;
  }

  /* A bar of a frame, of which only the front and the sides are ever seen, in front of z. */
  private bar(x: number, y: number, z: number, w: number, h: number, d: number, look: Look) {
    const [l, r, t, f] = [x - w / 2, x + w / 2, y + h, z + d];
    this.quad([l, y, f], [r, y, f], [r, t, f], [l, t, f], look);
    if (w < h) this.quad([r, y, f], [r, y, z], [r, t, z], [r, t, f], look).quad([l, y, z], [l, y, f], [l, t, f], [l, t, z], look);
    else this.quad([l, t, f], [r, t, f], [r, t, z], [l, t, z], look).quad([l, y, z], [r, y, z], [r, y, f], [l, y, f], look);
  }

  light(x: number, y: number, z: number, strength: number, color = "#ffd2a1") {
    const at = new Vector3(x, y, z).applyMatrix4(this.frame);
    this.lights.push({ x: at.x, y: at.y, z: at.z, strength, color });
    return this;
  }

  /* Solid letters whose faces are lit: `x` their middle, `y` their foot, `z` what they stand on or in front of, `high` a capital's height. */
  sign(text: string, x: number, y: number, z: number, high: number, look: Look = L.letters) {
    const size = high / CAPITAL;
    const shapes = font.generateShapes(text, size);
    const deep = Math.max(0.08, high * 0.16);
    const made = new ExtrudeGeometry(shapes, { depth: deep, curveSegments: 5, bevelEnabled: true, bevelThickness: high * 0.02, bevelSize: high * 0.012, bevelSegments: 1 });
    made.computeBoundingBox();
    const { min, max } = made.boundingBox!;
    made.translate(x - (min.x + max.x) / 2, y, z + 0.06);
    const [at, normal] = [made.attributes.position, made.attributes.normal];
    for (let i = 0; i < at.count; i += 3) {
      const face = [0, 1, 2].every((k) => normal.getZ(i + k) > 0.9);
      for (const k of [0, 1, 2]) this.corner(new Vector3().fromBufferAttribute(at, i + k), new Vector3().fromBufferAttribute(normal, i + k), 0, 0, face ? look : { ...L.steel, rough: 0.4 });
    }
    made.dispose();
    return this;
  }

  /* The same on a low stone wall by the pavement. */
  stone(text: string, x: number, z: number, high: number) {
    const wide = [...text].reduce((sum, letter) => sum + LETTERS.glyphs[letter as keyof typeof LETTERS.glyphs].ha, 0);
    this.slab(x, 0, z, (wide / LETTERS.resolution / CAPITAL) * high + high * 1.6, high * 2.3, 0.8, 0.35, L.dark);
    return this.sign(text, x, high * 0.65, z + 0.4, high);
  }

  /* A part that moves about its own middle. */
  move(at: Spot, build: (yard: Yard) => void, tick: Mover["tick"]) {
    const yard = new Yard();
    build(yard);
    this.movers.push({ yard, at, tick });
    return this;
  }

  /* ---- What any place has ---- */

  door(x: number, y: number, z: number, w = 2.4, h = 2.6, look: Look = L.cool) {
    this.box(x, y, z, w + 0.3, h + 0.15, 0.2, L.dark);
    return this.glass(x, y, z + 0.11, w, h, 2, 1, look, L.steel);
  }

  /* Leaves, each its own small face, on the surface of an oval. */
  private leaves(x: number, y: number, z: number, rx: number, ry: number, count: number, size: number, look: Look) {
    const { random } = this;
    for (let i = 0; i < count; i++) {
      const [a, b] = [random() * Math.PI * 2, Math.acos(1 - 1.85 * random())];
      const out = new Vector3(Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a));
      const reach = 0.72 + 0.34 * random();
      const at = new Vector3(x + out.x * rx * reach, y + out.y * ry * reach, z + out.z * rx * reach);
      const way = out.clone().add(new Vector3(random() - 0.5, random() - 0.3, random() - 0.5).multiplyScalar(1.5)).normalize();
      const right = new Vector3().crossVectors(up, way).normalize().multiplyScalar(size * (0.75 + 0.5 * random()));
      const over = new Vector3().crossVectors(way, right);
      const spots = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]): Spot => at.clone().addScaledVector(right, p).addScaledVector(over, q).toArray());
      const n = out.toArray() as Spot;
      this.patch(spots, [n, n, n, n], [[i, 0], [i + 1, 0], [i + 1, 1], [i, 1]], look);
    }
  }

  tree(x: number, z: number, h = 6, y = 0) {
    const { random } = this;
    const r = h * 0.25;
    const fork = y + h * 0.36;
    this.tube(x, y, z, h * 0.028, h * 0.38, L.bark, h * 0.019, 9);
    const turn = random() * 6;
    for (let k = 0; k < 5; k++) {
      const a = turn + (k / 5) * Math.PI * 2;
      const [bx, by, bz] = k < 4 ? [x + Math.cos(a) * r * 0.62, y + h * (0.56 + 0.1 * random()), z + Math.sin(a) * r * 0.62] : [x, y + h * 0.78, z];
      this.rod([x, fork, z], [bx, by, bz], h * 0.011, L.bark, 5);
      this.leaves(bx, by, bz, r * 0.78, r * 0.72, 120, h * 0.036, L.leaves);
    }
    this.shade(x - r, z - r, x + r, z + r, y + h * 0.45, y + h);
    return this;
  }

  /* A bed of grass with a kerb, on which trees can stand. */
  bed(x: number, z: number, w: number, d: number, r = 1.2) {
    return this.slab(x, 0, z, w, 0.34, d, r, L.smooth).slab(x, 0.3, z, w - 0.5, 0.1, d - 0.5, r - 0.25, L.grass);
  }

  /* A clipped hedge. */
  hedge(x: number, z: number, w: number, d: number, h: number) {
    this.box(x, 0, z, w, h, d, { ...L.grass, color: "#2f4030" });
    const { random } = this;
    const size = 0.08;
    for (let i = 0; i < w * (h + d) * 60; i++) {
      const front = random() * (h + d) < h;
      const at: Spot = front ? [x + (random() - 0.5) * w, random() * h, z + d / 2] : [x + (random() - 0.5) * w, h, z + (random() - 0.5) * d];
      const n: Spot = front ? [0, 0.3, 0.95] : [0, 0.95, 0.3];
      const [a, tilt] = [random() * 6.3, 0.12 * random()];
      const [c, s] = [Math.cos(a) * size, Math.sin(a) * size];
      const spots = [[-c + s, -s - c], [c + s, s - c], [c - s, s + c], [-c - s, -s + c]].map(([p, q]): Spot => (front ? [at[0] + p, Math.max(0.02, at[1] + q), at[2] + 0.02 + tilt] : [at[0] + p, at[1] + 0.02 + tilt * (p > 0 ? 1 : 0.2), at[2] - q]));
      this.patch(spots, [n, n, n, n], [[i, 0], [i + 1, 0], [i + 1, 1], [i, 1]], L.leaves);
    }
    return this;
  }

  /* A dish on a mount, looking up by `lift` radians, towards the street before the turn. */
  dish(x: number, y: number, z: number, r: number, turn: number, lift: number) {
    this.lathe(x, y, z, [[r * 0.3, 0], [r * 0.3, r * 0.08], [r * 0.15, r * 0.22], [r * 0.12, r * 1.1], [0, r * 1.1]], L.white, 24);
    return this.put(x, y + r * 1.15, z, turn, () =>
      this.tip(0, 0, 0, Math.PI / 2 - lift, () => {
        const [rings, thick] = [12, r * 0.03];
        const bowl = Array.from({ length: rings + 1 }, (_, i): [number, number] => [(r * i) / rings, ((r * i) / rings) ** 2 / (r * 2.6)]);
        this.lathe(0, 0, 0, bowl.map(([a, b]): [number, number] => [a, b - thick]), L.white, 48);
        this.lathe(0, 0, 0, [...bowl].reverse(), L.white, 48);
        this.lathe(0, 0, 0, [[r, bowl[rings][1] - thick], [r + thick, bowl[rings][1] - thick / 2], [r, bowl[rings][1]]], L.white, 48);
        for (const a of [0.5, 2.6, 4.7]) this.rod([Math.cos(a) * r * 0.86, r * 0.29, Math.sin(a) * r * 0.86], [0, r * 0.8, 0], r * 0.014, L.steel, 6);
        this.lathe(0, r * 0.74, 0, [[0, 0], [r * 0.06, 0], [r * 0.08, r * 0.1], [r * 0.05, r * 0.16], [0, r * 0.16]], L.dark, 20);
      })
    );
  }

  /* A mast of four legs with struts. */
  lattice(x: number, y: number, z: number, h: number, foot: number, top: number, look: Look = L.steel, bays = Math.round(h / 3)) {
    const at = (level: number, i: number): Spot => {
      const half = (foot + ((top - foot) * level) / bays) / 2;
      return [x + (i % 3 ? half : -half), y + (h * level) / bays, z + (i > 1 ? half : -half)];
    };
    for (let level = 0; level < bays; level++)
      for (let i = 0; i < 4; i++) {
        this.rod(at(level, i), at(level + 1, i), 0.07, look, 5);
        this.rod(at(level, i), at(level + 1, (i + 1) % 4), 0.035, look, 4);
        this.rod(at(level + 1, i), at(level + 1, (i + 1) % 4), 0.035, look, 4);
      }
    return this;
  }

  /* ---- */

  geometry() {
    const made = new BufferGeometry();
    for (const [name, size, list] of [["position", 3, this.points], ["normal", 3, this.normals], ["uv", 2, this.uvs], ["aLook", 4, this.colors], ["aGlow", 3, this.glows], ["aRoom", 2, this.rooms]] as const) made.setAttribute(name, new BufferAttribute(new Float32Array(list), size));
    /* What is nearest to the street comes first and the ground last, so that it hides the rest before that is worked out. Leaves are drawn on their own. */
    const faces = Array.from({ length: this.points.length / 9 }, (_, k) => k * 3);
    const flat = (i: number) => this.normals[i * 3 + 1] > 0.99 && [0, 1, 2].every((k) => this.points[(i + k) * 3 + 1] < 0.2);
    const leaf = (i: number) => Math.floor(this.colors[i * 4 + 3]) === KINDS.foliage;
    const order = new Map(faces.map((i) => [i, flat(i) ? -1e3 : this.points[i * 3 + 2]]));
    const solid = faces.filter((i) => !leaf(i)).sort((p, q) => order.get(q)! - order.get(p)!);
    const leaves = faces.filter(leaf);
    made.setIndex([...solid, ...leaves].flatMap((i) => [i, i + 1, i + 2]));
    made.addGroup(0, solid.length * 3, 0);
    if (leaves.length) made.addGroup(solid.length * 3, leaves.length * 3, 1);
    return made;
  }
}
