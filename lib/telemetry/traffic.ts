import { randomSource } from "../droneSim.js";

/*
 * The made-up traffic of the logger's Sensors tab (telemetry/birdseye.py), with
 * the car's sensors and a tracker that numbers what they see. In metres from
 * the car: x ahead, y to the left. It is not the road of the car in car.ts, in
 * the logger as here.
 */

const rad = (degrees: number) => (degrees * Math.PI) / 180;
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

export type Sensor = { id: "radar" | "camera" | "side"; name: string; x: number; y: number; yaw: number; view: number; reach: number };
export const SENSORS: Sensor[] = [
  { id: "radar", name: "Front radar", x: 3.7, y: 0, yaw: 0, view: rad(20), reach: 100 },
  { id: "camera", name: "Camera", x: 1.9, y: 0, yaw: 0, view: rad(38), reach: 75 },
  { id: "side", name: "Side radars", x: 2, y: 0.9, yaw: rad(90), view: rad(120), reach: 30 },
  { id: "side", name: "Side radars", x: 2, y: -0.9, yaw: rad(-90), view: rad(120), reach: 30 },
];

export const CAR = { length: 4.7, width: 1.8 };
export const LANE = 3.6;
const LANES = [LANE, 0, -LANE];
const CRUISE = 27;
/* Length, width, and how often one comes by. */
const KINDS = { Car: [4.7, 1.8, 0.72], Truck: [8.2, 2.5, 0.18], Motorcycle: [2.2, 0.8, 0.1] } as const;
type Kind = keyof typeof KINDS;

type Vehicle = {
  kind: Kind;
  length: number;
  width: number;
  x: number;
  y: number;
  lane: number;
  v: number;
  /* The speed it would like. */
  pace: number;
  change: number;
  /* Seconds for which a sensor has seen it, and since one last did. */
  seen: number;
  lost: number;
  id: number | null;
  /* How far off the tracker is. */
  off: [number, number];
};

export type Track = { id: number; kind: Kind; x: number; y: number; length: number; width: number; speed: number; closing: number; heading: number };
export type Hit = { sensor: Sensor["id"]; x: number; y: number };
export type Scene = { speed: number; tracks: Track[]; hits: Hit[] };

const sees = ({ x, y, yaw, view, reach }: Sensor, to: { x: number; y: number }) => {
  const off = Math.atan2(to.y - y, to.x - x) - yaw;
  return Math.hypot(to.x - x, to.y - y) <= reach && Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) <= view / 2;
};

/* The nearest one straight ahead in the car's own lane. */
export const ahead = (tracks: Track[]) => tracks.filter(({ x, y }) => x > 0 && Math.abs(y) < 1.6).sort((a, b) => a.x - b.x)[0];
/* From bumper to bumper. */
export const gapTo = ({ x, length }: Track) => Math.max(0, x - (length + CAR.length) / 2);

