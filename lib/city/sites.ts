import { L, type Look, Yard } from "./yard.ts";

/* Where an object stands on its plot. `size` is in metres to one unit of the model, which is about its radius. */
export type Seat = {
  at: [x: number, y: number, z: number];
  size: number;
  /* Turned about the vertical, about the way to the street, and leaning back, in radians. */
  turn?: number;
  roll?: number;
  lean?: number;
  /* Parts of the model, by their names, that the place has its own version of. */
  without?: string[];
  /* The height that the camera looks at. */
  look?: number;
  /* How high over the ground the second object floats. */
  above?: number;
  /* The object is the right forearm of a humanoid that stands here, so many metres tall. */
  humanoid?: { x: number; y: number; z: number; high: number };
};
export type Site = Seat & { yard: Yard };

const COOL = "#cfe0ff";
const lit = (color: string, glow = 2, from?: number, until?: number): Look => ({ color, glow, from, until });
const paint = (color: string, kind?: Look["kind"], rough?: number): Look => ({ color, kind, rough });

/* A house has windows on its other sides too, where the streets behind it pass. `x` and `z` are its middle, `w` and `d` its size. */
function round(yard: Yard, x: number, z: number, w: number, d: number, rows: [y: number, high: number][], sides = true, look: Look = L.cool) {
  for (const [y, high] of rows) {
    const across = Math.max(2, Math.round((w - 6) / 2.2));
    yard.put(x, 0, z - d / 2 - 0.02, Math.PI, () => yard.glass(0, y, 0, w - 6, high, across, 1, look));
    if (sides) for (const side of [-1, 1]) yard.put(x + side * (w / 2 + 0.02), 0, z, (side * Math.PI) / 2, () => yard.glass(0, y, 0, d - 4.8, high, Math.max(2, Math.round((d - 4.8) / 1.8)), 1, look));
  }
}

/*
 * Each place is one building made for its object, on clear ground. What does
 * not hold the object up, light it or say whose it is stays out.
 */

/* Siemens: a test hall, open to the street, in which the motor drives a generator that feeds the grid. */
function motorWorks(): Site {
  const yard = new Yard().plot(L.paving);
  const [x, floor, size] = [-3.4, 0.9, 5.4];
  /* The motor's shaft is this high. */
  const shaft = floor + (72 / 134) * size;
  yard.slab(1.2, 0, -3.4, 31, 0.5, 17.6, 3, L.smooth, L.floor);
  /* A thin roof on four posts, lit from below, and a wall of glass at the back. */
  yard.slab(1.2, 12.4, -3.8, 32, 0.9, 19, 3.4, L.white).rim(1.2, 12.32, -3.8, 31, 18, 3);
  for (const px of [-12, 14.4]) for (const z of [-10.6, 3]) yard.tube(px, 0.5, z, 0.3, 11.95, L.white, 0.3, 28);
  yard.slab(1.2, 0.5, -11.9, 27, 11.8, 1.4, 0.6, L.navy).wall(1.2, -11.9, 27, 1.4, 12.4);
  yard.glass(1.2, 4.6, -11.18, 23, 6.4, 10, 2, L.cool);
  round(yard, 1.2, -11.9, 27, 1.4, [[4.6, 3.2], [7.8, 3.2]], false);
  /* The bed, the coupling and the generator. */
  yard.slab(2.2, 0.5, 0, 21, floor - 0.5, 6.2, 1, L.dark);
  yard.rod([-0.6, shaft, 0], [5.6, shaft, 0], 0.32, L.steel, 28);
  for (const at of [2.4, 3]) yard.rod([at, shaft, 0], [at + 0.42, shaft, 0], 1.05, L.amber, 48);
  yard.rod([5.4, shaft, 0], [5.9, shaft, 0], 1.7, L.steel, 48).rod([5.9, shaft, 0], [10.7, shaft, 0], 2.2, L.blue, 64).rod([10.7, shaft, 0], [11.2, shaft, 0], 1.9, L.steel, 48);
  for (let i = 0; i < 13; i++) yard.rod([6.2 + i * 0.35, shaft, 0], [6.32 + i * 0.35, shaft, 0], 2.36, L.blue, 64);
  for (const side of [-1, 1]) yard.box(8.3, floor, side * 1.5, 4.4, 1.2, 0.9, L.blue);
  yard.box(8.3, shaft + 2.1, 0, 1.8, 0.9, 1.5, L.steel);
  /* Its power leaves through the roof. */
  yard.slab(8.3, shaft + 2.9, 0, 0.9, 12.4 - shaft - 2.9, 0.9, 0.3, L.white);
  yard.bed(-16.4, 8.4, 5.4, 7).tree(-16.6, 7.6, 6.4).bed(17, 9.4, 4.4, 5.4).tree(17, 9.4, 5.6);
  yard.sign("SIEMENS", 1.2, 13.3, 5.35, 1.5);
  yard.light(-6, 11, 3.4, 1.7).light(4, 11, 4, 1.7).light(10, 11, 2, 1.2).light(1, 9, -7.5, 1, COOL).light(-15, 7, 11, 0.6).light(16, 7, 11, 0.5);
  yard.cover(x, 0, 8, 4.4, 6);
  return { yard, at: [x, floor, 0], size, look: 7 };
}

