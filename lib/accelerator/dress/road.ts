import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Vector3,
  Vector4,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { loadModel, type ObjectModel } from "../model.ts";
import { AMBER, SPARK } from "../materials.ts";
import { smooth } from "./kit.ts";
import { type Agent, agents, CROSSING, drive, LANE, type Moment, STOP, walker } from "./drive.ts";

/* How far the surroundings reach, in millimetres: ahead of the car, behind it and to each side. */
const AHEAD = 2750;
const BEHIND = 1050;
const ASIDE = 1500;
const DASH = 360;
const PATH = 44;
const PATH_LONG = 1750;

/* Sizes of what is found, for the frame round it: width, length, height. */
const SIZES = { saloon: [196, 486, 152], van: [208, 540, 214], person: [64, 64, 184] } as const;

type Look = { color: string; opacity?: number; lit?: boolean };
type Shared = { uShown: { value: number }; uReach: { value: number }; uArea: { value: Vector4 }; uPort: { value: Vector3 }; uEdge: { value: Color } };

/*
 * What the car's cameras make of its surroundings, as on the display of a car
 * that drives itself: the road, those who use it with a frame round each one it
 * has found, and the way it means to take. The car itself stays in the middle,
 * and everything else moves past it. Sizes are in the car model's millimetres.
 */
export class Road {
  readonly group = new Group();
  private readonly shared: Shared;
  private readonly materials: Material[] = [];
  private readonly geometries: BufferGeometry[] = [];
  private readonly colors: { road: string; line: string; body: string; dark: string; found: string; path: string; warn: string };
  private readonly ground: Mesh;
  private readonly edges: Mesh[];
  private readonly dashes: InstancedMesh;
  private readonly stripes: InstancedMesh;
  private readonly stopLine: Mesh;
  private readonly path: { mesh: Mesh; at: BufferAttribute; material: MeshBasicMaterial };
  private readonly bar: Mesh;
  private readonly found: { agent: Agent; root: Group; frame: Mesh; paint: MeshBasicMaterial; limbs: { mesh: Mesh; way: number }[] }[] = [];
  private readonly signal = new Group();
  private readonly lights: { red: MeshBasicMaterial; green: MeshBasicMaterial };
  /* Under the car itself. */
  private readonly under: Mesh;
  private traffic: ObjectModel | null = null;
  readonly ready: Promise<void>;
  private gone = false;

  constructor(model: ObjectModel) {
    const dark = model.tone.ground === "#000000";
    this.colors = dark
      ? { road: "#141a2b", line: "#c7cfdf", body: "#b9c0d0", dark: "#1b2132", found: SPARK, path: "#6f8cdc", warn: AMBER }
      : { road: "#cfd5e0", line: "#ffffff", body: "#f1f3f7", dark: "#4a5470", found: "#34508f", path: "#3f62ac", warn: "#a9722c" };
    this.shared = {
      uShown: { value: 0 },
      uReach: { value: 0 },
      uArea: { value: new Vector4((AHEAD - BEHIND) / 2 / model.radius, ASIDE / model.radius, (AHEAD + BEHIND) / 2 / model.radius, 1 / model.radius) },
      uPort: { value: new Vector3() },
      uEdge: { value: new Color(dark ? "#8fa8ee" : "#34508f") },
    };
    model.inner.add(this.group);
    model.owned.push({ dispose: () => this.dispose() });

    const { road, line } = this.colors;
    const middle = -(AHEAD - BEHIND) / 2;
    this.ground = this.flat(new PlaneGeometry(LANE * 3 + 60, AHEAD + BEHIND), { color: road }, 0);
    this.ground.position.set(0, middle, 0.2);
    this.edges = [-1, 1].map((side) => {
      const edge = this.flat(new PlaneGeometry(9, AHEAD + BEHIND), { color: line, opacity: 0.9 }, 1);
      edge.position.set(side * LANE * 1.5, middle, 0.8);
      return edge;
    });
    this.dashes = this.many(new PlaneGeometry(8, 130), { color: line, opacity: 0.9 }, 2 * Math.ceil((AHEAD + BEHIND) / DASH));
    this.stripes = this.many(new PlaneGeometry(52, 190), { color: line, opacity: 0.85 }, 11);
    this.stopLine = this.flat(new PlaneGeometry(LANE * 3 - 30, 22), { color: line, opacity: 0.95 }, 1);

    /* The way ahead: a band from the car's nose that is laid out again on every frame. */
    const band = new BufferGeometry();
    const at = new BufferAttribute(new Float32Array((PATH + 1) * 6), 3);
    const strength = new Float32Array((PATH + 1) * 8);
    const index: number[] = [];
    for (let i = 0; i <= PATH; i++) {
      const alpha = 0.95 * (1 - i / PATH) ** 0.8;
      for (const k of [0, 1]) strength.set([1, 1, 1, alpha], (i * 2 + k) * 4);
      if (i < PATH) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    }
    band.setAttribute("position", at);
    band.setAttribute("color", new BufferAttribute(strength, 4));
    band.setIndex(index);
    const paint = this.material({ color: this.colors.path }) as MeshBasicMaterial;
    paint.vertexColors = true;
    const mesh = new Mesh(band, paint);
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    this.geometries.push(band);
    this.group.add(mesh);
    this.path = { mesh, at, material: paint };
    this.bar = this.flat(new PlaneGeometry(LANE * 0.72, 16), { color: this.colors.warn }, 3);

    this.under = this.shadow(208, 492);
    this.group.add(this.under);
    const lamp = (color: string) => this.material({ color }) as MeshBasicMaterial;
    this.lights = { red: lamp("#e0685c"), green: lamp("#79c08f") };

    /* The light version is as fine as these need. Without it, the road is empty but still there. */
    this.ready = loadModel("traffic", true, model.tone)
      .then((traffic) => {
        if (this.gone) return traffic.dispose();
        this.traffic = traffic;
        this.populate(traffic);
      })
      .catch(() => {});
  }

