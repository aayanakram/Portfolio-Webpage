import { BufferAttribute, BufferGeometry, Matrix3, Matrix4, Object3D } from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

/* What an exported file holds, as far as this site's own files use it. */
type Node = { name: string; children?: number[]; mesh?: number; extras?: Record<string, unknown>; translation?: number[]; rotation?: number[]; scale?: number[] };
type Packed = { byteOffset: number; byteLength: number; count: number; byteStride: number; mode: string; filter?: string };
type File = {
  scenes: { nodes: number[] }[];
  nodes: Node[];
  meshes: { primitives: { attributes: { POSITION: number; NORMAL: number }; indices: number; material: number }[] }[];
  materials: { name: string }[];
  accessors: { bufferView: number; byteOffset?: number; componentType: number; count: number }[];
  bufferViews: { extensions: { EXT_meshopt_compression: Packed } }[];
};

export type Body = { geometry: BufferGeometry; material: string; data: Record<string, unknown> };
/* `frame` turns the model's millimetres with Z up into units of its radius with Y up. The parts belong inside it. */
export type ModelFile = { frame: Object3D; parts: { node: Object3D; bodies: Body[] }[] };

const SHORT = 5123;

/*
 * Reads one of the site's model files. They are ordinary GLB files, zipped, but
 * all of one kind: one scene of parts, each with meshes of one material, packed
 * with meshopt. Reading just that takes far less code than three's own loader.
 */
export async function readModel(url: string): Promise<ModelFile> {
  let response = await fetch(url);
  /* "Not found" may be what the browser kept from a minute in which the site was being replaced (lib/mend.ts). */
  if (!response.ok) response = await fetch(url, { cache: "reload" });
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  let file = await response.arrayBuffer();
  /* Some servers unzip such a file themselves. */
  if (new Uint8Array(file)[0] === 0x1f) file = await new Response(new Blob([file]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  await MeshoptDecoder.ready;
  return parse(file);
}

export function parse(file: ArrayBuffer): ModelFile {
  const length = new DataView(file).getUint32(12, true);
  const { scenes, nodes, meshes, materials, accessors, bufferViews }: File = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 20, length)));
  const views = bufferViews.map(({ extensions: { EXT_meshopt_compression: view } }) => {
    const { byteOffset, byteLength, count, byteStride, mode, filter } = view;
    const out = new Uint8Array(count * byteStride);
    MeshoptDecoder.decodeGltfBuffer(out, count, byteStride, new Uint8Array(file, 28 + length + byteOffset, byteLength), mode, filter);
    return out.buffer;
  });
  /* Three whole numbers to a point, and a fourth that only fills up. */
  const triples = (index: number) => {
    const { bufferView, byteOffset = 0, count } = accessors[index];
    return new Int16Array(views[bufferView], byteOffset, count * 4);
  };
  const place = ({ name, extras = {}, translation, rotation, scale }: Node) => {
    const object = new Object3D();
    object.name = name;
    object.userData = extras;
    if (translation) object.position.fromArray(translation);
    if (rotation) object.quaternion.set(...(rotation as [number, number, number, number]));
    if (scale) object.scale.fromArray(scale);
    return object;
  };

  /* Two parts of the same shape share a geometry, but can sit in different places. */
  const made = new Map<string, BufferGeometry>();
  const body = (node: Node): Body => {
    const [{ attributes, indices, material }] = meshes[node.mesh!].primitives;
    const object = place(node);
    object.updateMatrix();
    const { matrix } = object;
    const key = `${node.mesh} ${matrix.elements}`;
    let geometry = made.get(key);
    if (!geometry) {
      const { bufferView, byteOffset = 0, componentType, count } = accessors[indices];
      const Numbers = componentType === SHORT ? Uint16Array : Uint32Array;
      geometry = bake(triples(attributes.POSITION), triples(attributes.NORMAL), new Numbers(views[bufferView], byteOffset, count).slice(), matrix);
      made.set(key, geometry);
    }
    return { geometry, material: materials[material].name, data: node.extras ?? {} };
  };

  const top = nodes[scenes[0].nodes[0]];
  return {
    frame: place(top),
    parts: top.children!.map((index) => ({ node: place(nodes[index]), bodies: (nodes[index].children ?? []).map((child) => body(nodes[child])) })),
  };
}

/* Plain numbers with the mesh's own place in the part worked in, so that shaders can measure in the part's millimetres. */
function bake(position: Int16Array, normal: Int16Array, index: Uint16Array | Uint32Array, matrix: Matrix4) {
  const count = position.length / 4;
  const points = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const m = matrix.elements;
  const n = new Matrix3().getNormalMatrix(matrix).elements;
  for (let i = 0; i < count; i++) {
    const [from, to] = [i * 4, i * 3];
    const x = Math.max(-1, position[from] / 32767);
    const y = Math.max(-1, position[from + 1] / 32767);
    const z = Math.max(-1, position[from + 2] / 32767);
    for (let k = 0; k < 3; k++) points[to + k] = m[k] * x + m[4 + k] * y + m[8 + k] * z + m[12 + k];
    const a = n[0] * normal[from] + n[3] * normal[from + 1] + n[6] * normal[from + 2];
    const b = n[1] * normal[from] + n[4] * normal[from + 1] + n[7] * normal[from + 2];
    const c = n[2] * normal[from] + n[5] * normal[from + 1] + n[8] * normal[from + 2];
    const long = Math.sqrt(a * a + b * b + c * c) || 1;
    normals[to] = a / long;
    normals[to + 1] = b / long;
    normals[to + 2] = c / long;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(points, 3));
  geometry.setAttribute("normal", new BufferAttribute(normals, 3));
  geometry.setIndex(new BufferAttribute(index, 1));
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();
  return geometry;
}