/* NGF Europe: a whole works, with the clean line in its middle. */
function cleanFactory(): Site {
  const yard = new Yard().plot(L.paving);
  const size = 16.5;
  const mm = size / 153;
  const [x, z] = [-3.4, -1.2];
  /* The model's own ground is replaced by the yard, so that the hall stands on it. */
  yard.slab(x, 0, z, 28, 0.12, 18, 2, L.smooth, L.smooth);
  /* The store behind it, and the bridge that carries its pipes to the hall. */
  yard.slab(-3, 0, -19.4, 32, 9.6, 10, 2.4, L.cladding, L.dark).wall(-3, -19.4, 32, 10, 10);
  yard.glass(-3, 5.4, -14.36, 26, 2.6, 13, 1);
  round(yard, -3, -19.4, 32, 10, [[5.4, 2.6]], true, L.glass);
  for (const px of [-1, 1]) yard.box(1 + px, 0, -11.4, 0.22, 6, 0.22, L.white);
  yard.slab(1, 6, -11.6, 2.8, 0.18, 6.6, 0.3, L.white);
  for (const [k, look] of [[-0.7, L.white], [0, L.blue], [0.7, paint("#4f7a5e", "plain", 0.3)]] as const) yard.rod([1 + k, 6.42, -14.6], [1 + k, 6.42, -8.4], 0.24, look, 20);
  /* Two silos, and its own wind. */
  for (const tz of [-9.6, -3.6]) {
    yard.lathe(15.6, 0, tz, [[2.5, 0], [2.5, 10.4], [2.35, 11], [1.8, 11.6], [0.9, 12], [0, 12.1]], L.white, 56).wall(15.6, tz, 5, 5, 12);
    for (const y of [2.6, 5.2, 7.8, 10.4]) yard.tube(15.6, y, tz, 2.53, 0.07, L.steel, 2.53, 56);
  }
  for (const [wx, wz, h] of [[-13, -22.6, 25], [12, -21.4, 29]]) {
    yard.tube(wx, 0, wz, 0.62, h, L.white, 0.3, 28).slab(wx, h - 0.1, wz - 0.2, 0.95, 0.95, 2.6, 0.45, L.white);
    yard.move([wx, h + 0.4, wz + 1.35], (rotor) => {
      rotor.ball(0, 0, 0, 0.46, L.white);
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2;
        /* A blade is thickest near its root and thins out to its tip. */
        const wide = (r: number) => (r < 0.12 ? 0.2 : 0.46 * (1 - r) ** 0.8 + 0.06);
        const spot = (r: number, side: number, y: number): [number, number, number] => {
          const [along, over] = [r * 8.4, side * wide(r) - 0.12 * r];
          return [Math.cos(a) * along - Math.sin(a) * over, Math.sin(a) * along + Math.cos(a) * over, y * (1 - r * 0.8) + 0.05];
        };
        const steps = [0, 0.06, 0.12, 0.2, 0.35, 0.55, 0.8, 1];
        for (let i = 1; i < steps.length; i++) {
          const [p, q] = [steps[i - 1], steps[i]];
          rotor.quad(spot(p, -1, 0), spot(q, -1, 0), spot(q, 0, 0.14), spot(p, 0, 0.14), L.white).quad(spot(p, 0, 0.14), spot(q, 0, 0.14), spot(q, 1, 0), spot(p, 1, 0), L.white);
        }
      }
    }, ({ rotation }, time) => (rotation.z = -time * 1.1 + wx));
  }
  yard.hedge(-6, 12.6, 25, 1.1, 0.9).bed(15.4, 9, 6, 8).tree(14.6, 7.4, 6).tree(16.4, 10.8, 5);
  yard.sign("NGF EUROPE", -9.4, 9.6, -14.75, 1.3);
  yard.light(-12, 7.5, 8, 1).light(3, 7.5, 8, 1).light(-5, 8, -10.5, 1.2).light(12, 9, 0, 1.1, COOL).light(9, 12, -12, 0.7, COOL).light(14, 6, 12, 0.6).light(-17, 7, -8, 0.6);
  yard.cover(x - 26 * mm, z - 6 * mm, 118 * mm, 74 * mm, 7).cover(x + 92 * mm, z - 34 * mm, 34 * mm, 16 * mm, 12);
  return { yard, at: [x, 0.12 - 8 * mm, z], size, without: ["Ground", "Trees"], look: 7 };
}

