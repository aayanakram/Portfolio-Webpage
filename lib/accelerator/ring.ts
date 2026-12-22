import {
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Path,
  Shape,
  Vector3,
  type BufferGeometry,
  type Material,
} from "three";
import { BEAM } from "./materials.ts";
import type { Tone } from "./tone.ts";
import type { Spot, Track } from "./track.ts";

/*
 * The accelerator, seen from straight above: long bending magnets and short
 * focusing ones along a beam pipe, with a detector at each station. It is built
 * from pieces laid along a track, so the same machine can be a circle, an
 * ellipse or an oval. The view's units are pixels.
 */

/* Units from one pair of magnets to the next, and the length of beam that a detector takes up to either side. */
export const PITCH = 6;
const CLEAR = 4.9;
/* Pieces of pipe for each pair of magnets, enough to look round. */
const FINE = 5;

const across = new Vector3();
const above = new Vector3(0, 0, 1);
const ahead = new Vector3();
const size = new Vector3();
/* Lays something drawn with the beam along Z and the machine's top on +Y flat on the page. Page y runs down, the scene's up. */
function place({ x, y, hx, hy }: Spot, scale: number, out: Matrix4) {
  ahead.set(hx, -hy, 0);
  across.crossVectors(above, ahead);
  return out.makeBasis(across, above, ahead).scale(size.setScalar(scale)).setPosition(x, -y, 0);
}

function rounded<T extends Shape | Path>(shape: T, x: number, y: number, r: number): T {
  shape.moveTo(-x + r, -y);
  shape.lineTo(x - r, -y).absarc(x - r, -y + r, r, -Math.PI / 2, 0, false);
  shape.lineTo(x, y - r).absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  shape.lineTo(-x + r, y).absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false);
  shape.lineTo(-x, -y + r).absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  return shape;
}

/* A block with rounded corners as seen from above and a bevelled top, which catches the light. */
function block(wide: number, tall: number, long: number, corner: number, bevel: number) {
  const shape = rounded(new Shape(), wide / 2 - bevel, long / 2 - bevel, Math.max(0.01, corner - bevel));
  return new ExtrudeGeometry(shape, { depth: tall - bevel * 2, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 4 })
    .translate(0, 0, -(tall - bevel * 2) / 2)
    .rotateX(-Math.PI / 2);
}

/* A flat loop of cable, standing on its edge along the beam. */
function loop(long: number, tall: number, thick: number, width: number) {
  const shape = rounded(new Shape(), long / 2, tall / 2, tall / 2 - 0.01);
  shape.holes.push(rounded(new Path(), long / 2 - width, tall / 2 - width, tall / 2 - width - 0.01));
  return new ExtrudeGeometry(shape, { depth: thick, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1, curveSegments: 6 }).translate(0, 0, -thick / 2).rotateY(Math.PI / 2);
}

type Row = { mesh: InstancedMesh; local: Matrix4[] };

