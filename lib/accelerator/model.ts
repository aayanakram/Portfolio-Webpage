import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  Group,
  Matrix3,
  Matrix4,
  Mesh,
  type Object3D,
  type Quaternion,
  Raycaster,
  Vector3,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { ease } from "./explode.ts";
import { MaterialSet } from "./materials.ts";
import type { Tone } from "./tone.ts";

export type Part = {
  label: string;
  /* Groups parts that move alike, such as the four motors, with `n` telling them apart. */
  tag?: string;
  n: number;
  node: Object3D;
  meshes: Mesh[];
  home: Vector3;
  rest: Quaternion;
  explode: Vector3;
  centre: Vector3;
  /* Where the moving machine has carried the part, see `pose`. */
  move: Matrix4;
};

/*
 * One object: its exported parts, which can be pulled apart, highlighted and
 * picked. `root` is about 1 unit in radius with Y up; inside it, sizes are the
 * model's own millimetres with Z up.
 */
export class ObjectModel {
  readonly root = new Group();
  readonly parts: Part[] = [];
  readonly pieces = new Map<string, Mesh[]>();
  readonly inner: Object3D;
  readonly radius: number;
  readonly materials: MaterialSet;
  /* Extras added by the object's dress, freed along with it. */
  readonly owned: { dispose(): void }[] = [];
  /* Half the object's size along each axis in root units, assembled and pulled apart. */
  readonly half = new Vector3();
  readonly halfApart = new Vector3();
  /* Keeps the object centred as its parts spread further to one side than the other. */
  private readonly base = new Vector3();
  private readonly drift = new Vector3();
  private readonly whole: Box3;
  private readonly apart: Box3;
  amount = 0;
  private hot: Part | null = null;

  constructor(readonly id: string, scene: Object3D, readonly tone: Tone) {
    this.inner = scene.children[0];
    this.radius = this.inner.userData.radius;
    this.materials = new MaterialSet(this.radius);
    this.root.add(this.inner);

    const baked = new Map<string, BufferGeometry>();
    for (const node of this.inner.children) {
      const { part, explode, centre, tag, n = 0 } = node.userData;
      const meshes: Mesh[] = [];
      node.traverse((child) => {
        if (!(child instanceof Mesh)) return;
        const name = (Array.isArray(child.material) ? child.material[0] : child.material).name;
        child.updateMatrix();
        /* Two parts of the same shape share a geometry but can sit in different places. */
        const key = `${child.geometry.uuid} ${child.matrix.elements}`;
        let geometry = baked.get(key);
        if (!geometry) baked.set(key, (geometry = bake(child.geometry, child.matrix)));
        child.geometry = geometry;
        child.position.set(0, 0, 0);
        child.quaternion.identity();
        child.scale.set(1, 1, 1);
        child.material = this.materials.get(name);
        child.userData.material = name;
        meshes.push(child);
        const piece: string | undefined = child.userData.piece;
        if (piece) this.pieces.set(piece, [...(this.pieces.get(piece) ?? []), child]);
      });
      this.parts.push({
        label: part,
        tag,
        n,
        node,
        meshes,
        home: node.position.clone(),
        rest: node.quaternion.clone(),
        explode: new Vector3(...(explode as [number, number, number])),
        centre: new Vector3(...(centre as [number, number, number])),
        move: new Matrix4(),
      });
    }

    this.base.copy(this.inner.position);
    this.whole = this.reach(0);
    this.apart = this.reach(1);
    this.measure();
  }

  private measure() {
    this.whole.getSize(this.half).multiplyScalar(0.5);
    this.apart.getSize(this.halfApart).multiplyScalar(0.5);
    this.apart.getCenter(this.drift).sub(this.whole.getCenter(new Vector3()));
    this.setExplode(this.amount);
  }

  /* Makes room in the assembled view for something that is not part of the model, in its millimetres. */
  include(...points: [number, number, number][]) {
    this.inner.position.copy(this.base);
    this.inner.updateMatrix();
    for (const point of points) this.whole.expandByPoint(new Vector3(...point).applyMatrix4(this.inner.matrix));
    /* The whole view is centred on the middle of what it holds. */
    const middle = this.whole.getCenter(new Vector3());
    this.base.sub(middle);
    this.whole.translate(middle.negate());
    this.apart.translate(middle);
    this.measure();
  }