/* STFC Daresbury: the beamline runs through the chamber, under one long arch, with the laboratory's round tower behind. */
function beamHall(): Site {
  const yard = new Yard().plot(L.paving);
  const [size, floor] = [5.2, 0.4];
  const beam = floor + 0.8 * size;
  yard.slab(0, 0, -3.4, 37, floor, 16.4, 1.6, L.smooth, L.floor);
  const arch = (r: number, high: number): [number, number][] => Array.from({ length: 49 }, (_, i) => [r * Math.cos((i / 48) * Math.PI), floor + high * Math.sin((i / 48) * Math.PI)]);
  yard.prism([...arch(18.4, 12.6), ...arch(17.8, 12).reverse()], -11.2, 3.4, L.white).wall(0, -4, 36, 15, 11);
  /* Light runs round inside the arch. */
  for (const z of [-7.4, -2.4, 2.6]) yard.prism([...arch(17.82, 12.02), ...arch(17.7, 11.9).reverse()], z - 0.09, z + 0.09, L.coolStrip);
  yard.prism(arch(17.8, 12), -11.1, -10.8, L.navy).glass(0, 4.4, -10.78, 25, 4.8, 12, 2, L.cool);
  /* The line itself, with a pair of magnets to focus the beam on each side of the chamber. */
  yard.rod([-17, beam, 0], [-0.57 * size, beam, 0], 0.24, L.steel, 28).rod([0.57 * size, beam, 0], [17, beam, 0], 0.24, L.steel, 28);
  const focus = (x: number, look: Look) => {
    yard.slab(x, floor, 0, 1.5, beam - floor - 1.25, 1.7, 0.3, L.dark);
    for (const k of [0, 1, 2, 3]) {
      const a = (k * Math.PI) / 2 + Math.PI / 4;
      const [y, z] = [Math.cos(a), Math.sin(a)];
      yard.rod([x - 0.6, beam + y * 1.05, z * 1.05], [x + 0.6, beam + y * 1.05, z * 1.05], 0.62, look, 36).rod([x - 0.78, beam + y * 0.8, z * 0.8], [x + 0.78, beam + y * 0.8, z * 0.8], 0.36, L.copper, 28);
    }
  };
  for (const side of [-1, 1]) {
    focus(side * 6, side < 0 ? L.blue : L.red);
    focus(side * 9.4, side < 0 ? L.red : L.blue);
    for (const at of [4.4, 7.7, 11.4, 13]) yard.rod([side * at - 0.12, beam, 0], [side * at + 0.12, beam, 0], 0.44, L.steel, 32);
    yard.slab(side * 15.8, floor, 0, 2.6, 6, 5, 0.5, L.concrete);
  }
  /* The tower. */
  yard.tube(11, 0, -19, 4.6, 33, L.white, 4.6, 72).tube(11, 33, -19, 5.1, 0.5, L.dark, 5.1, 72).tube(11, 33.5, -19, 4.7, 1.6, L.white, 4.7, 72).wall(11, -19, 9.4, 9.4, 34);
  yard.tube(11, 32.94, -19, 5, 0.06, L.coolStrip, 5, 72).box(11, 2, -14.4, 0.16, 29, 0.1, L.coolStrip);
  yard.stone("STFC DARESBURY", -7, 11.8, 0.7).bed(17, 11, 4.6, 5).tree(17, 11, 5);
  yard.light(-11, 9, 3.4, 1.4, COOL).light(0, 11, 5, 1.6).light(11, 9, 3.4, 1.4, COOL).light(0, 8, -7, 0.8, COOL).light(-6, 3.4, 14, 0.5).light(14, 7, 12, 0.6).light(4, 14, -12, 0.8);
  yard.cover(0, 0, 4, 3, 3);
  return { yard, at: [0, floor, 0], size, turn: 0, look: 6.4 };
}

/* The adder: the grid's control tower, with the breadboards as its front. Two power lines arrive behind it. */
function gridTower(): Site {
  const yard = new Yard().plot(L.paving);
  const [size, foot] = [8.4, 3.7];
  const high = 2 * 0.87 * size;
  const top = foot + high;
  /* The tower: a frame round the board, and a lobby under it. */
  yard.slab(0, 0, -7.4, 14, top + 2.4, 9.6, 1.6, L.white, L.dark).wall(0, -7.4, 14, 9.6, top + 2.4);
  for (const side of [-1, 1]) yard.box(side * 6.15, 0, -0.7, 1.7, top + 2.4, 4.6, L.white);
  yard.box(0, top + 0.2, -0.7, 10.7, 2.2, 4.6, L.white).box(0, foot - 0.6, -0.7, 10.7, 0.6, 4.6, L.white);
  yard.box(0, foot, -2.7, 10.7, high + 0.2, 0.4, L.dark);
  /* Light in the frame falls on the board from both sides and from above. */
  for (const side of [-1, 1]) yard.box(side * 5.26, foot + 0.2, 0.9, 0.07, high - 0.2, 0.12, L.strip);
  yard.box(0, top + 0.11, 0.9, 10.4, 0.07, 0.12, L.strip);
  yard.glass(0, 0, -2.4, 10.6, foot - 0.6, 6, 1).door(0, 0, -2.1);
  round(yard, 0, -7.4, 14, 9.6, [0, 1, 2, 3, 4].map((k) => [1.6 + k * 3.7, 2.1]), true, L.glass);
  for (const side of [-1, 1]) {
    const px = side * 15;
    yard.lattice(px, 0, -14, 21, 2.6, 0.5, L.steel, 8);
    [19.6, 16.8].forEach((y, i) => {
      const arm = 2.6 + i;
      yard.rod([px - arm, y, -14], [px + arm, y, -14], 0.09, L.steel, 8);
      for (const end of [-1, 1]) {
        for (let k = 0; k < 4; k++) yard.tube(px + end * arm, y - 0.36 - k * 0.24, -14, 0.17, 0.12, L.copper, 0.17, 14);
        yard.cable([px + end * arm, y - 1.1, -14], [side * 6.9, top - 1.5 - i * 1.6, -9 + end], 1.3, L.rubber, 0.05);
      }
    });
    yard.bed(side * 13.6, 6.6, 9, 9.6, 1.6).tree(side * 12, 4.6, 6.4).tree(side * 15.8, 8.4, 5.4);
  }
  yard.sign("GRID CONTROL", 0, top + 0.86, 1.6, 0.86);
  yard.light(0, 9, 9, 1.8, COOL).light(0, 17, 7, 1.3, COOL).light(0, 2.6, 1.4, 0.7).light(-12, 7, 10, 0.7).light(12, 7, 10, 0.7).light(-13, 9, -8, 0.6).light(13, 9, -8, 0.6);
  return { yard, at: [0, foot, -1.4], size, lean: 1.5, look: 9.6 };
}

