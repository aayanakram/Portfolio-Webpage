import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Path,
  Shape,
  TorusGeometry,
  Vector3,
  type BufferGeometry,
  type Material,
} from "three";
import { AMBER, BEAM, VIOLET } from "./materials.ts";
import type { Tone } from "./tone.ts";

/*
 * The accelerator: a ring of magnets around a beam pipe, with a detector at
 * each of the stations. Distances are in scene units, where an object at a
 * station is about 1.2 units in radius.
 */
export const RING = 60;
export const STATIONS = 15;
const STEP = (Math.PI * 2) / (STATIONS + 1);
const START = Math.PI * 0.94;
const CELLS_PER_STEP = 10;

/* Keeps the steel yokes from taking on the colour of the amber light, which made them look like wood. */
const COOL = "outgoingLight = mix(outgoingLight, dot(outgoingLight, vec3(0.3, 0.6, 0.1)) * uTint, 0.94);";

/* Surface detail drawn in the shader. Each one fades out before its lines get too fine for the screen. */
type Finish = "plain" | "laminated" | "wound" | "panel";
const FINISHES: Record<Finish, string> = {
  plain: "",
  /* Magnet yokes are stacks of thin steel sheets. */
  laminated: `{ float p = vSpot.z * 34.0; float fine = 1.0 - smoothstep(0.3, 0.9, fwidth(p)); float f = abs(fract(p) - 0.5);
    float side = 1.0 - smoothstep(0.6, 0.9, vFace.z);
    diffuseColor.rgb *= mix(1.0, 0.82 + 0.26 * smoothstep(0.02, 0.2, f), fine * side);
    roughnessFactor += (fract(sin(floor(p) * 91.7) * 437.5) - 0.5) * 0.22 * fine * side; }`,
  /* Coils: turns of round copper wire. ROUND bends the light around each turn. */
  wound: `float turnAt = (vFace.x > 0.6 ? vSpot.y : vSpot.x) * 9.0; float turnFine = 1.0 - smoothstep(0.3, 0.8, fwidth(turnAt)); float turnOff = (fract(turnAt) - 0.5) * 2.0;
    diffuseColor.rgb *= mix(0.7, 1.0 - 0.9 * pow(abs(turnOff), 6.0), turnFine);`,
  /* Detector chambers: bolted covers in rows. */
  panel: `{ vec2 p = (vFace.y > 0.6 ? vSpot.xz : vFace.x > 0.6 ? vSpot.yz : vSpot.xy) * vec2(1.6, 1.15); vec2 w = fwidth(p); float fine = 1.0 - smoothstep(0.1, 0.35, max(w.x, w.y));
    vec2 f = abs(fract(p) - 0.5); float seam = smoothstep(0.465, 0.485, max(f.x, f.y)); float bolt = 1.0 - smoothstep(0.03, 0.045, length(f - 0.4));
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * (1.0 - seam * 0.8), vec3(0.55, 0.58, 0.66), bolt), fine);
    roughnessFactor = mix(roughnessFactor, 0.28, bolt * fine); }`,
};

const ROUND = `normal = normalize(mix(normal, normal * sqrt(1.0 - 0.92 * turnOff * turnOff) + normalize(vFace.x > 0.6 ? vUpward : vAcross) * turnOff * 0.95, turnFine));`;

/* Angle around the ring of a station, or of any place between two of them. */
export const angleAt = (position: number) => START + position * STEP;

export function pointAt(angle: number, out = new Vector3()) {
  return out.set(Math.cos(angle) * RING, 0, Math.sin(angle) * RING);
}

/* Direction of travel along the beam. */
export function headingAt(angle: number, out = new Vector3()) {
  return out.set(-Math.sin(angle), 0, Math.cos(angle));
}