/* Puts a copy of every piece at each place. */
function spread(rows: Row[], places: Matrix4[], stretch?: Matrix4) {
  const whole = new Matrix4();
  for (const { mesh, local } of rows) {
    let n = 0;
    for (const base of places) {
      for (const offset of local) {
        whole.multiplyMatrices(base, offset);
        if (stretch) whole.multiply(stretch);
        mesh.setMatrixAt(n++, whole);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
}

export class Ring {
  readonly group = new Group();
  /* Strength of the machine, which fades towards the ground once the entries are on show. */
  readonly level = { value: 1 };
  private readonly cells: Row[] = [];
  private readonly pipes: Row[] = [];
  private readonly stations: Row[] = [];
  private readonly owned: (BufferGeometry | Material)[] = [];
  private readonly tone: Tone;
  private readonly count: number;

  /* `count` pairs of magnets, which also sets how thick the machine is for its length. */
  constructor(tone: Tone, count: number, stations: number) {
    this.tone = tone;
    this.count = count;
    const { ring } = tone;
    const bending = this.metal(ring.bending, 0.42, 0.25);
    const focusing = this.metal(ring.focusing, 0.42, 0.25);
    const coil = this.metal(ring.coil, 0.36, 0.7);
    const steel = this.metal(ring.steel, 0.3, 0.85);
    const girder = this.metal(ring.girder, 0.55, 0.4);
    const barrel = this.metal(ring.barrel, 0.45, 0.45);
    const lamp = this.light(BEAM, 1.6);
    const shift = (x: number, y: number, z = 0) => new Matrix4().makeTranslation(x, y, z);

    const cell = (geometry: BufferGeometry, material: Material, local: Matrix4[]) => this.row(this.cells, count, geometry, material, local);
    const pipe = (geometry: BufferGeometry, material: Material, local: Matrix4[]) => this.row(this.pipes, count * FINE, geometry, material, local);
    /* The support, the bending magnet with its coil showing at both ends, and the focusing magnet. */
    cell(block(3.5, 0.5, 5.5, 0.3, 0.1), girder, [shift(0, -1.6)]);
    cell(block(1.9, 1.1, 4.25, 0.7, 0.25), coil, [shift(0, 0, -0.75)]);
    cell(block(2.7, 2.1, 3.2, 0.24, 0.16), bending, [shift(0, 0.2, -0.75)]);
    cell(block(1.1, 0.12, 2.3, 0.2, 0.05), girder, [shift(0, 1.27, -0.75)]);
    cell(block(0.5, 0.1, 0.16, 0.05, 0.02), lamp, [shift(0, 1.36, 0.1), shift(0, 1.36, -1.6)]);
    cell(block(2.1, 1.3, 1.45, 0.5, 0.25), coil, [shift(0, 0, 2.15)]);
    cell(block(3.2, 2.3, 0.85, 0.2, 0.14), focusing, [shift(0, 0.2, 2.15)]);
    /* The beam pipe, a cable tray outside and cooling pipes inside. Each piece reaches the next. */
    const tube = (width: number) => new CylinderGeometry(width / 2, width / 2, 1, 10).rotateX(Math.PI / 2);
    pipe(tube(0.62), steel, [shift(0, 0.3)]);
    pipe(block(0.62, 0.2, 1, 0.02, 0.01), girder, [shift(-2.75, -0.6)]);
    pipe(tube(0.16), steel, [shift(-2.45, -0.4), shift(-3.05, -0.4)]);
    pipe(tube(0.2), bending, [shift(2.35, -0.6)]);
    pipe(tube(0.2), coil, [shift(2.75, -0.6)]);

    /* Detectors: a barrel with eight long magnet loops round it and a wheel at each end. */
    const around = (n: number, radius: number, lean = 0) => Array.from({ length: n }, (_, k) => new Matrix4().makeRotationZ((k / n) * Math.PI * 2 + lean).multiply(shift(0, radius)));
    const drum = (radius: number, long: number, sides = 24) => new CylinderGeometry(radius, radius, long, sides).rotateX(Math.PI / 2);
    const station = (geometry: BufferGeometry, material: Material, local: Matrix4[] = [new Matrix4()]) => this.row(this.stations, stations, geometry, material, local);
    station(drum(2.35, 5.2), barrel);
    station(drum(2.5, 0.34), steel, [-1.7, -0.6, 0.6, 1.7].map((z) => shift(0, 0, z)));
    station(loop(6.6, 1.9, 0.42, 0.46), coil, around(8, 3.25, Math.PI / 8));
    station(drum(3.5, 0.5), focusing, [shift(0, 0, -3.95), shift(0, 0, 3.95)]);
    station(drum(2.6, 0.7), steel, [shift(0, 0, -4.1), shift(0, 0, 4.1)]);
    station(drum(1.2, 1.2), barrel, [shift(0, 0, -4.4), shift(0, 0, 4.4)]);
  }

  private row(into: Row[], count: number, geometry: BufferGeometry, material: Material, local: Matrix4[]) {
    const mesh = new InstancedMesh(this.keep(geometry), material, count * local.length);
    mesh.frustumCulled = false;
    this.group.add(mesh);
    into.push({ mesh, local });
  }

  /* Pixels to one unit of the machine on a track of this length. */
  scaleOn(track: Track) {
    return track.length / (this.count * PITCH);
  }

  /* Lays the machine along a track, with its detectors at these shares of the track's length. */
  lay(track: Track, stations: number[]) {
    const { count } = this;
    const scale = this.scaleOn(track);
    const none = new Matrix4().makeScale(0, 0, 0);
    const spot: Spot = { x: 0, y: 0, hx: 0, hy: 0 };
    const at = (share: number) => place(track.at(share, spot), scale, new Matrix4());
    /* The magnets make room for the detectors. The pipes go on through them. */
    const taken = (share: number) => stations.some((station) => Math.abs(((share - station + 1.5) % 1) - 0.5) * track.length < (CLEAR + PITCH / 2) * scale);
    const shares = (many: number) => Array.from({ length: many }, (_, i) => (i + 0.5) / many);

    spread(this.cells, shares(count).map((share) => (taken(share) ? none : at(share))));
    const reach = new Matrix4().makeScale(1, 1, (PITCH / FINE) * 1.08);
    spread(this.pipes, shares(count * FINE).map(at), reach);
    spread(this.stations, stations.map(at));
  }

  private keep<T extends BufferGeometry | Material>(item: T) {
    this.owned.push(item);
    return item;
  }

  private metal(color: string, roughness: number, metalness: number) {
    return this.finished(new MeshStandardMaterial({ color, roughness, metalness: metalness * this.tone.ring.metalness, envMapIntensity: this.tone.reflection.ring }));
  }

  private light(color: string, strength: number) {
    return this.finished(new MeshStandardMaterial({ color: this.tone.ink(color), emissive: this.tone.ink(color), emissiveIntensity: strength * this.tone.ring.glow }));
  }

  private finished(material: MeshStandardMaterial) {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uLevel = this.level;
      shader.uniforms.uGround = { value: new Color(this.tone.ground) };
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform float uLevel; uniform vec3 uGround;")
        .replace("#include <opaque_fragment>", "outgoingLight = mix(uGround, outgoingLight, uLevel);\n#include <opaque_fragment>");
    };
    material.customProgramCacheKey = () => "accelerator-ring";
    return this.keep(material);
  }

  dispose() {
    for (const item of this.owned) item.dispose();
    for (const { mesh } of [...this.cells, ...this.pipes, ...this.stations]) mesh.dispose();
  }
}
