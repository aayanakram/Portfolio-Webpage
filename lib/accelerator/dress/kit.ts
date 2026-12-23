import {
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  type Curve,
  DoubleSide,
  FrontSide,
  Group,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  InstancedMesh,
  LineSegments,
  type Material,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  PlaneGeometry,
  Quaternion,
  RingGeometry,
  ShaderMaterial,
  SRGBColorSpace,
  TubeGeometry,
  Vector3,
  Vector4,
  type ColorRepresentation,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { ObjectModel, Part } from "../model.ts";
import type { Tone } from "../tone.ts";

export type Point = [number, number, number];

/*
 * Things drawn with an object that are not among its exported parts, in the
 * model's millimetres. They fade in once the object is solid, and out as it
 * comes apart.
 */
export class Extras {
  readonly group = new Group();
  /* How visible the extras are now, 0 to 1. Lights that are set on every frame multiply by it. */
  shown = 0;
  private readonly paints = new Map<string, MeshPhysicalMaterial>();
  private readonly lights: Material[] = [];
  private readonly solids: Material[] = [];
  private readonly shaders: ShaderMaterial[] = [];

  private readonly tone: Tone;

  constructor(model: ObjectModel) {
    this.tone = model.tone;
    model.inner.add(this.group);
    model.owned.push({ dispose: () => this.dispose() });
  }

  /* Light that shows through solid parts is seen against the object, not against the ground, so it keeps its colour. */
  private ink(color: ColorRepresentation, through: boolean) {
    return through ? new Color(color) : this.tone.ink(color);
  }

  curve(points: Point[]) {
    return new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, "centripetal");
  }

  /* Many round wires of one colour, drawn together. `steps` and `sides` say how finely. */
  bundle(wires: Point[][], width: number, color: ColorRepresentation, steps: number, sides: number) {
    const tubes = wires.map((points) => new TubeGeometry(this.curve(points), steps, width / 2, sides));
    this.group.add(new Mesh(mergeGeometries(tubes), this.paint(color)));
    for (const tube of tubes) tube.dispose();
  }

  paint(color: ColorRepresentation, roughness = 0.5) {
    const key = `${new Color(color).getHexString()} ${roughness}`;
    let material = this.paints.get(key);
    if (!material) this.paints.set(key, (material = new MeshPhysicalMaterial({ color, roughness, transparent: true })));
    return material;
  }

  /* Light, drawn as the mode needs it. Each call makes its own, so it can change alone. `through` shows it through solid parts, and `flat` is for shapes seen from both sides. */
  glow(color: ColorRepresentation, { through = false, flat = false } = {}) {
    const material = new MeshBasicMaterial({
      color: this.ink(color, through),
      transparent: true,
      depthWrite: false,
      depthTest: !through,
      blending: this.tone.blending,
      side: flat ? DoubleSide : FrontSide,
      toneMapped: false,
      fog: false,
    });
    this.lights.push(material);
    return material;
  }

  /* A line of light along a curve. */
  trail(curve: Curve<Vector3>, width: number, material: Material, steps = 64) {
    const mesh = new Mesh(new TubeGeometry(curve, steps, width / 2, 6), material);
    this.group.add(mesh);
    return mesh;
  }

  /* A flat ring of light about its own z axis. */
  ring(inner: number, outer: number, color: ColorRepresentation, through = false) {
    const material = this.glow(color, { through, flat: true });
    const mesh = new Mesh(new RingGeometry(inner, outer, 72), material);
    this.group.add(mesh);
    return { mesh, material };
  }

  /* Bright beads that can each be moved and resized. `through` shows them through solid parts. */
  beads(count: number, color: ColorRepresentation, through = false) {
    const material = new MeshBasicMaterial({ color: this.ink(color, through), transparent: true, depthTest: !through, toneMapped: false, fog: false });
    this.solids.push(material);
    const mesh = new InstancedMesh(new IcosahedronGeometry(1, 2), material, count);
    mesh.frustumCulled = false;
    const matrix = new Matrix4();
    const turn = new Quaternion();
    const size = new Vector3();
    const set = (i: number, at: Vector3, radius: number) => {
      mesh.setMatrixAt(i, matrix.compose(at, turn, size.setScalar(Math.max(1e-4, radius))));
      mesh.instanceMatrix.needsUpdate = true;
    };
    const hidden = new Vector3();
    for (let i = 0; i < count; i++) set(i, hidden, 0);
    this.group.add(mesh);
    return set;
  }

  /* Soft puffs that always face the camera. Each can be moved, resized and faded on its own. */
  puffs(count: number, color: ColorRepresentation) {
    const geometry = new InstancedBufferGeometry();
    const quad = new PlaneGeometry(2, 2);
    geometry.setAttribute("position", quad.attributes.position);
    geometry.setIndex(quad.index);
    const places = new InstancedBufferAttribute(new Float32Array(count * 4), 4);
    const looks = new InstancedBufferAttribute(new Float32Array(count * 2), 2);
    geometry.setAttribute("aPlace", places);
    geometry.setAttribute("aLook", looks);
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uColor: { value: new Color(color) }, uShown: { value: 0 } },
      vertexShader: `attribute vec4 aPlace; attribute vec2 aLook; varying vec2 vAt; varying vec2 vLook;
        void main() { vAt = position.xy; vLook = aLook;
          vec4 middle = modelViewMatrix * vec4(aPlace.xyz, 1.0);
          middle.xy += position.xy * aPlace.w * length(modelViewMatrix[0].xyz);
          gl_Position = projectionMatrix * middle; }`,
      fragmentShader: `uniform vec3 uColor; uniform float uShown; varying vec2 vAt; varying vec2 vLook;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
        void main() { vec2 p = vAt * 1.6 + vLook.y * 19.0;
          float cloud = noise(p) * 0.7 + noise(p * 2.3) * 0.3;
          float a = smoothstep(1.0, 0.0, length(vAt) + (cloud - 0.5) * 0.45);
          gl_FragColor = vec4(uColor, a * vLook.x * uShown);
          #include <colorspace_fragment>
        }`,
    });
    this.shaders.push(material);
    quad.dispose();
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    this.group.add(mesh);
    return (i: number, at: Vector3, radius: number, strength: number, seed: number) => {
      places.setXYZW(i, at.x, at.y, at.z, radius);
      looks.setXY(i, strength, seed);
      places.needsUpdate = looks.needsUpdate = true;
    };
  }

  /* Call first on every frame. */
  fade(reveal: number, explode: number) {
    this.shown = Math.max(0, reveal * 5 - 4) * Math.max(0, 1 - explode * 6);
    this.group.visible = this.shown > 0.01;
    for (const material of [...this.paints.values(), ...this.solids]) material.opacity = this.shown;
    for (const material of this.shaders) material.uniforms.uShown.value = this.shown;
    return this.shown;
  }

  private dispose() {
    this.group.traverse((node) => {
      if (node instanceof Mesh || node instanceof LineSegments) node.geometry.dispose();
      if (node instanceof InstancedMesh) node.dispose();
    });
    for (const item of [...this.paints.values(), ...this.lights, ...this.solids, ...this.shaders]) item.dispose();
  }
}

