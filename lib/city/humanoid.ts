import { BufferGeometry, CatmullRomCurve3, CylinderGeometry, Float32BufferAttribute, Group, type Material, Mesh, SphereGeometry, TorusGeometry, Vector3 } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { ELBOW } from "./sites.ts";

/*
 * The humanoid that the bionic arm is for. It is 1 high and stands on 0, 0
 * facing +z, its right forearm left out: that is the model of the arm itself.
 */
type Ring = [y: number, wide: number, deep: number, z?: number, x?: number];
type Spot = [x: number, y: number, z: number];

/* A shell drawn over rounded cross-sections, smooth from one to the next, and closed at both ends. */
function shell(rings: Ring[], square = 2.6) {
  const [around, steps] = [44, (rings.length - 1) * 9];
  const through = (pick: (ring: Ring) => number) => new CatmullRomCurve3(rings.map((ring) => new Vector3(ring[0], pick(ring), 0)), false, "centripetal");
  const [wide, deep, zs, xs] = [through((r) => r[1]), through((r) => r[2]), through((r) => r[3] ?? 0), through((r) => r[4] ?? 0)];
  const at: number[] = [];
  const index: number[] = [];
  const round = (value: number) => Math.sign(value) * Math.abs(value) ** (2 / square);
  for (let j = 0; j <= steps; j++) {
    const t = j / steps;
    const [w, d, z, x] = [wide, deep, zs, xs].map((curve) => curve.getPoint(t));
    for (let i = 0; i < around; i++) {
      const a = (i / around) * Math.PI * 2;
      at.push(x.y + (round(Math.sin(a)) * Math.max(0.001, w.y)) / 2, w.x, z.y + (round(Math.cos(a)) * Math.max(0.001, d.y)) / 2);
      const next = (i + 1) % around;
      if (j < steps) index.push(j * around + i, j * around + next, (j + 1) * around + next, j * around + i, (j + 1) * around + next, (j + 1) * around + i);
    }
  }
  for (const j of [0, steps]) {
    const middle = at.length / 3;
    const [w, z, x] = [wide.getPoint(j / steps), zs.getPoint(j / steps), xs.getPoint(j / steps)];
    at.push(x.y, w.x, z.y);
    for (let i = 0; i < around; i++) {
      const [a, b] = [j * around + i, j * around + ((i + 1) % around)];
      index.push(...(j ? [a, b, middle] : [b, a, middle]));
    }
  }
  const made = new BufferGeometry();
  made.setAttribute("position", new Float32BufferAttribute(at, 3));
  made.setIndex(rings[0][0] > rings[rings.length - 1][0] ? index.reverse() : index);
  made.computeVertexNormals();
  return made;
}

/* The same along a limb: `rings` run from a (0) to b (1), as shares of its length. */
function limb(a: Spot, b: Spot, rings: Ring[], square?: number) {
  const [from, to] = [new Vector3(...a), new Vector3(...b)];
  const long = from.distanceTo(to);
  const made = shell(rings.map(([y, ...rest]): Ring => [y * long, ...rest]), square);
  const along = to.sub(from).normalize();
  const holder = new Group();
  holder.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), along);
  holder.position.copy(from);
  holder.updateMatrix();
  return made.applyMatrix4(holder.matrix);
}

const plain = (geometry: BufferGeometry) => {
  geometry.deleteAttribute("uv");
  return geometry;
};
const ball = (at: Spot, r: number) => plain(new SphereGeometry(r, 32, 20)).translate(...at);
/* A joint: a drum across the limb. */
const drum = ([x, y, z]: Spot, r: number, half: number) => plain(new CylinderGeometry(r, r, half * 2, 40)).rotateZ(Math.PI / 2).translate(x, y, z);
const ring = ([x, y, z]: Spot, r: number, thick: number) => plain(new TorusGeometry(r, thick, 12, 48)).rotateY(Math.PI / 2).translate(x, y, z);