/* Kaizen Radical: a production floor, and the station in front that every machine on it reports to. */
function kaizenFloor(): Site {
  const yard = new Yard().plot(L.paving);
  const size = 7.4;
  const base = 1.1;
  /* One wide floor under a thin roof, with light in its ceiling. */
  yard.slab(0, 0, -15.4, 38, 0.3, 17.6, 1.6, L.smooth, L.floor);
  yard.slab(0, 9.2, -15.2, 39, 1.5, 19, 2, L.navy).slab(0, 0.3, -23.6, 37, 8.9, 1.2, 0.5, L.white).wall(0, -23.6, 37, 1.2, 9.2);
  round(yard, 0, -23.6, 37, 1.2, [[4.4, 3]], false);
  for (const z of [-20, -15, -10]) yard.box(0, 9.12, z, 33, 0.09, 0.4, L.coolStrip);
  for (const px of [-17.6, -8.8, 8.8, 17.6]) yard.tube(px, 0.3, -7.4, 0.26, 8.9, L.white, 0.26, 28);
  yard.glass(0, 4.4, -22.96, 33, 3, 15, 1, L.cool);
  /* Six machines. The light on each is red until it reports again, then green. */
  for (let i = 0; i < 6; i++) {
    const px = -14.5 + i * 5.8;
    const when = 1 + i * 0.4;
    yard.slab(px, 0.3, -15.6, 4.2, 3, 3.4, 0.5, L.white).slab(px, 0.3, -15.6, 4.3, 0.4, 3.5, 0.5, L.dark);
    yard.glass(px - 0.5, 1.4, -13.88, 2.2, 1.3, 1, 1, L.cool);
    yard.tube(px + 1.4, 3.3, -15, 0.07, 0.5, L.steel, 0.07, 14);
    yard.tube(px + 1.4, 3.8, -15, 0.24, 0.55, lit("#58d08a", 3, when), 0.24, 28).tube(px + 1.4, 4.39, -15, 0.24, 0.55, lit("#e0584a", 3, -9, when), 0.24, 28);
  }
  /* Work moves past them on one belt. */
  yard.slab(0, 1, -11.6, 34, 0.26, 1.5, 0.7, L.rubber);
  for (let i = 0; i < 7; i++) yard.box(-15 + i * 5, 0.3, -11.6, 0.18, 0.7, 1.1, L.steel);
  yard.move([0, 1.26, -11.6], (work) => { for (let i = 0; i < 9; i++) work.slab(-13.2 + i * 3.3, 0, 0, 1.1, 0.5, 0.8, 0.14, i % 2 ? L.blue : L.amber); }, ({ position }, time) => (position.x = -1.6 + ((time * 1.1) % 6.6) / 2));
  yard.slab(0, 0, 3.4, 1.52 * size + 2.2, base, 1.1 * size + 2.2, 1.6, L.concrete, L.smooth).rim(0, base - 0.2, 3.4, 1.52 * size + 2.3, 1.1 * size + 2.3, 1.65);
  yard.bed(-15.6, 8.6, 6.4, 8).tree(-16.4, 7, 6.2).tree(-14.6, 10.8, 5).bed(15.6, 8.6, 6.4, 8).tree(15.4, 8.6, 6.6);
  yard.sign("KAIZEN RADICAL", 0, 9.52, -5.7, 0.9);
  yard.light(-11, 7.8, -9, 1.2, COOL).light(0, 7.8, -9, 1.1, COOL).light(11, 7.8, -9, 1.2, COOL).light(0, 7.8, -19, 0.8, COOL).light(-7, 9, 11, 1.1).light(7, 9, 11, 1.1).light(0, 11, 0, 0.8);
  yard.cover(0, 3.4, 1.5 * size, 1.05 * size, 5);
  return { yard, at: [0, base, 3.4], size, turn: 0, look: 5.4 };
}

/* IT Rapid Support: a security centre. The shield is on the screen across its front, over the server room. */
function securityCentre(): Site {
  const yard = new Yard().plot(L.paving);
  const size = 12.4;
  const floor = 5;
  yard.slab(0, 0, -6.6, 27, 0.3, 19, 2, L.smooth, L.floor);
  yard.slab(0, floor, -9.6, 25, 13, 15, 2, paint("#465069", "panels", 0.45), L.dark).wall(0, -9.6, 25, 15, 18);
  yard.slab(0, floor - 0.5, -7.6, 27, 0.6, 20, 2.2, L.white).rim(0, floor - 0.57, -7.6, 26.2, 19.2, 2, L.coolStrip);
  for (const x of [-12, -6, 6, 12]) yard.tube(x, 0.3, 0.8, 0.26, floor - 0.8, L.white, 0.26, 28);
  /* The servers stand behind the entrance. */
  yard.box(0, 0.3, -6, 24, floor - 0.8, 0.3, L.navy);
  for (let i = 0; i < 12; i++) {
    const x = -11.4 + i * 1.9 + (i > 5 ? 1.9 : 0) - 0.95;
    yard.box(x, 0.3, -4.8, 1.5, 3.5, 1.4, L.black);
    yard.quad([x - 0.6, 0.6, -4.08], [x + 0.6, 0.6, -4.08], [x + 0.6, 3.5, -4.08], [x - 0.6, 3.5, -4.08], { color: "#7fa4ff", kind: "leds", glow: 1.7 }, 7, 18);
  }
  yard.door(0, 0.3, -3.6, 2.6, 2.9);
  round(yard, 0, -9.6, 25, 15, [0, 1, 2].map((k) => [6.4 + k * 3.8, 2.2]));
  /* The screen's frame on the wall. */
  yard.box(0, 6.1, -2, 1.4 * size + 0.9, 0.84 * size, 0.6, L.black);
  yard.dish(7.4, 18, -11, 1.8, 0.5, 0.8);
  yard.bed(-16.6, 7.6, 5, 9.4).tree(-16.6, 5.4, 6.8).tree(-16.8, 9.8, 5.4).bed(16.6, 7.6, 5, 9.4).tree(16.6, 7.6, 6.6);
  yard.sign("IT RAPID SUPPORT", 0, floor + 0.1, 2.05, 0.72);
  yard.light(-8, 4, 0.6, 0.6, COOL).light(8, 4, 0.6, 0.6, COOL).light(0, 4, -2.6, 0.6, COOL).light(-6, 16.4, 4, 0.8, COOL).light(6, 16.4, 4, 0.8, COOL).light(-14, 7, 11, 0.7).light(14, 7, 11, 0.7);
  return { yard, at: [0, 1.85, 1.05], size, turn: 0, without: ["Stand", "Keyboard", "Mouse"], look: 9.2 };
}