const basis = { x: new Vector3(), y: new Vector3(0, 1, 0), z: new Vector3(), p: new Vector3() };
/* Places something drawn with the beam along Z and the ring's outside on +X. */
function place(angle: number, out = new Matrix4()) {
  basis.x.set(Math.cos(angle), 0, Math.sin(angle));
  headingAt(angle, basis.z);
  return out.makeBasis(basis.x, basis.y, basis.z).setPosition(pointAt(angle, basis.p));
}

function polygon(sides: number, apothem: number, shape: Shape | Path) {
  const radius = apothem / Math.cos(Math.PI / sides);
  for (let i = 0; i <= sides; i++) {
    const a = ((i + 0.5) / sides) * Math.PI * 2;
    shape[i ? "lineTo" : "moveTo"](Math.cos(a) * radius, Math.sin(a) * radius);
  }
  return shape;
}

function frame(sides: number, inner: number, outer: number, depth: number, bevel: number) {
  const shape = polygon(sides, outer, new Shape()) as Shape;
  shape.holes.push(polygon(sides, inner, new Path()) as Path);
  return new ExtrudeGeometry(shape, { depth, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1 }).translate(0, 0, -depth / 2);
}

export class Ring {
  readonly group = new Group();
  /* Closer to the camera than this, the structure dissolves instead of clipping through the view. */
  readonly near = { value: 1.4 };
  /* Strength of the structure, which fades towards the ground while an object is on show. */
  readonly level = { value: 1 };
  private readonly owned: (BufferGeometry | Material)[] = [];

  constructor(private readonly tone: Tone) {
    const cells: number[] = [];
    const total = (STATIONS + 1) * CELLS_PER_STEP;
    for (let i = 0; i < total; i++) {
      const fromStation = i % CELLS_PER_STEP;
      const station = Math.floor(i / CELLS_PER_STEP);
      const open = station < STATIONS && fromStation === 0;
      if (!open) cells.push(START + (i / total) * Math.PI * 2);
    }
    const stations = Array.from({ length: STATIONS }, (_, i) => angleAt(i));

    const iron = this.metal(tone.ring.yoke, 0.44, 0.95, "laminated");
    const winding = this.metal(tone.ring.coil, 0.3, 1, "wound");
    const copper = this.metal(tone.ring.copper, 0.26, 1);
    const steel = this.metal(tone.ring.steel, 0.3, 1);
    const paint = this.metal(tone.ring.cover, 0.42, 0.55, "panel");
    const cold = this.light(BEAM, 1.7);
    const warm = this.light(AMBER, 1.1);
    const hot = this.light(VIOLET, 1);

    /* Magnets: an iron yoke, four copper coils on its inside, and a status light on each corner. */
    this.repeat(frame(8, 3.15, 3.95, 0.95, 0.1), iron, cells);
    const coil = new BoxGeometry(1.5, 0.26, 1.28);
    const quarter = (radius: number, lean = 0) =>
      [0, 1, 2, 3].map((k) => new Matrix4().makeRotationZ((k * Math.PI) / 2 + lean).multiply(new Matrix4().makeTranslation(0, radius, 0)));
    this.repeat(coil, winding, cells, quarter(3.06, Math.PI / 4));
    this.repeat(new BoxGeometry(0.05, 0.05, 1.3), cold, cells, quarter(3.12));

    /* Service pipes that follow the whole ring outside the magnets. */
    for (const [x, y, size, material] of [
      [4.35, 1.1, 0.16, steel],
      [4.35, 0.6, 0.1, copper],
      [4.3, -1.2, 0.22, paint],
      [-4.35, 0.9, 0.16, steel],
      [-4.3, -1, 0.12, copper],
      [0, 4.25, 0.14, paint],
    ] as const) {
      const pipe = new Mesh(this.keep(new TorusGeometry(RING + x, size, 7, 360)), material);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.y = y;
      this.group.add(pipe);
    }

    /* Detectors: twelve chambers in a wheel, a gold tracker inside, and lit end rings. */
    const spokes = (count: number, radius: number, z: number) =>
      Array.from({ length: count }, (_, k) => new Matrix4().makeRotationZ((k / count) * Math.PI * 2).multiply(new Matrix4().makeTranslation(0, radius, z)));
    this.repeat(new BoxGeometry(2.5, 0.85, 3.5), paint, stations, spokes(12, 5.75, 0));
    this.repeat(new BoxGeometry(2.15, 0.12, 3.7), iron, stations, spokes(12, 5.24, 0));
    this.repeat(new BoxGeometry(0.16, 0.4, 3.4), copper, stations, spokes(24, 4.75, 0));
    this.repeat(frame(12, 4.35, 6.4, 0.24, 0.05), iron, stations, [-1, 1].map((side) => new Matrix4().makeTranslation(0, 0, side * 2.05)));
    this.repeat(frame(12, 4.28, 4.36, 0.1, 0.01), hot, stations, [-1, 1].map((side) => new Matrix4().makeTranslation(0, 0, side * 2.22)));
    this.repeat(new CylinderGeometry(0.05, 0.05, 0.6, 6), warm, stations, spokes(12, 6.25, 0));
  }