export function humanoid(material: (name: string) => Material) {
  const group = new Group();
  const add = (name: string, parts: BufferGeometry[]) => {
    const made = mergeGeometries(parts);
    for (const part of parts) part.dispose();
    group.add(new Mesh(made, material(name)));
  };
  const both = <T,>(build: (side: -1 | 1) => T[]) => [...build(-1), ...build(1)];

  const hip = (s: number): Spot => [s * 0.056, 0.5, 0];
  const knee = (s: number): Spot => [s * 0.066, 0.275, 0.012];
  const ankle = (s: number): Spot => [s * 0.07, 0.056, -0.006];
  const shoulder = (s: number): Spot => [s * 0.142, 0.795, -0.004];
  const elbow: Spot = [ELBOW.x, ELBOW.y, ELBOW.z];
  const [elbowL, wristL]: Spot[] = [[0.186, 0.632, -0.016], [0.202, 0.492, 0.03]];

  add("white", [
    ...both((s) => [
      limb(hip(s), knee(s), [[0.06, 0.07, 0.08, 0, s * 0.004], [0.2, 0.092, 0.1, 0, s * 0.004], [0.5, 0.084, 0.092], [0.8, 0.066, 0.072], [0.9, 0.054, 0.06]]),
      limb(knee(s), ankle(s), [[0.1, 0.052, 0.056], [0.28, 0.068, 0.076, 0.008], [0.55, 0.058, 0.062, 0.005], [0.88, 0.04, 0.044]]),
      /* The knee's cap, and a shoe. */
      limb([knee(s)[0], knee(s)[1] + 0.03, knee(s)[2] + 0.024], [knee(s)[0], knee(s)[1] - 0.026, knee(s)[2] + 0.026], [[0, 0.018, 0.012], [0.3, 0.036, 0.024], [0.7, 0.034, 0.022], [1, 0.014, 0.01]]),
      limb([ankle(s)[0], 0.04, -0.045], [ankle(s)[0] + s * 0.008, 0.028, 0.105], [[0, 0.03, 0.03], [0.12, 0.05, 0.046], [0.45, 0.058, 0.05], [0.8, 0.062, 0.032], [1, 0.036, 0.018]]),
      /* A cap over each shoulder. */
      limb([shoulder(s)[0] - s * 0.012, shoulder(s)[1] + 0.012, 0], [shoulder(s)[0] + s * 0.05, shoulder(s)[1] - 0.012, 0], [[0, 0.07, 0.072], [0.35, 0.086, 0.088], [0.75, 0.07, 0.072], [1, 0.03, 0.034]], 2.2),
    ]),
    limb(shoulder(-1), elbow, [[0.3, 0.05, 0.052], [0.45, 0.06, 0.064], [0.68, 0.056, 0.058], [0.85, 0.042, 0.044]]),
    limb(shoulder(1), elbowL, [[0.3, 0.05, 0.052], [0.45, 0.06, 0.064], [0.68, 0.056, 0.058], [0.87, 0.042, 0.044]]),
    limb(elbowL, wristL, [[0.12, 0.042, 0.046], [0.32, 0.056, 0.06], [0.65, 0.046, 0.05], [0.92, 0.034, 0.036]]),
    shell([[0.468, 0.07, 0.07], [0.49, 0.136, 0.108], [0.525, 0.166, 0.116], [0.552, 0.146, 0.104], [0.566, 0.11, 0.08]], 3),
    shell([[0.598, 0.12, 0.084], [0.625, 0.158, 0.106], [0.69, 0.202, 0.128, 0.004], [0.76, 0.236, 0.134, 0.004], [0.806, 0.214, 0.116], [0.832, 0.12, 0.08]], 3.2),
    shell([[0.868, 0.05, 0.058, 0.012], [0.88, 0.078, 0.092, 0.008], [0.912, 0.1, 0.118, 0.002], [0.948, 0.1, 0.118, -0.002], [0.982, 0.078, 0.092, -0.006], [1, 0.03, 0.036, -0.008]], 2.5),
    /* The back of the left hand. */
    limb([0.204, 0.476, 0.036], [0.207, 0.42, 0.045], [[0, 0.026, 0.03], [0.25, 0.026, 0.044], [0.8, 0.024, 0.048], [1, 0.016, 0.036]], 3),
  ]);
  add("black", [
    ...both((s) => [ball(hip(s), 0.045), drum(knee(s), 0.032, 0.03), drum(ankle(s), 0.02, 0.022), ball(shoulder(s), 0.036)]),
    /* The waist and the neck are bellows. */
    shell([[0.55, 0.1, 0.074], [0.562, 0.108, 0.08], [0.57, 0.096, 0.07], [0.578, 0.108, 0.08], [0.586, 0.096, 0.07], [0.594, 0.108, 0.08], [0.608, 0.1, 0.074]]),
    shell([[0.82, 0.058, 0.056], [0.836, 0.05, 0.05], [0.844, 0.056, 0.056], [0.852, 0.048, 0.048], [0.86, 0.056, 0.056], [0.88, 0.046, 0.05]], 2),
    drum(elbow, 0.027, 0.03),
    drum(elbowL, 0.025, 0.026),
    limb(shoulder(-1), elbow, [[0.1, 0.036, 0.036], [0.95, 0.034, 0.034]], 2),
    limb(shoulder(1), elbowL, [[0.1, 0.036, 0.036], [0.95, 0.034, 0.034]], 2),
    limb(wristL, [0.204, 0.468, 0.036], [[0, 0.026, 0.026], [1, 0.024, 0.026]], 2),
    /* Four fingers and a thumb, a little bent. */
    ...[-1.5, -0.5, 0.5, 1.5].flatMap((k, i) => {
      const long = [0.94, 1.06, 1, 0.84][i];
      const [a, b, c]: Spot[] = [[0.207, 0.424, 0.045 - k * 0.0115], [0.203, 0.424 - 0.034 * long, 0.049 - k * 0.0115], [0.193, 0.424 - 0.062 * long, 0.05 - k * 0.0115]];
      return [limb(a, b, [[0, 0.01, 0.01], [1, 0.0095, 0.0095]], 2), limb(b, c, [[0, 0.0095, 0.0095], [0.8, 0.008, 0.008], [1, 0.003, 0.003]], 2), ball(b, 0.0056)];
    }),
    limb([0.2, 0.462, 0.058], [0.192, 0.43, 0.08], [[0, 0.013, 0.013], [0.85, 0.01, 0.01], [1, 0.003, 0.003]], 2),
  ]);
  /* A dark visor, and a panel in the chest. */
  add("gloss", [
    shell([[0.884, 0.05, 0.05, 0.036], [0.898, 0.078, 0.076, 0.026], [0.924, 0.088, 0.09, 0.0185], [0.95, 0.086, 0.09, 0.0155], [0.97, 0.056, 0.06, 0.02]], 3),
    shell([[0.7, 0.07, 0.03, 0.057], [0.712, 0.1, 0.05, 0.0465], [0.76, 0.124, 0.05, 0.0485], [0.782, 0.118, 0.05, 0.0435], [0.792, 0.08, 0.03, 0.046]], 5),
  ]);
  const eye = (x: number) => plain(new SphereGeometry(1, 24, 16)).scale(0.0075, 0.0125, 0.004).rotateY(x * 7).translate(x, 0.932, 0.0605);
  add("ledwhite", [eye(-0.02), eye(0.02)]);
  add("ledblue", [plain(new TorusGeometry(0.017, 0.0022, 12, 48)).translate(0, 0.752, 0.0735), ...both((s) => [ring([s * 0.0515, 0.925, 0], 0.0155, 0.0022), ring([knee(s)[0] + s * 0.03, knee(s)[1], knee(s)[2]], 0.017, 0.0016)])]);
  add("darkmetal", [...both((s) => [drum([s * 0.05, 0.925, 0], 0.017, 0.003), drum([knee(s)[0] + s * 0.03, knee(s)[1], knee(s)[2]], 0.02, 0.002)]), drum([elbow[0] - 0.03, elbow[1], elbow[2]], 0.019, 0.002)]);
  return group;
}