  /* Every material here fades towards the edge of the surroundings, and, inside the ring, towards the ring. */
  private material({ color, opacity = 1, lit = false }: Look): Material {
    const options = { color, opacity, transparent: true, fog: false };
    const made = lit ? new MeshStandardMaterial({ ...options, roughness: 0.55, metalness: 0.05 }) : new MeshBasicMaterial({ ...options, toneMapped: false, depthWrite: false });
    made.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.shared);
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vPlace;").replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        vec4 placed = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          placed = instanceMatrix * placed;
        #endif
        vPlace = (modelMatrix * placed).xz;`
      );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
          varying vec2 vPlace; uniform float uShown; uniform float uReach; uniform vec4 uArea; uniform vec3 uPort; uniform vec3 uEdge;`
        )
        .replace(
          "#include <opaque_fragment>",
          `vec2 off = vec2(vPlace.x / uArea.y, (vPlace.y - uArea.x) / uArea.z);
          float fading = uShown * (1.0 - smoothstep(0.62, 1.0, length(off)));
          /* It is uncovered by a wave that starts at the car. */
          float wave = uReach - length(vPlace);
          fading *= smoothstep(0.0, 0.5, wave);
          if (uPort.z > 0.0) fading *= 1.0 - smoothstep(0.84, 0.985, distance(gl_FragCoord.xy, uPort.xy) / uPort.z);
          diffuseColor.a *= fading;
          if (diffuseColor.a < 0.004) discard;
          outgoingLight = mix(outgoingLight, uEdge, 0.75 * (1.0 - smoothstep(0.0, 1.3, wave)));
          #include <opaque_fragment>`
        );
    };
    made.customProgramCacheKey = () => `road${lit ? "-lit" : ""}`;
    this.materials.push(made);
    return made;
  }

  private flat(geometry: BufferGeometry, look: Look, order: number) {
    const mesh = new Mesh(geometry, this.material(look));
    mesh.renderOrder = order;
    this.geometries.push(geometry);
    this.group.add(mesh);
    return mesh;
  }

  private many(geometry: BufferGeometry, look: Look, count: number) {
    const mesh = new InstancedMesh(geometry, this.material(look), count);
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    this.geometries.push(geometry);
    this.group.add(mesh);
    return mesh;
  }

  /* The corners of a box round something that has been found. */
  private frame([w, l, h]: readonly number[], paint: Material) {
    const bars: BufferGeometry[] = [];
    const thick = Math.max(2.6, h * 0.02);
    for (const x of [-1, 1])
      for (const y of [-1, 1])
        for (const z of [0, 1]) {
          const long = [w, l, h].map((side) => Math.min(side * 0.26, 74));
          [0, 1, 2].forEach((axis) => {
            const size = [thick, thick, thick];
            size[axis] = long[axis];
            const middle = [(x * w) / 2, (y * l) / 2, z * h];
            middle[axis] -= ((axis < 2 ? [x, y][axis] : z ? 1 : -1) * long[axis]) / 2;
            bars.push(new BoxGeometry(...(size as [number, number, number])).translate(...(middle as [number, number, number])));
          });
        }
    const merged = mergeGeometries(bars);
    for (const bar of bars) bar.dispose();
    this.geometries.push(merged);
    const mesh = new Mesh(merged, paint);
    mesh.renderOrder = 6;
    return mesh;
  }

  private populate(traffic: ObjectModel) {
    const { body, dark } = this.colors;
    const shapes = new Map<string, Mesh>();
    for (const [piece, meshes] of traffic.pieces) shapes.set(piece, meshes[0]);
    const add = (parent: Group, piece: string, material: Material) => {
      const mesh = new Mesh(shapes.get(piece)!.geometry, material);
      mesh.renderOrder = 4;
      parent.add(mesh);
      return mesh;
    };
    const coat = (color: string) => this.material({ color, lit: true });
    const [pale, black, red] = [coat(body), coat(dark), this.material({ color: "#c4584e" })];
    for (const agent of agents) {
      const root = new Group();
      const paint = this.material({ color: agent.matters ? this.colors.warn : this.colors.found }) as MeshBasicMaterial;
      const { kind } = agent;
      const limbs: { mesh: Mesh; way: number }[] = [];
      add(root, kind, pale);
      if (kind === "person") {
        add(root, "person_head", pale);
        for (const side of [-1, 1]) {
          const leg = add(root, "person_leg", pale);
          leg.position.set(side * 7.5, 0, 85);
          const arm = add(root, "person_arm", pale);
          arm.position.set(side * 23, 0, 140);
          limbs.push({ mesh: leg, way: side }, { mesh: arm, way: -side });
        }
      } else {
        add(root, `${kind}_glass`, black);
        add(root, `${kind}_wheels`, black);
        add(root, `${kind}_lamps`, red);
      }
      const frame = this.frame(SIZES[kind], paint);
      root.add(frame);
      root.add(this.shadow(SIZES[kind][0], SIZES[kind][1]));
      this.group.add(root);
      this.found.push({ agent, root, frame, paint, limbs });
    }
    add(this.signal, "signal", black);
    add(this.signal, "signal_head", black);
    const face = new PlaneGeometry(17, 17);
    this.geometries.push(face);
    for (const [k, material] of [this.lights.red, this.lights.green].entries()) {
      material.onBeforeCompile = this.round(material.onBeforeCompile);
      material.customProgramCacheKey = () => "road-round";
      const lamp = new Mesh(face, material);
      lamp.rotation.x = Math.PI / 2;
      lamp.position.set(-152, -5.6, k ? 274 : 326);
      lamp.renderOrder = 5;
      this.signal.add(lamp);
    }
    /* Its arm reaches over the road, and it faces those who come towards it. */
    this.signal.rotation.z = Math.PI;
    this.signal.scale.setScalar(1.3);
    this.group.add(this.signal);
  }

  /* Cuts a square down to a disc. */
  private round(before: Material["onBeforeCompile"]): Material["onBeforeCompile"] {
    return (shader, renderer) => {
      before(shader, renderer);
      shader.vertexShader = shader.vertexShader.replace("varying vec2 vPlace;", "varying vec2 vPlace; varying vec2 vDisc;").replace("vec4 placed", "vDisc = position.xy / 8.5; vec4 placed");
      shader.fragmentShader = shader.fragmentShader.replace("varying vec2 vPlace;", "varying vec2 vPlace; varying vec2 vDisc;").replace("vec2 off =", "diffuseColor.a *= 1.0 - smoothstep(0.86, 1.0, length(vDisc)); vec2 off =");
    };
  }

  /* A soft shadow under something of this size, so that it stands on the road. */
  private shadow(wide: number, long: number) {
    this.shade ??= { geometry: new PlaneGeometry(1, 1), material: this.shading() };
    const mesh = new Mesh(this.shade.geometry, this.shade.material);
    mesh.scale.set(wide * 1.7, long * 1.3, 1);
    mesh.position.z = 1.9;
    mesh.renderOrder = 3;
    return mesh;
  }

  private shade: { geometry: PlaneGeometry; material: Material } | null = null;
  private shading() {
    const made = this.material({ color: "#000000", opacity: this.colors.line === "#ffffff" ? 0.4 : 0.75 });
    const before = made.onBeforeCompile;
    made.onBeforeCompile = (shader, renderer) => {
      before(shader, renderer);
      shader.vertexShader = shader.vertexShader.replace("varying vec2 vPlace;", "varying vec2 vPlace; varying vec2 vDisc;").replace("vec4 placed", "vDisc = position.xy * 2.0; vec4 placed");
      shader.fragmentShader = shader.fragmentShader.replace("varying vec2 vPlace;", "varying vec2 vPlace; varying vec2 vDisc;").replace("vec2 off =", "diffuseColor.a *= (1.0 - smoothstep(0.35, 1.0, abs(vDisc.x))) * (1.0 - smoothstep(0.55, 1.0, abs(vDisc.y))); vec2 off =");
    };
    made.customProgramCacheKey = () => "road-shadow";
    return made;
  }

  private readonly matrix = new Matrix4();

  /*
   * Places everything for one moment of the drive. `shown` is 0 to 1, and
   * `reach` how far the surroundings are uncovered, 0 to 1. `port` is the disc
   * of the picture that it is drawn in, or null for all of it.
   */
  update(moment: Moment, shown: number, reach: number, port: { x: number; y: number; radius: number } | null) {
    this.group.visible = shown > 0.004;
    if (!this.group.visible) return;
    const { shared, matrix } = this;
    shared.uShown.value = shown;
    shared.uReach.value = reach * ((AHEAD + 600) * shared.uArea.value.w);
    shared.uPort.value.set(port?.x ?? 0, port?.y ?? 0, port?.radius ?? 0);
    const { gone, side } = moment;
    /* To the right of the lane that the car started in, and ahead of the car, both on the road. */
    const place = (right: number, ahead: number, z: number) => matrix.makeTranslation(side - right, -ahead, z);

    this.ground.position.x = side;
    this.edges.forEach((edge, i) => (edge.position.x = side + (i ? 1 : -1) * LANE * 1.5));
    const half = this.dashes.count / 2;
    const first = Math.ceil((gone - BEHIND) / DASH) * DASH;
    for (let i = 0; i < half; i++) for (const lane of [0, 1]) this.dashes.setMatrixAt(i + lane * half, place((lane - 0.5) * LANE, first + i * DASH - gone, 0.8));
    this.dashes.instanceMatrix.needsUpdate = true;

    const crossing = CROSSING - moment.lap;
    for (let i = 0; i < this.stripes.count; i++) this.stripes.setMatrixAt(i, place((i - (this.stripes.count - 1) / 2) * 94, crossing, 0.9));
    this.stripes.instanceMatrix.needsUpdate = true;
    this.stopLine.position.set(side, -(STOP + 262 - moment.lap), 0.9);
    this.signal.position.set(side - LANE * 1.5 - 28, -(crossing + 150), 0);
    this.lights.red.opacity = moment.go ? 0.12 : 1;
    this.lights.green.opacity = moment.go ? 1 : 0.12;

    for (const { agent, root, frame, paint, limbs } of this.found) {
      const { right, ahead } = agent.at(moment);
      root.visible = ahead > -BEHIND - 300 && ahead < AHEAD + 300;
      if (!root.visible) continue;
      root.position.set(side - right, -ahead, 0);
      root.rotation.z = agent.kind === "person" ? Math.PI / 2 : 0;
      const far = Math.hypot(ahead, right - side);
      /* Found once it is near enough: the frame closes round it. */
      const near = 1 - smooth(1900, 2250, far);
      const behind = smooth(-620, -330, ahead);
      paint.opacity = near * behind;
      frame.visible = paint.opacity > 0.01;
      frame.scale.setScalar(1 + 0.4 * (1 - near));
      if (agent.kind === "person") {
        const stride = walker(moment);
        for (const { mesh, way } of limbs) mesh.rotation.x = way * stride.swing * (mesh.position.z > 100 ? 0.75 : 1);
        root.position.z = stride.bob;
      }
    }

    this.under.rotation.z = moment.turned;
    this.lay(moment);
  }

  /* The way ahead, bent as the car is going to steer, and ending where it is going to stop. */
  private lay(moment: Moment) {
    const { at, material } = this.path;
    const from = 236;
    const long = Math.min(PATH_LONG, Math.max(40, moment.stop - 30));
    const wide = 66;
    for (let i = 0; i <= PATH; i++) {
      const ahead = from + (i / PATH) * long;
      const x = moment.side - drive.sideAt(moment, ahead - from * 0.4);
      at.setXYZ(i * 2, x - wide, -ahead, 1.6);
      at.setXYZ(i * 2 + 1, x + wide, -ahead, 1.6);
    }
    at.needsUpdate = true;
    material.color.set(this.colors.path).lerp(new Color(this.colors.warn), moment.caution);
    this.bar.visible = moment.caution > 0.02 && long < PATH_LONG;
    this.bar.position.set(moment.side - drive.sideAt(moment, long), -(from + long + 8), 1.8);
    (this.bar.material as MeshBasicMaterial).opacity = moment.caution;
  }

  private dispose() {
    this.gone = true;
    this.traffic?.dispose();
    this.dashes.dispose();
    this.stripes.dispose();
    for (const item of [...this.materials, ...this.geometries, ...(this.shade ? [this.shade.geometry] : [])]) item.dispose();
  }
}
