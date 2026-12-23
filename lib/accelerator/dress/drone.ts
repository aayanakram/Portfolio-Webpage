import { Quaternion } from "three";
import type { ObjectModel } from "../model.ts";
import type { Dress } from "./index.ts";
import { lamp, Z } from "./kit.ts";

/* Turning motors and propellers, and the lights on the boards. */
export function drone(model: ObjectModel): Dress {
  const props = (["propA", "propB"] as const).flatMap((tag, i) => model.tagged(tag).map((part) => ({ part, way: i ? -1 : 1 })));
  const bells = ["bell", "band", "letters", "shaft"].flatMap((piece) =>
    (model.pieces.get(piece) ?? []).map((mesh) => ({ mesh, way: mesh.parent!.position.x * mesh.parent!.position.y > 0 ? 1 : -1 }))
  );
  const boards = lamp(model, "led");
  const turn = new Quaternion();
  let speed = 0;
  let spun = 0;

  return {
    tick(time, dt, { explode, calm }) {
      const wanted = calm ? 0 : 21 * Math.max(0, 1 - explode * 2.5);
      speed += (wanted - speed) * Math.min(1, dt * 2.5);
      spun += speed * dt;
      for (const { part, way } of props) part.node.quaternion.copy(part.rest).multiply(turn.setFromAxisAngle(Z, way * spun));
      for (const { mesh, way } of bells) mesh.rotation.z = way * spun;
      boards.forEach((light, i) => light(calm || (time * (1.3 + i * 0.6)) % 1 < 0.5 ? 1.4 : 0.2));
    },
  };
}