export function traffic(seed: number) {
  const { uniform, gaussian } = randomSource(seed) as { uniform(): number; gaussian(): number };
  const between = (low: number, high: number) => low + uniform() * (high - low);
  const noise = (size: number) => gaussian() * size;
  let speed = CRUISE;
  let numbers = 1;

  const enter = (x: number): Vehicle => {
    const pick = uniform();
    const kind: Kind = pick < 0.72 ? "Car" : pick < 0.9 ? "Truck" : "Motorcycle";
    const [length, width] = KINDS[kind];
    const lane = LANES[Math.floor(uniform() * 3)];
    /* Traffic ahead is a little slower and traffic behind a little faster, so that it flows past. */
    const v = speed + (x > 0 ? between(-5, -1) : between(1.5, 6)) - (kind === "Truck" ? 1.5 : 0);
    return { kind, length, width, x, y: lane, lane, v, pace: v, change: between(6, 20), seen: 0, lost: 9, id: null, off: [0, 0] };
  };
  const vehicles = [-45, -22, 14, 38, 62, 85, 110].map(enter);

  /* Whether there is room to move into a lane, and more of it the faster a gap is closing. */
  const free = (one: Vehicle, lane: number) =>
    [...vehicles, { x: 0, y: 0, lane: 0, v: speed }].every((other) => {
      if (other === one || (Math.abs(other.lane - lane) > 1 && Math.abs(other.y - lane) > 2.6)) return true;
      const apart = other.x - one.x;
      const closing = apart > 0 ? one.v - other.v : other.v - one.v;
      return Math.abs(apart) >= 14 + 3 * Math.max(0, closing);
    });

  const hit = (sensor: Sensor, { x, y, length, width }: Vehicle): Hit =>
    sensor.id === "camera"
      ? { sensor: "camera", x: x - length / 2 + noise(0.03 * Math.hypot(x, y)), y: y + noise(0.15) }
      : { sensor: sensor.id, x: clamp(sensor.x, x - length / 2, x + length / 2) + noise(0.3), y: clamp(sensor.y, y - width / 2, y + width / 2) + noise(0.35) };

  return (dt: number): Scene => {
    /* The car keeps its distance from the one ahead of it, like cruise control. */
    const lead = vehicles.filter(({ x, y }) => x > 0 && x < 70 && Math.abs(y) < 2).sort((a, b) => a.x - b.x)[0];
    let push = (CRUISE - speed) * 0.5;
    if (lead) push = Math.min(push, 0.25 * (lead.x - (lead.length + CAR.length) / 2 - 1.2 * speed) + 0.9 * (lead.v - speed));
    speed = Math.max(5, speed + clamp(push, -5, 1.5) * dt);

    for (const one of vehicles) {
      let [gap, before] = [Infinity, 0];
      for (const other of [...vehicles, { x: 0, y: 0, v: speed, length: CAR.length }]) {
        if (other === one || Math.abs(other.y - one.y) > 2.4 || other.x <= one.x) continue;
        const room = Math.max(0, other.x - one.x - (other.length + one.length) / 2);
        if (room < gap) [gap, before] = [room, other.v];
      }
      const wanted = gap < 30 ? Math.min(one.pace, before + (gap - 10) * 0.3) : one.pace;
      one.v = Math.max(0, one.v + clamp((wanted - one.v) / 0.8, -5, 2) * dt);
      one.x += (one.v - speed) * dt;
      one.change -= dt;
      if (one.change <= 0) {
        one.change = between(8, 25);
        const beside = LANES.filter((lane) => Math.abs(Math.abs(lane - one.lane) - LANE) < 0.1);
        const lane = beside[Math.floor(uniform() * beside.length)];
        if (free(one, lane)) one.lane = lane;
      }
      one.y += clamp((one.lane - one.y) / 0.9, -1, 1) * dt;
    }

    /* What leaves at one end comes back in at the other, as another one. */
    vehicles.forEach(({ x }, i) => {
      if (x <= 135 && x >= -65) return;
      const next = enter(x > 0 ? -62 : 130);
      if (vehicles.every((other, k) => k === i || (Math.abs(other.lane - next.lane) > 1 && Math.abs(other.y - next.lane) > 2.6) || Math.abs(other.x - next.x) > 20)) vehicles[i] = next;
    });

    const tracks: Track[] = [];
    const hits: Hit[] = [];
    for (const one of vehicles) {
      const by = SENSORS.filter((sensor) => sees(sensor, one));
      if (by.length) {
        one.seen += dt;
        one.lost = 0;
      } else {
        one.lost += dt;
        /* Long enough to cross from one sensor's view to the next. */
        if (one.lost > 3) Object.assign(one, { seen: 0, id: null });
      }
      for (const sensor of by) if (uniform() < 0.9) hits.push(hit(sensor, one));
      if (one.seen <= 0.3) continue;
      one.id ??= numbers++;
      one.off = [one.off[0] + (noise(0.25) - one.off[0]) * dt * 2, one.off[1] + (noise(0.12) - one.off[1]) * dt * 2];
      const across = Math.abs(one.lane - one.y) > 0.05 ? (one.lane - one.y) / 0.9 : 0;
      tracks.push({ id: one.id, kind: one.kind, x: one.x + one.off[0], y: one.y + one.off[1], length: one.length, width: one.width, speed: one.v, closing: speed - one.v, heading: Math.atan2(across, Math.max(one.v, 1)) });
    }
    /* Now and then the radar sees something that is not there. */
    if (uniform() < 0.6 * dt) hits.push({ sensor: "radar", x: between(10, 90), y: between(-7, 7) });
    return { speed, tracks, hits };
  };
}