  private keep<T extends BufferGeometry | Material>(item: T) {
    this.owned.push(item);
    return item;
  }

  private metal(color: string, roughness: number, metalness: number, finish: Finish = "plain") {
    return this.dissolving(new MeshStandardMaterial({ color, roughness, metalness: metalness * this.tone.ring.metalness, envMapIntensity: this.tone.reflection.ring }), finish);
  }

  private light(color: string, strength: number) {
    return this.dissolving(new MeshStandardMaterial({ color: this.tone.ink(color), emissive: this.tone.ink(color), emissiveIntensity: strength * this.tone.ring.glow }), "plain");
  }

  private dissolving(material: MeshStandardMaterial, finish: Finish) {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uNear = this.near;
      shader.uniforms.uLevel = this.level;
      shader.uniforms.uGround = { value: new Color(this.tone.ground) };
      shader.uniforms.uTint = { value: new Vector3(...this.tone.ring.tint) };
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vSpot; varying vec3 vFace; varying vec3 vAcross; varying vec3 vUpward;")
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          vSpot = position; vFace = abs(normal);
          #ifdef USE_INSTANCING
            vAcross = (modelViewMatrix * instanceMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz;
            vUpward = (modelViewMatrix * instanceMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
          #endif`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform float uNear; uniform float uLevel; uniform vec3 uGround; uniform vec3 uTint; varying vec3 vSpot; varying vec3 vFace; varying vec3 vAcross; varying vec3 vUpward;")
        .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\n${FINISHES[finish]}`)
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n${finish === "wound" ? ROUND : ""}`)
        .replace("#include <opaque_fragment>", `${finish === "laminated" ? COOL : ""} outgoingLight = mix(uGround, outgoingLight, uLevel);\n#include <opaque_fragment>`)
        .replace(
          "#include <clipping_planes_fragment>",
          `#include <clipping_planes_fragment>
          float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          if (length(vViewPosition) < uNear * (1.0 + grain)) discard;`
        );
    };
    material.customProgramCacheKey = () => `accelerator-ring-${finish}`;
    return this.keep(material);
  }

  private repeat(geometry: BufferGeometry, material: Material, angles: number[], local = [new Matrix4()]) {
    const mesh = new InstancedMesh(this.keep(geometry), material, angles.length * local.length);
    const at = new Matrix4();
    const whole = new Matrix4();
    let i = 0;
    for (const angle of angles) {
      place(angle, at);
      for (const offset of local) mesh.setMatrixAt(i++, whole.multiplyMatrices(at, offset));
    }
    mesh.computeBoundingSphere();
    this.group.add(mesh);
  }

  dispose() {
    for (const item of this.owned) item.dispose();
    this.group.traverse((node) => {
      if (node instanceof InstancedMesh) node.dispose();
    });
  }
}
