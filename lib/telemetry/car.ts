import { randomSource } from "../droneSim.js";

/*
 * The simulated car that is built into the Python telemetry logger
 * (telemetry/vehicle_sim.py), so that the logger runs with no hardware. It
 * follows another car through intersections with the same formulas and numbers,
 * leaving out the few signals that never change. Metres, seconds and newtons.
 */

const MASS = 1850;
const WHEEL = 0.34;
/* The share of the motors' torque on the front axle. */
const FRONT = 0.4;
/* Between the car's side and the line of its lane when it is in the middle. */
const BESIDE = 0.9;
const AIR = 22;
const LENGTH = 4.8;

export type Signal = {
  key: string;
  name: string;
  unit: string;
  group: string;
  /* How many digits after the point. */
  digits: number;
};

const list = (group: string, rows: [key: string, name: string, unit: string, digits: number][]) =>
  rows.map(([key, name, unit, digits]): Signal => ({ key, name, unit, group, digits }));

/* As in signals.yaml. */
export const SIGNALS: Signal[] = [
  ...list("Vehicle", [
    ["speed", "Ego vehicle speed", "km/h", 1],
    ["target", "Target speed", "km/h", 1],
    ["set", "ACC set speed", "km/h", 1],
    ["odometer", "CACC odometer", "km", 2],
  ]),
  ...list("Driver inputs", [
    ["accelerator", "Accelerator pedal", "%", 1],
    ["brake", "Brake pedal pressure", "bar", 1],
  ]),
  ...list("Powertrain", [
    ["front", "Front wheel torque", "N·m", 0],
    ["rear", "Rear wheel torque", "N·m", 0],
  ]),
  ...list("Thermal", [
    ["frontWheel", "Front wheel temp", "°C", 1],
    ["frontMotor", "Front motor temp", "°C", 1],
    ["rearMotor", "Rear motor temp", "°C", 1],
    ["battery", "Battery temp", "°C", 1],
  ]),
  ...list("Perception", [
    ["gap", "Lead vehicle distance", "m", 1],
    ["gap2", "Lead vehicle 2 distance", "m", 1],
    ["left", "Distance to left line", "m", 2],
    ["right", "Distance to right line", "m", 2],
    ["intersection", "Distance to intersection", "m", 0],
  ]),
  ...list("Energy", [
    ["charge", "Battery state of charge", "%", 1],
    ["range", "Estimated range", "km", 0],
  ]),
];

export type Sample = Record<string, number>;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/* A run from standstill. Each call moves it on by `dt` seconds. */
export function drive(seed: number) {
  const { uniform, gaussian } = randomSource(seed) as { uniform(): number; gaussian(): number };
  const between = (low: number, high: number) => low + uniform() * (high - low);
  const noise = (size: number) => gaussian() * size;

  let time = 0;
  /* The car: place along the road, speed, acceleration, and place across its lane with left as positive. */
  let [s, v, a, y, vy] = [0, 0, 0, 0, 0];
  const lead = { s: 25, v: 0, target: 14, until: 0, stopping: false, stood: 0 };
  const second = { s: 60, v: 0 };
  let intersection = 180;
  let [frontWheel, rearMotor, battery] = [35, 40, 28];
  let [accelerator, brake, front, rear] = [0, 0, 0, 0];

  return {
    step(dt: number) {
      time += dt;

      /* The car ahead picks a new speed now and then, and stops where the light turns red. */
      lead.until -= dt;
      if (lead.until <= 0) {
        lead.target = [8, 11, 13.9, 16.7, 19.4, 22.2][Math.floor(uniform() * 6)];
        lead.until = between(6, 14);
      }
      const left = intersection - lead.s;
      if (!lead.stopping && left > 0 && left < 70 && uniform() < 0.2 * dt) lead.stopping = true;
      let target = lead.target;
      if (lead.stopping) {
        if (left > 4) target = Math.min(target, Math.sqrt(4 * (left - 4)));
        else {
          target = 0;
          lead.stood += dt;
          if (lead.stood > 5) Object.assign(lead, { stopping: false, stood: 0 });
        }
      }
      const push = clamp(0.8 * (target - lead.v), -4, 2);
      lead.v = Math.max(0, lead.v + push * dt);
      lead.s += lead.v * dt;

      /* The one ahead of that keeps a loose distance. */
      const wanted = 20 + 1.4 * lead.v + 10 * Math.sin(time / 9);
      const pace = clamp(lead.v + 0.15 * (wanted - (second.s - lead.s)), 0, 25);
      second.v = Math.max(0, second.v + clamp(0.6 * (pace - second.v), -3, 2) * dt);
      second.s = Math.max(second.s + second.v * dt, lead.s + 12);

      /* Cruise control. */
      const gap = lead.s - s - LENGTH;
      const asked = clamp(0.25 * (gap - 5 - 1.1 * v) + 0.9 * (lead.v - v) + 0.3 * push, -5, 2.5);
      a += (asked - a) * Math.min(1, dt / 0.25);
      v = Math.max(0, v + a * dt);
      if (v === 0 && a < 0) a = 0;
      s += v * dt;
      if (s > intersection) intersection += between(250, 420);

      /* Forces, and from them the torque of the motors, the brakes and the pedals. */
      const drag = 0.5 * 1.2 * 0.28 * 2.3 * v ** 2 + (v > 0.05 ? 0.011 * MASS * 9.81 : 0);
      const force = MASS * a + drag;
      const axles = force * WHEEL;
      const motors = Math.max(-2400 * Math.min(1, v / 3), axles);
      front = (motors * FRONT) / 2 + noise(4);
      rear = (motors * (1 - FRONT)) / 2 + noise(4);
      accelerator = force > 0 ? Math.min(100, force / 70) + Math.abs(noise(0.3)) : 0;
      let pressure = Math.max(0, -a - 0.6) * 18 + Math.max(0, motors - axles) / 60;
      if (v < 0.1 && lead.v < 0.1) pressure = Math.max(pressure, 25);
      brake = Math.max(0, brake + (pressure - brake) * Math.min(1, dt / 0.12));

      const power = (Math.abs(motors) * v) / WHEEL;
      rearMotor += (power * (1 - FRONT) * 2e-5 - (rearMotor - AIR) * 0.004) * dt;
      frontWheel += (brake * v * 6e-3 + power * FRONT * 0.6e-5 - (frontWheel - AIR) * 0.01) * dt;
      battery += (power * 1.5e-6 - (battery - AIR) * 0.0008) * dt;

      /* It wanders a little in its lane. */
      vy += (-1.2 * y - 1.6 * vy) * dt + noise(0.35) * Math.sqrt(dt) * Math.min(1, v / 5);
      y = clamp(y + vy * dt, -0.85, 0.85);
    },

    read(): Sample {
      const charge = Math.max(0, 82 - (s / 1000) * 0.45);
      return {
        time,
        speed: v * 3.6,
        target: lead.target * 3.6,
        set: Math.floor(time / 60) % 2 ? 60 : 50,
        odometer: s / 1000,
        accelerator,
        brake,
        front,
        rear,
        frontWheel,
        frontMotor: AIR + (rearMotor - AIR) * 0.8,
        rearMotor,
        battery,
        gap: Math.max(0, lead.s - s - LENGTH) + noise(0.05),
        gap2: Math.max(0, second.s - s - LENGTH) + noise(0.1),
        left: -Math.max(0, BESIDE - y + noise(0.01)),
        right: Math.max(0, BESIDE + y + noise(0.01)),
        intersection: Math.max(0, intersection - s),
        charge,
        range: charge * 4.1,
      };
    },
  };
}
