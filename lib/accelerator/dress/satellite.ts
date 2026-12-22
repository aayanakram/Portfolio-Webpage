import { Color, MathUtils, Matrix4, Quaternion, Vector3 } from "three";
import type { ObjectModel } from "../model.ts";
import { AMBER, BEAM } from "../materials.ts";
import type { Dress } from "./index.ts";
import { Extras, lamp, smooth } from "./kit.ts";

/* The space that the satellite watches: a flat circle around it, in millimetres. */
const WATCH = { radius: 200, z: -24 };
/* The dish sends from here, straight up. */
const FEED = 106;
const PULSES = 3;
/* Seconds from one piece of debris to the next, and how long each takes to pass. */
const EVERY = 15;
const PASSING = 11;
/* The way of the debris: across the circle, in front of the satellite and below its board. */
const FROM = new Vector3(-420, 187, -6);
const TO = new Vector3(270, -397, -42);
const TUMBLE = new Vector3(0.5, 0.3, 1).normalize();
/* With reduced motion the debris stands here on its way, inside the circle and with its face to the front. */
const STILL = 0.47;

/* The dish sends data. When debris comes too close, the data, the circle and the light on the computer board turn to the colour of a warning. */
export function satellite(model: ObjectModel): Dress {
  /* Room for the data above the dish and for the circle. */
  model.include([-190, -60, -84], [190, 60, 196]);
  const extras = new Extras(model);
  const calmInk = model.tone.ink(BEAM);
  const alarmInk = model.tone.ink(AMBER);
  const paint = (color: Color, alarm: number) => color.lerpColors(calmInk, alarmInk, alarm);

  const circle = extras.ring(WATCH.radius - 0.9, WATCH.radius + 0.9, BEAM);
  circle.mesh.position.z = WATCH.z;
  const pulses = Array.from({ length: PULSES }, () => extras.ring(0.92, 1, BEAM));
  const status = lamp(model, "status");
  const alarms = lamp(model, "alarm");

  const [debris] = model.tagged("debris");
  const [place, home, size] = [new Vector3(), new Vector3(), new Vector3(1, 1, 1)];
  const turn = new Quaternion();
  const move = new Matrix4();
  let seconds = 0;

  return {
    enter() {
      seconds = 0;
    },
    tick(time, dt, { explode, reveal, calm }) {
      const shown = extras.fade(reveal, explode);
      seconds += dt;
      const way = calm ? STILL : Math.min(1, (seconds % EVERY) / PASSING);
      place.lerpVectors(FROM, TO, way);
      const alarm = 1 - smooth(WATCH.radius - 12, WATCH.radius + 12, Math.hypot(place.x, place.y));

      turn.setFromAxisAngle(TUMBLE, 0.8 + (way - STILL) * 5);
      home.copy(debris.home).applyQuaternion(turn);
      model.pose(debris, move.compose(place.sub(home), turn, size));
      debris.node.scale.setScalar(Math.max(1e-4, shown * smooth(0, 0.12, way) * (1 - smooth(0.88, 1, way))));

      paint(circle.material.color, alarm);
      circle.material.opacity = shown * MathUtils.lerp(0.45, 1, alarm);
      pulses.forEach(({ mesh, material }, i) => {
        const along = calm ? (i + 0.5) / PULSES : (time * 0.45 + i / PULSES) % 1;
        mesh.position.z = FEED + along * 92;
        mesh.scale.setScalar(9 + along * 26);
        paint(material.color, alarm);
        material.opacity = shown * 0.9 * Math.min(1, along * 6) * (1 - along) ** 1.2;
      });
      status.forEach((light, i) => light(calm || (time * 0.8 + i * 0.5) % 1 < 0.5 ? 1.4 : 0.3));
      alarms.forEach((light) => light(alarm * (calm || time % 0.5 < 0.3 ? 2.4 : 0.6)));
    },
  };
}