/* GLXY News: a small studio for mobile esports. The laptop on its roof shows the site, and a phone stands by the way in. */
function newsroom(): Site {
  const yard = new Yard().plot(L.paving);
  const [size, floor] = [11.2, 5.2];
  yard.slab(0, 0, -2, 25, 0.3, 19.6, 3, L.smooth, L.floor);
  yard.slab(0, 0.3, -2.4, 21, floor - 0.8, 15.6, 2.4, L.dark).slab(0, floor - 0.55, -2, 23.4, 0.55, 17.6, 3, L.white).rim(0, floor - 0.62, -2, 22.6, 16.8, 2.8).wall(0, -2, 22, 16, floor);
  yard.glass(0, 0.3, 5.44, 16, floor - 1.1, 8, 1).door(0, 0.3, 5.6);
  /* A quiet block closes the square behind it. */
  yard.slab(0, 0, -19.4, 32, 13.4, 9.4, 2, paint("#565f73", "panels", 0.6), L.dark).wall(0, -19.4, 32, 9.4, 13.4);
  for (let k = 0; k < 3; k++) yard.glass(0, 1.6 + k * 4, -14.66, 27, 2.3, 14, 1, k === 1 ? L.cool : L.glass);
  round(yard, 0, -19.4, 32, 9.4, [0, 1, 2].map((k) => [1.6 + k * 4, 2.3]), true, L.glass);
  /* The phone: the games are played on one, and so is the news read. */
  yard.slab(15.4, 0, 7.4, 4.6, 0.3, 3, 0.6, L.smooth);
  yard.put(15.4, 0.3, 7.4, -0.22, () =>
    yard.tip(0, 3.2, 0, Math.PI / 2, () => {
      yard.slab(0, -0.19, 0, 3.1, 0.38, 6.4, 0.42, L.black, L.black).slab(0, 0.16, 0, 2.86, 0.05, 6.16, 0.34, { ...L.black, glow: 0 }, { color: "#2b478f", glow: 0.7, rough: 0.1 });
    }).sign("MOBILE", 0, 3.6, 0.2, 0.27).sign("ESPORTS", 0, 3.1, 0.2, 0.27)
  );
  yard.bed(-16, 8, 6, 9).tree(-16.6, 5.8, 6.6).tree(-15.2, 10.2, 5.2).bed(16.6, -4, 5, 8).tree(16.6, -4, 6.6);
  yard.sign("GLXY NEWS", 0, floor, 6.5, 0.7);
  yard.light(-7, 3.6, 8.4, 0.7).light(7, 3.6, 8.4, 0.7).light(-14, 7, 11, 0.7).light(12, 6, 11, 0.7).light(0, 14, 9, 0.8, COOL).light(-10, 9, -11, 0.7).light(10, 9, -11, 0.7);
  return { yard, at: [0, floor + 0.05, -2.4], size, turn: 0, look: 7.4 };
}

/* Arm: a ground station. The pyramid stands on a round plinth, and the pair in orbit is in the sky over it. */
function groundStation(): Site {
  const yard = new Yard().plot(L.paving);
  const size = 7.6;
  const base = 0.8;
  yard.disc(0, 0, 0, 9, base, L.white, L.floor).disc(0, base - 0.22, 0, 9.06, 0.07, L.coolStrip);
  /* The station's own building lies low behind it, glazed from end to end. */
  yard.slab(0, 0, -18, 34, 0.3, 11.4, 5.6, L.smooth).slab(0, 0.3, -18, 32, 6, 9.4, 4.6, L.dark).slab(0, 6.3, -18, 34, 0.8, 11.4, 5.6, L.white).rim(0, 6.22, -18, 33, 10.4, 5.1, L.coolStrip).wall(0, -18, 33, 10.4, 7);
  yard.glass(0, 0.3, -13.24, 22, 5.8, 11, 2, L.cool);
  yard.put(0, 0, -22.76, Math.PI, () => yard.glass(0, 0.3, 0, 22, 5.8, 11, 2, L.cool));
  yard.move([11.4, 7.1, -18.6], (dish) => dish.dish(0, 0, 0, 3.4, 0, 0.85), ({ rotation }, time) => (rotation.y = -0.5 + 0.35 * Math.sin(time * 0.3)));
  yard.bed(-15.6, 5, 5.6, 9.4, 1.8).tree(-15.8, 3, 6.6).tree(-15.2, 7.6, 5.4).bed(15.6, 5, 5.6, 9.4, 1.8).tree(15.6, 5, 6.4);
  yard.sign("ARM", -9, 7.1, -12.75, 1.9);
  yard.light(-7, 8, 6, 1.2, COOL).light(7, 8, 7, 1.2, COOL).light(0, 9, -5, 0.8, COOL).light(-9, 5, -10.4, 0.9).light(9, 5, -10.4, 0.9).light(-13, 7, 9, 0.5).light(13, 7, 9, 0.5);
  yard.cover(-0.6, -1.4, 6, 5.4, 5);
  return { yard, at: [0, base, 0], size, turn: 0, look: 7.6, above: 14.5 };
}

