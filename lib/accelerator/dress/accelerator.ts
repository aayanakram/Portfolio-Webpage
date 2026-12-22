import { BufferAttribute, Mesh, TorusGeometry, Vector3 } from "three";
import type { ObjectModel } from "../model.ts";
import { BEAM } from "../materials.ts";
import type { Dress } from "./index.ts";
import { chance, Extras, lamp } from "./kit.ts";

/* The beam pipe's radius around the ring and its height, in the model's millimetres. */
const RADIUS = 112;
const HEIGHT = 34;
const TAIL = 1.25;
const BUNCHES = 3;

/* Bunches of particles run round the ring, seen through the magnets. */
export function accelerator(model: ObjectModel): Dress {
  const extras = new Extras(model);
  const light = extras.glow(BEAM, { through: true });
  light.vertexColors = true;
  const tails = Array.from({ length: BUNCHES }, () => {
    const geometry = new TorusGeometry(RADIUS, 3.4, 8, 72, TAIL);
    /* Brightest at the front, fading to nothing behind. */
    const { position } = geometry.attributes;
    const shade = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) shade.fill((Math.max(0, Math.atan2(position.getY(i), position.getX(i))) / TAIL) ** 2, i * 3, i * 3 + 3);
    geometry.setAttribute("color", new BufferAttribute(shade, 3));
    const mesh = new Mesh(geometry, light);
    mesh.position.z = HEIGHT;
    extras.group.add(mesh);
    return mesh;
  });
  const bead = extras.beads(BUNCHES, "#ffffff", true);
  const line = extras.ring(RADIUS - 0.7, RADIUS + 0.7, BEAM, true);
  line.mesh.position.z = HEIGHT;
  const panel = lamp(model, "lamp");
  const at = new Vector3();

  return {
    tick(time, _dt, { explode, reveal, calm }) {
      const shown = extras.fade(reveal, explode);
      light.opacity = shown * 0.8;
      line.material.opacity = shown * 0.4;
      tails.forEach((mesh, i) => {
        const head = (calm ? 0.4 : time * 1.9) + (i / BUNCHES) * Math.PI * 2;
        mesh.rotation.z = head - TAIL;
        at.set(Math.cos(head) * RADIUS, Math.sin(head) * RADIUS, HEIGHT);
        bead(i, at, 2.6);
      });
      panel.forEach((lampOn, i) => lampOn(calm || chance(Math.floor(time * 3 + i * 0.37) + i * 9) > 0.35 ? 1.4 : 0.15));
    },
  };
}