  /* The space the parts take up in root units, for a given amount of separation. */
  private reach(amount: number) {
    const t = ease(amount);
    this.inner.updateMatrix();
    const box = new Box3();
    const one = new Box3();
    for (const part of this.parts) {
      part.node.position.copy(part.home).addScaledVector(part.explode, t);
      part.node.updateMatrix();
      for (const mesh of part.meshes) {
        mesh.updateMatrix();
        one.copy(mesh.geometry.boundingBox!).applyMatrix4(mesh.matrix).applyMatrix4(part.node.matrix).applyMatrix4(this.inner.matrix);
        box.union(one);
      }
    }
    return box;
  }

  /* Where a part's middle is now, in world space. */
  middleOf(part: Part, out = new Vector3()) {
    out.copy(part.centre).applyMatrix4(part.move).addScaledVector(part.explode, ease(this.amount));
    return this.inner.localToWorld(out);
  }

  tagged(tag: string) {
    return this.parts.filter((part) => part.tag === tag).sort((a, b) => a.n - b.n);
  }

  setExplode(amount: number) {
    this.amount = amount;
    for (const part of this.parts) this.pose(part);
    this.inner.position.copy(this.base).addScaledVector(this.drift, -ease(amount));
  }

  /* Carries a part along with the machine it belongs to, such as one link of an arm. `move` is in the model's millimetres. */
  pose(part: Part, move?: Matrix4) {
    if (move) part.move.copy(move);
    part.node.position.copy(part.home).applyMatrix4(part.move).addScaledVector(part.explode, ease(this.amount));
    part.node.quaternion.setFromRotationMatrix(part.move).multiply(part.rest);
  }

  setReveal(value: number) {
    this.materials.shared.reveal.value = value;
    this.root.visible = value > 0.001;
  }

  highlight(part: Part | null) {
    if (part === this.hot) return;
    for (const mesh of this.hot?.meshes ?? []) mesh.material = this.materials.get(mesh.userData.material);
    for (const mesh of part?.meshes ?? []) mesh.material = this.materials.get(mesh.userData.material, true);
    this.hot = part;
  }

  pick(ray: Raycaster): { part: Part; mesh: Mesh; point: Vector3 } | null {
    const hits = ray.intersectObjects(this.parts.flatMap((part) => part.meshes), false);
    /* Glass in front of a part should not hide it from the pointer, unless glass is all there is. */
    const hit = hits.find(({ object }) => object.userData.material !== "glass") ?? hits[0];
    if (!hit) return null;
    const mesh = hit.object as Mesh;
    const part = this.parts.find(({ meshes }) => meshes.includes(mesh));
    return part ? { part, mesh, point: hit.point } : null;
  }

  dispose() {
    for (const part of this.parts) for (const mesh of part.meshes) mesh.geometry.dispose();
    for (const item of this.owned) item.dispose();
    this.materials.dispose();
    this.root.removeFromParent();
  }
}

/* Unpacks compressed vertex data into plain numbers with the node's own transform applied. */
function bake(source: BufferGeometry, matrix: Matrix4) {
  const { position, normal } = source.attributes;
  const points = new Float32Array(position.count * 3);
  const normals = new Float32Array(position.count * 3);
  const turn = new Matrix3().getNormalMatrix(matrix);
  const v = new Vector3();
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i).applyMatrix4(matrix).toArray(points, i * 3);
    v.fromBufferAttribute(normal, i).applyMatrix3(turn).normalize().toArray(normals, i * 3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(points, 3));
  geometry.setAttribute("normal", new BufferAttribute(normals, 3));
  geometry.setIndex(source.index);
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();
  source.dispose();
  return geometry;
}

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

/* `light` gives the version for phones, with about a third of the triangles. */
export async function loadModel(id: string, light: boolean, tone: Tone) {
  const { scene } = await loader.loadAsync(`/models/${light ? "light/" : ""}${id}.glb`);
  return new ObjectModel(id, scene, tone);
}
