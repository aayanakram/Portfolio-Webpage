import {
  BackSide,
  BoxGeometry,
  Color,
  DirectionalLight,
  Group,
  Mesh,
  MeshBasicMaterial,
  PMREMGenerator,
  Scene,
  type Texture,
  type WebGLRenderer,
} from "three";
import { AMBER, BEAM, VIOLET } from "./materials.ts";

/*
 * A photographic studio in a dark room: one large soft light overhead, a strip
 * on each side for long highlights, and coloured panels behind for edge light.
 */
export function studioReflections(renderer: WebGLRenderer): Texture {
  const room = new Scene();
  const box = new BoxGeometry(1, 1, 1);
  const panel = (color: string, strength: number, size: [number, number, number], at: [number, number, number]) => {
    const mesh = new Mesh(box, new MeshBasicMaterial({ color: new Color(color).multiplyScalar(strength) }));
    mesh.scale.set(...size);
    mesh.position.set(...at);
    mesh.lookAt(0, 0, 0);
    room.add(mesh);
  };
  const walls = new Mesh(box, new MeshBasicMaterial({ color: "#07080d", side: BackSide }));
  walls.scale.setScalar(24);
  room.add(walls);
  panel("#ffffff", 9, [7, 4, 0.1], [0, 9, 2]);
  panel("#eaf0ff", 7, [1.1, 8, 0.1], [-9, 2, 4]);
  panel("#ffffff", 5, [0.8, 7, 0.1], [9, 1, 5]);
  panel("#dfe6ff", 1.6, [9, 3, 0.1], [0, 2, 10]);
  /* Behind and above: what flat, level metal reflects towards the camera. */
  panel("#c9d3ea", 1.5, [15, 4.5, 0.1], [0, 6, -9]);
  panel(BEAM, 12, [3, 7, 0.1], [-8, 1, -7]);
  panel(AMBER, 6, [2.4, 6, 0.1], [8, 2, -7]);
  panel(VIOLET, 4, [8, 2, 0.1], [0, -8, -3]);

  const generator = new PMREMGenerator(renderer);
  const { texture } = generator.fromScene(room, 0.03);
  generator.dispose();
  room.traverse((node) => {
    if (node instanceof Mesh) (node.material as MeshBasicMaterial).dispose();
  });
  box.dispose();
  return texture;
}

/* Lights that travel with the camera, so every object is lit the same way wherever it is in the ring. */
export function studioLights() {
  const rig = new Group();
  const add = (color: string, strength: number, x: number, y: number, z: number) => {
    const light = new DirectionalLight(color, strength);
    light.position.set(x, y, z);
    rig.add(light, light.target);
  };
  add("#ffffff", 2.6, 2.5, 5, 4);
  add("#dfe8ff", 0.9, -4, 1, 5);
  add(BEAM, 3.4, -5, 1.5, -4);
  add(AMBER, 2.2, 5, 1, -4.5);
  return rig;
}
