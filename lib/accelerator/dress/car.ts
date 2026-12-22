import type { ObjectModel } from "../model.ts";
import { BEAM } from "../materials.ts";
import type { Dress } from "./index.ts";
import { Extras, lamp } from "./kit.ts";

const NOSE = -244;
const WAVES = 4;
const DASHES = 7;
/* Distance between the lane lines' dashes, and how far they reach in front of and behind the car, in millimetres. */
const GAP = 84;
const LANE = 128;
const SPEED = 230;
const WHEEL = 38.9;

/* The car drives between lane lines, with its forward sensors looking ahead. */
export function car(model: ObjectModel): Dress {
  const extras = new Extras(model);
  const waves = Array.from({ length: WAVES }, () => {
    const wave = extras.fan(0.93, 1, 0.62, BEAM);
    wave.mesh.position.set(0, NOSE + 26, 3);
    return wave;
  });
  const dash = extras.marks(DASHES * 2, 3.4, 44, "#c7cfdf");
  const wheels = model.tagged("wheel").flatMap((part) => part.meshes.filter((mesh) => mesh.userData.piece).map((mesh) => ({ mesh, way: part.home.x > 0 ? 1 : -1 })));
  const lights = ["bar", "blades", "bowtie", "lamps"].flatMap((piece) => lamp(model, piece));

  return {
    tick(time, dt, { explode, reveal, calm }) {
      const shown = extras.fade(reveal, explode);
      waves.forEach(({ mesh, material }, i) => {
        const along = calm ? (i + 0.5) / WAVES : (time * 0.42 + i / WAVES) % 1;
        mesh.scale.setScalar(36 + along * 66);
        material.opacity = shown * 0.85 * Math.min(1, along * 5) * (1 - along) ** 1.2;
      });
      const whole = GAP * DASHES;
      const moved = calm ? 0 : time * SPEED;
      for (let i = 0; i < DASHES; i++) {
        const y = ((i * GAP + moved) % whole) - whole / 2;
        const size = Math.max(0.001, Math.min(1, (whole / 2 - Math.abs(y)) / 60));
        dash(i, -LANE, y, 0.6, size);
        dash(DASHES + i, LANE, y, 0.6, size);
      }
      if (!calm) for (const { mesh, way } of wheels) mesh.rotation.x += (way * dt * SPEED * 0.4) / WHEEL;
      for (const light of lights) light(1.25);
    },
  };
}