/* The lab's radar station: a shelter with the operator's screen in its mouth, beside a tower whose aerial goes round. */
function radarStation(): Site {
  const yard = new Yard().plot(L.paving);
  const [r, x] = [11.4, 2.4];
  const arch = (radius: number): [number, number][] => Array.from({ length: 49 }, (_, i) => [x + radius * Math.cos((i / 48) * Math.PI), 0.02 + radius * 0.98 * Math.sin((i / 48) * Math.PI)]);
  yard.prism([...arch(r), ...arch(r - 0.5).reverse()], -13, 3.4, L.white).wall(x, -5, 2 * r, 16, r * 0.8);
  yard.prism(arch(r - 0.4), -13.2, -12.9, L.navy);
  for (const z of [-8.6, -3, 2.6]) yard.prism([...arch(r - 0.48), ...arch(r - 0.6).reverse()], z - 0.08, z + 0.08, L.coolStrip);
  yard.slab(x, 0, -4.4, 2 * r - 1.1, 0.5, 17, 0.8, L.smooth, L.floor);
  yard.put(x, 0, -13.24, Math.PI, () => yard.glass(0, 2, 0, 13, 4.4, 7, 2, L.cool));
  /* The tower: a slim shaft, a cab with glass all round, and the aerial. */
  const [tx, tz, high] = [-14.6, -9, 19.6];
  yard.lathe(tx, 0, tz, [[2.5, 0], [2.2, 0.8], [1.3, 5], [1.1, 11], [1.3, high - 5], [3.1, high - 3.4]], L.white, 48).wall(tx, tz, 4, 4, high);
  yard.tube(tx, high - 3.4, tz, 3.1, 0.35, L.white, 3.2, 48);
  for (let k = 0; k < 12; k++) yard.put(tx, 0, tz, (k * Math.PI) / 6, () => yard.glass(0, high - 3.05, 2.62, 1.42, 2.1, 1, 1, L.cool));
  yard.tube(tx, high - 0.9, tz, 3.4, 0.4, L.white, 3.1, 48).tube(tx, high - 0.96, tz, 3.2, 0.06, L.coolStrip, 3.2, 48).tube(tx, high - 0.5, tz, 0.4, 1.3, L.steel, 0.34, 24);
  yard.move([tx, high + 0.9, tz], (aerial) => {
    aerial.slab(0, -0.1, 0, 1.1, 0.6, 1.1, 0.3, L.dark);
    const bow = (at: number) => 0.9 - at * at * 0.06;
    for (let i = 0; i < 20; i++) {
      const [a, b] = [-3.4 + i * 0.34, -3.4 + (i + 1) * 0.34];
      aerial.quad([a, 0.5, bow(a)], [b, 0.5, bow(b)], [b, 2.6, bow(b) + 0.35], [a, 2.6, bow(a) + 0.35], L.white);
      for (const [y, off] of [[0.5, 0], [2.6, 0.35]]) aerial.rod([a, y, bow(a) + off], [b, y, bow(b) + off], 0.07, L.red, 8);
    }
    aerial.rod([0, 0.5, 0.2], [0, 1.2, 2.6], 0.08, L.steel, 12).slab(0, 1, 2.6, 1.2, 0.4, 0.4, 0.15, L.dark);
  }, ({ rotation }, time) => (rotation.y = time * 1.5));
  yard.bed(-14.6, 6.4, 8, 8.4, 1.8).tree(-16.4, 4.6, 6).tree(-13, 8, 5.2).bed(17.4, 4, 3.6, 13).tree(17.4, 0.4, 6.4).tree(17.4, 6.6, 5.2);
  yard.stone("RADAR STATION", 2.4, 11.8, 0.7);
  yard.light(x - 6, 8, 3, 1.2, COOL).light(x + 6, 8, 3, 1.2, COOL).light(x, 7, -8, 0.9, COOL).light(-11, 7, 1, 0.8).light(-14, 6, 11, 0.6).light(-11, 24, -4, 0.5, COOL).light(2.4, 3.6, 14, 0.5);
  yard.cover(x, -2, 13, 8, 4);
  return { yard, at: [x + 0.6, 0.5, -1.4], size: 9.4, turn: 0, look: 6.4 };
}

/* The flight controller: the roof of the workshop where the rescue drone is built, held up by its four corners. */
function droneWorks(): Site {
  const yard = new Yard().plot(L.paving);
  const [size, lean, x, z] = [9.6, 0.62, 0, -1.5];
  const middle = 7.6;
  /* The holes in the board are 30.5 mm apart. */
  const hole = (15.25 / 27) * size;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const [px, pz, top] = [x + sx * hole, z + sz * hole * Math.cos(lean), middle - sz * hole * Math.sin(lean)];
      yard.lathe(px, 0.3, pz, [[0.75, 0], [0.7, 0.2], [0.42, 0.7], [0.4, top - 1.3], [0.6, top - 0.95]], L.white, 40).tube(px, top - 0.66, pz, 0.62, 0.3, L.copper, 0.62, 40);
    }
  yard.slab(x, 0, z, 16, 0.3, 14, 2, L.smooth, L.floor);
  /* One bench under it, with the drone that is being built. */
  yard.slab(x, 1.3, z, 5.4, 0.16, 2.6, 0.5, L.white).slab(x, 0.3, z, 1.4, 1, 1.2, 0.4, L.dark);
  yard.slab(x, 1.72, z, 0.9, 0.3, 1.1, 0.3, L.black);
  for (const [ax, az] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) yard.rod([x, 1.9, z], [x + ax * 1.05, 1.98, z + az * 0.85], 0.06, L.black, 12).tube(x + ax * 1.05, 1.9, z + az * 0.85, 0.12, 0.24, L.steel, 0.1, 20).tube(x + ax * 1.05, 2.16, z + az * 0.85, 0.56, 0.02, L.steel, 0.56, 36);
  /* The workshop behind, joined to the board by its cables. */
  yard.slab(0, 0, -19, 34, 10.6, 10.4, 2, L.navy, L.dark).wall(0, -19, 34, 10.4, 10.6);
  yard.glass(0, 0.1, -13.76, 28, 4.6, 14, 1).glass(0, 6.4, -13.76, 28, 2, 14, 1, L.cool);
  round(yard, 0, -19, 34, 10.4, [[1.6, 2.4], [6.4, 2]], true, L.glass);
  for (let k = 0; k < 5; k++) yard.cable([-3 + k * 1.5, 9.6, -13.8], [x - 2.1 + k * 1.05, middle + 3.7, z - 5.2], 0.9, [L.red, L.black, L.amber, L.blue, L.white][k], 0.11);
  yard.bed(-15.4, 6.4, 6, 10).tree(-15.8, 3.8, 6.6).tree(-14.8, 9, 5.2).bed(15.4, 6.4, 6, 10).tree(15.4, 6.4, 6.6);
  yard.stone("DRONE WORKS", -4, 11.8, 0.7);
  yard.light(-3.5, 4.8, 2.4, 0.9, COOL).light(3.5, 4.8, 2.4, 0.9, COOL).light(0, 13, 8, 1.2, COOL).light(-11, 7, -9.6, 0.9).light(11, 7, -9.6, 0.9).light(-13, 7, 11, 0.6).light(13, 7, 11, 0.6);
  return { yard, at: [x, middle - (0.17 * Math.cos(lean) + 0.7 * Math.sin(lean)) * size, z], size, lean, look: 6.6 };
}