/* Gives a piece its own copy of its material, so that one light can blink on its own. */
export function lamp(model: ObjectModel, piece: string) {
  return (model.pieces.get(piece) ?? []).map((mesh) => {
    const material = model.materials.own(mesh.userData.material);
    mesh.userData.material = material.name;
    mesh.material = material;
    const full = material.emissiveIntensity;
    return (level: number) => {
      material.emissiveIntensity = full * level;
    };
  });
}

type Paint = (context: CanvasRenderingContext2D, width: number, height: number, time: number) => void;

/* A moving picture gets this many dots for each pixel that it covers on the screen, and new ones when it has fewer than the first or more than the last. */
const FINE = { least: 1.25, best: 1.5, most: 2.2 };

/* A picture drawn by code on the face of a part, such as the phone's display. It stays with the part as the object comes apart. */
export class Screen {
  private readonly context: CanvasRenderingContext2D;
  private readonly texture: CanvasTexture;
  private readonly material: MeshBasicMaterial;
  /* How large it is now seen, in pixels per millimetre. */
  private seen = Infinity;
  private drawn = "";

  /* `size` in millimetres, `most` dots per millimetre. `place` puts the plane, drawn facing +z, where it belongs on the part. */
  constructor(model: ObjectModel, part: Part, private readonly size: [number, number], private readonly most: number, place: (mesh: Mesh) => void) {
    const canvas = document.createElement("canvas");
    this.context = canvas.getContext("2d")!;
    this.texture = new CanvasTexture(canvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.anisotropy = 16;
    this.resize(most);
    this.material = new MeshBasicMaterial({ map: this.texture, transparent: true, toneMapped: false, fog: false });
    /* Seen from afar a picture is taken from smaller copies of itself. This picks a finer one than usual, so that lines stay sharp. */
    this.material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", "diffuseColor *= texture2D(map, vMapUv, -0.8);");
    };
    this.material.customProgramCacheKey = () => "screen";
    const mesh = new Mesh(new PlaneGeometry(...size), this.material);
    place(mesh);
    const [middle, view] = [new Vector3(), new Vector4()];
    mesh.onBeforeRender = (renderer, _scene, camera) => {
      const away = middle.setFromMatrixPosition(mesh.modelViewMatrix).length();
      this.seen = (renderer.getCurrentViewport(view).w / 2) * camera.projectionMatrix.elements[5] * (mesh.matrixWorld.getMaxScaleOnAxis() / away);
    };
    part.node.add(mesh);
    model.owned.push({
      dispose: () => {
        mesh.geometry.dispose();
        this.material.dispose();
        this.texture.dispose();
      },
    });
  }

