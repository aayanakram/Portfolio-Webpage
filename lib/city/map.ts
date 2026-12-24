import { random as seeded } from "../accelerator/random.ts";
import { stops, type Side } from "./story.ts";

/*
 * The plan of the city, in metres seen from above: x to the east, z to the
 * south. Roads run along a grid. A cell between them holds buildings, or stands
 * open with one object in it.
 */
export const BLOCK = 60;
export const ROAD = 7; // half its width
export const PAVEMENT = 3;
export const COLUMNS = 6;
export const ROWS = 5;
/* The traffic keeps right, and so does the line to follow. */
const LANE = 3.2;
const CORNER = 7;

export type Point = { x: number; z: number };
export type Box = { x: number; z: number; w: number; d: number; h: number };
export type Place = Point & {
  /* From the object to the road that it faces. */
  out: Point;
  /* Where the line to it ends, and how far along the whole line that is. */
  halt: Point;
  along: number;
};

/* The hill where the story ends, north of the city. */
export const HILL = { x: 3.4 * BLOCK, z: -(ROWS + 1.05) * BLOCK, radius: 44, height: 15 };

const SIDES: Record<Side, [number, number]> = { north: [0, 1], south: [0, -1], east: [1, 0], west: [-1, 0] };
const centre = (column: number, row: number): Point => ({ x: (column + 0.5) * BLOCK, z: -(row + 0.5) * BLOCK });
const open = new Set(stops.map(({ cell }) => cell.join()));

/* ---- The way through the city ---- */

/* A junction, and the direction in which the car leaves it. */
type Leg = { i: number; j: number; di: number; dj: number };

/* The shortest way that never turns round, from the middle of one street to the middle of another. The first and the last leg are those two streets. */
function way(from: Leg, to: { i: number; j: number; alongI: boolean }): Leg[] {
  const queue: Leg[][] = [[from]];
  const seen = new Set<string>();
  for (let legs = queue.shift(); legs; legs = queue.shift()) {
    const { i, j, di, dj } = legs[legs.length - 1];
    const lands = to.alongI ? di !== 0 && j === to.j && Math.min(i, i + di) === to.i : dj !== 0 && i === to.i && Math.min(j, j + dj) === to.j;
    if (lands && legs.length > 1) return legs;
    const [ni, nj] = [i + di, j + dj];
    for (const [ti, tj] of [[di, dj], [-dj, di], [dj, -di]]) {
      const next = { i: ni, j: nj, di: ti, dj: tj };
      if (ni + ti < 0 || ni + ti > COLUMNS || nj + tj < 0 || nj + tj > ROWS || seen.has(Object.values(next).join())) continue;
      seen.add(Object.values(next).join());
      queue.push([...legs, next]);
    }
  }
  throw new Error("No way there");
}

const right = ({ di, dj }: Leg): Point => ({ x: dj * LANE, z: di * LANE });
const middle = (leg: Leg): Point => {
  const { x, z } = right(leg);
  return { x: (leg.i + leg.di / 2) * BLOCK + x, z: -(leg.j + leg.dj / 2) * BLOCK + z };
};

function plan() {
  const line: Point[] = [];
  const far: number[] = [];
  const add = (point: Point) => {
    const last = line[line.length - 1];
    far.push(last ? far[far.length - 1] + Math.hypot(point.x - last.x, point.z - last.z) : 0);
    line.push(point);
  };
  /* The car begins in the south west, facing north. */
  let leg: Leg = { i: 0, j: 0, di: 0, dj: 1 };
  add(middle(leg));
  const places = stops.map(({ cell: [column, row], side }): Place => {
    const [si, sj] = SIDES[side];
    const legs = way(leg, si ? { i: column + (si > 0 ? 1 : 0), j: row, alongI: false } : { i: column, j: row + (sj > 0 ? 1 : 0), alongI: true });
    for (let k = 1; k < legs.length; k++) {
      const [a, b] = [legs[k - 1], legs[k]];
      if (a.di === b.di && a.dj === b.dj) continue;
      /* Round the corner, where the two lanes would cross. */
      const [p, q] = [right(a), right(b)];
      const at = { x: b.i * BLOCK + p.x + q.x, z: -b.j * BLOCK + p.z + q.z };
      const start = { x: at.x - a.di * CORNER, z: at.z + a.dj * CORNER };
      const end = { x: at.x + b.di * CORNER, z: at.z - b.dj * CORNER };
      for (let s = 0; s <= 8; s++) {
        const t = s / 8;
        const mix = (from: number, over: number, to: number) => (1 - t) ** 2 * from + 2 * t * (1 - t) * over + t * t * to;
        add({ x: mix(start.x, at.x, end.x), z: mix(start.z, at.z, end.z) });
      }
    }
    leg = legs[legs.length - 1];
    const halt = middle(leg);
    add(halt);
    const { x, z } = centre(column, row);
    /* A little nearer to its street than the middle of the cell. */
    return { x: x + si * 5, z: z - sj * 5, out: { x: si, z: -sj }, halt, along: far[far.length - 1] };
  });
  return { line, far, places };
}

/* The white line on the road from the first stop to the last, the distance along it at each point, and where each object stands. */
export const { line, far, places } = plan();
export const start = { ...line[0], heading: 0 };

/* The ground that belongs to each object, between its pavements. No car gets onto it. */
export const plots: Box[] = stops.map(({ cell: [column, row] }) => ({ ...centre(column, row), w: BLOCK - 2 * (ROAD + PAVEMENT), d: BLOCK - 2 * (ROAD + PAVEMENT), h: 0 }));

/* ---- Buildings ---- */

export function buildings(): Box[] {
  const random = seeded(344);
  const made: Box[] = [];
  /* Splits a plot until the pieces are the size of a building. */
  const fill = (x: number, z: number, w: number, d: number, tall: number) => {
    const long = Math.max(w, d);
    if (long > 26 || (long > 17 && random() < 0.62)) {
      const share = 0.38 + random() * 0.24;
      const gap = 2.4;
      if (w > d) {
        const a = (w - gap) * share;
        const b = w - gap - a;
        fill(x - w / 2 + a / 2, z, a, d, tall);
        fill(x + w / 2 - b / 2, z, b, d, tall);
      } else {
        const a = (d - gap) * share;
        const b = d - gap - a;
        fill(x, z - d / 2 + a / 2, w, a, tall);
        fill(x, z + d / 2 - b / 2, w, b, tall);
      }
      return;
    }
    if (random() < 0.06) return;
    made.push({ x, z, w, d, h: 7 + random() ** 1.7 * tall });
  };
  for (let row = -1; row <= ROWS; row++)
    for (let column = -1; column <= COLUMNS; column++) {
      if (open.has(`${column},${row}`)) continue;
      const outside = row < 0 || column < 0 || row === ROWS || column === COLUMNS;
      /* The north is open country round the hill. */
      if (row === ROWS && column > 0 && column < COLUMNS) continue;
      const { x, z } = centre(column, row);
      const size = BLOCK - 2 * (ROAD + PAVEMENT);
      fill(x, z, size, size, outside ? 46 : 32);
    }
  return made;
}