/* The startup under an NDA: a black house in water, with one bridge and no name. */
function blackHouse(): Site {
  const stone = paint("#4c525e", "paving", 0.4);
  const yard = new Yard().plot(stone);
  const turn = -0.6;
  /* The pool has an edge, and lamps under the water's rim. */
  yard.disc(0, 0, -4, 14.4, 0.42, L.black).tube(0, 0.425, -4, 13.9, 0.012, L.water, 13.9, 96);
  yard.lathe(0, 0.36, -4, [[14.43, 0], [14.43, 0.05]], L.coolStrip, 96);
  yard.put(0, 0, -4, turn, () => {
    yard.slab(0, 0.3, 0, 13.6, 0.45, 13.6, 0.3, L.black);
    /* The bridge to a side without a door. */
    yard.box(0, 0.4, 10.6, 2.8, 0.36, 8, L.black);
    for (const side of [-1, 1]) yard.box(side * 1.34, 0.765, 10.6, 0.06, 0.03, 7.9, L.coolStrip);
  });
  for (const [tx, tz, h] of [[-16.4, -19, 7.4], [-10.6, -22, 6.2], [11, -22, 7], [16.6, -18.6, 6.2]]) yard.tree(tx, tz, h);
  yard.light(-10, 1.2, 6, 0.4, COOL).light(9, 1.2, 5, 0.4, COOL).light(-12, 1.4, -10, 0.4, COOL).light(4, 6, 12, 0.6, COOL).light(-13, 5, -17, 0.5, COOL).light(13, 5, -17, 0.5, COOL);
  return { yard, at: [0, 0.75, -4], size: 10.6, turn, look: 6 };
}

/* IEEE McMaster: the team's lab, with the humanoid in front of it that the bionic arm belongs to. */
function humanoidLab(): Site {
  const yard = new Yard().plot(L.paving);
  const base = 0.7;
  yard.disc(0, 0, -1, 7.4, base, L.white, L.floor).disc(0, base - 0.22, -1, 7.46, 0.07, L.strip);
  /* Two floors of glass under a thin roof. */
  yard.slab(0, 0, -18, 36, 0.3, 11.6, 1.6, L.smooth).slab(0, 0.3, -18.4, 32, 9.4, 9.6, 1.2, L.dark).slab(0, 9.7, -18, 36, 0.8, 12, 2, L.white).rim(0, 9.62, -18, 35, 11, 1.7).wall(0, -18, 35, 11, 10.5);
  yard.slab(0, 4.8, -13.5, 32.4, 0.5, 0.8, 0.2, L.white).glass(0, 0.3, -13.54, 30, 4.5, 14, 1).glass(0, 5.3, -13.54, 30, 4.3, 14, 1, L.cool);
  round(yard, 0, -18.4, 32, 9.6, [[1.2, 2.8], [5.6, 2.8]]);
  yard.bed(-15.4, 6, 6, 10).tree(-15.8, 3.6, 6.8).tree(-14.8, 8.6, 5.4).bed(15.4, 6, 6, 10).tree(15.4, 6, 6.8);
  yard.sign("IEEE McMASTER", 10.4, 10.5, -12.45, 0.92);
  yard.light(-6, 12, 9, 1.7, COOL).light(7, 10, 10, 1.4).light(0, 6, 9, 0.9, COOL).light(-10, 8, -8, 0.9).light(10, 8, -8, 0.9).light(-13, 7, 11, 0.5).light(13, 7, 11, 0.5);
  yard.cover(0, -1, 3.6, 3, 3);
  const humanoid = { x: 1.2, y: base, z: -1, high: 13.4 };
  return { yard, ...forearm(humanoid), humanoid, look: 7.2 };
}

/* How the bionic arm has to stand to be the humanoid's: its socket is at the elbow, and it is a little larger than life. */
export const ELBOW = { x: -0.196, y: 0.655, z: 0.045 };
const ROLL = -0.52;
function forearm({ x, y, z, high }: NonNullable<Seat["humanoid"]>): Pick<Seat, "at" | "size" | "roll" | "turn"> {
  const size = 0.2 * high;
  /* From the socket to the middle of the model, in its own units. */
  const [dx, dy] = [-166 / 244.3, 123 / 244.3];
  const [c, s] = [Math.cos(ROLL), Math.sin(ROLL)];
  return { at: [x + ELBOW.x * high + (dx * c - dy * s) * size, y + ELBOW.y * high + (dx * s + dy * c) * size - 0.7 * size, z + ELBOW.z * high], size, roll: ROLL, turn: 0 };
}