  private resize(dots: number) {
    const { canvas } = this.context;
    [canvas.width, canvas.height] = this.size.map((side) => Math.round(side * dots));
    /* The graphics card keeps a place of a fixed size for it. */
    this.texture.dispose();
  }

  /* `paint` works in millimetres from the top left corner. */
  draw(paint: Paint, time = 0) {
    const { context, size } = this;
    const { width, height } = context.canvas;
    context.setTransform(width / size[0], 0, 0, height / size[1], 0, 0);
    context.clearRect(0, 0, ...size);
    paint(context, ...size, time);
    this.texture.needsUpdate = true;
  }

  /* For a picture that moves: draws it 30 times a second, and only as finely as it can be seen. */
  play(time: number, paint: Paint) {
    const dots = this.context.canvas.width / this.size[0];
    const { least, best, most } = FINE;
    const wanted = Math.min(this.most, this.seen * best);
    if (dots > this.seen * most || (dots < this.seen * least && dots < wanted * 0.99)) this.resize(wanted);
    const drawn = `${Math.floor(time * 30)} ${this.context.canvas.width}`;
    if (drawn === this.drawn) return;
    this.drawn = drawn;
    this.draw(paint, time);
  }

  fade(reveal: number) {
    this.material.opacity = Math.max(0, reveal * 5 - 4);
  }
}

/* A turn about an axis that passes through `pivot`, for `ObjectModel.pose`. */
export function turnAbout(pivot: Point, axis: Vector3, angle: number, out = new Matrix4()) {
  const [x, y, z] = pivot;
  return out.makeRotationAxis(axis, angle).setPosition(new Vector3(x, y, z).sub(new Vector3(x, y, z).applyAxisAngle(axis, angle)));
}

/* A steady 0 to 1 number for each whole number, for flicker that looks random but always repeats. */
export function chance(n: number) {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return s - Math.floor(s);
}

/* 0 below `from`, 1 above `to`, and smooth between. */
export const smooth = (from: number, to: number, value: number) => MathUtils.smoothstep(value, from, to);

export const X = new Vector3(1, 0, 0);
export const Y = new Vector3(0, 1, 0);
export const Z = new Vector3(0, 0, 1);