/* How high the deck is from which the drone takes off. */
export const DECK = 1.5;

/* The rescue base: a deck to take off from, its hangar, and the tower from which the search is led. */
function rescueBase(): Site {
  const yard = new Yard().plot(L.paving);
  yard.disc(0, 0, 0, 10.8, DECK, L.white, paint("#2f343f", "plain", 0.6));
  yard.disc(0, DECK - 0.28, 0, 10.86, 0.08, L.strip);
  /* The markings, a little over the deck. */
  const band = (inner: number, outer: number, look: Look) => {
    for (let i = 0; i < 96; i++) {
      const [a, b] = [(i / 96) * Math.PI * 2, ((i + 1) / 96) * Math.PI * 2];
      yard.quad([Math.sin(a) * outer, DECK + 0.02, Math.cos(a) * outer], [Math.sin(b) * outer, DECK + 0.02, Math.cos(b) * outer], [Math.sin(b) * inner, DECK + 0.02, Math.cos(b) * inner], [Math.sin(a) * inner, DECK + 0.02, Math.cos(a) * inner], look);
    }
  };
  band(9.5, 9.9, L.amber);
  band(7.6, 7.95, L.line);
  for (const x of [-2, 2]) yard.box(x, DECK, 0, 0.9, 0.02, 7, L.line);
  yard.box(0, DECK, 0, 3.2, 0.02, 0.9, L.line);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    yard.tube(Math.sin(a) * 10.3, DECK, Math.cos(a) * 10.3, 0.15, 0.14, { color: i % 2 ? "#58d08a" : "#cfe0ff", kind: "pulse", glow: 4 }, 0.12, 16);
  }
  /* The hangar, open to the deck. */
  yard.slab(-3, 0, -19.4, 28, 0.2, 10.4, 1.4, L.smooth, L.floor).slab(-3, 8, -19.2, 29, 1.7, 11.4, 2, L.red).rim(-3, 7.92, -19.2, 28, 10.4, 1.7);
  yard.slab(-3, 0.2, -23.6, 27, 7.8, 1, 0.4, L.white).wall(-3, -23.6, 27, 1, 8);
  for (const x of [-16.2, 10.2]) yard.slab(x, 0.2, -19.4, 0.8, 7.8, 9.2, 0.35, L.white);
  yard.glass(-3, 3.4, -23.06, 22, 3, 11, 1, L.cool);
  round(yard, -3, -23.6, 27, 1, [[3.4, 3]], false);
  /* The tower. */
  const [tx, tz] = [15.8, -15.6];
  yard.lathe(tx, 0, tz, [[2.2, 0], [1.9, 1], [1.7, 9.6], [3.4, 11.6]], L.white, 48).wall(tx, tz, 7, 7, 15).tube(tx, 11.6, tz, 3.4, 0.3, L.white, 3.5, 48);
  for (let k = 0; k < 12; k++) yard.put(tx, 0, tz, (k * Math.PI) / 6, () => yard.glass(0, 11.9, 2.94, 1.6, 2.3, 1, 1, L.cool));
  yard.tube(tx, 14.2, tz, 3.7, 0.4, L.white, 3.4, 48).tube(tx, 14.14, tz, 3.5, 0.06, L.strip, 3.5, 48).tube(tx, 14.6, tz, 0.07, 3.2, L.steel, 0.04, 12).ball(tx, 17.9, tz, 0.17, L.beacon);
  yard.rod([14.6, 0, 3], [14.6, 7, 3], 0.08, L.white, 16);
  yard.move([14.6, 6.8, 3], (sock) => { for (let i = 0; i < 5; i++) sock.rod([i * 0.55, -i * 0.05, 0], [(i + 1) * 0.55, -(i + 1) * 0.05, 0], 0.42 - i * 0.05, i % 2 ? L.white : L.red, 24); }, ({ rotation }, time) => (rotation.y = -0.5 + 0.3 * Math.sin(time * 0.9) + 0.1 * Math.sin(time * 2.3)));
  yard.bed(-16.4, 7.4, 5.4, 9).tree(-16.6, 5.4, 6.4).tree(-16, 9.8, 5.2).bed(16.6, 9, 5, 6.4).tree(16.6, 9, 6);
  yard.sign("RESCUE BASE", -3, 8.42, -13.5, 0.95);
  yard.light(-9, 6.8, -16, 1.1).light(4, 6.8, -16, 1.1).light(-8, 9, 8, 1).light(8, 9, 8, 1).light(0, 10, -8, 0.9, COOL).light(-14, 7, 11, 0.5).light(13, 7, -8, 0.7);
  yard.cover(0, 0, 0.1, 0.1, 0.2);
  return { yard, at: [0, DECK, 0], size: 7.2, turn: 0.35, look: 5.4 };
}

const SITES: Record<string, () => Site> = {
  siemens: motorWorks,
  "ngf-europe": cleanFactory,
  "stfc-daresbury": beamHall,
  "discrete-logic-adder": gridTower,
  "kaizen-radical": kaizenFloor,
  "it-rapid-support": securityCentre,
  "glxy-news": newsroom,
  arm: groundStation,
  "drone-tracking-research": radarStation,
  "stm32-flight-controller": droneWorks,
  "stealth-startup": blackHouse,
  "ieee-mcmaster": humanoidLab,
  "autonomous-uav": rescueBase,
};

/* The place in the city that an entry's object belongs to. */
export const siteOf = (id: string) => SITES[id]();
