import { randomSource } from "../droneSim.js";

/*
 * The simulated car that is built into the Python telemetry logger
 * (telemetry/vehicle_sim.py), so that the logger runs with no hardware. It
 * follows another car through intersections with the same formulas and numbers,
 * leaving out the signals that the page does not show. Metres, seconds and
 * newtons.
 */

const MASS = 1850;
const WHEEL = 0.34;
const LENGTH = 4.8;

/* Speeds in km/h, the distance to the car ahead in metres, and the pressure of the brake pedal in bar. */
export type Sample = { time: number; speed: number; target: number; gap: number; brake: number };

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/* A run from standstill. Each call moves it on by `dt` seconds. */
export function drive(seed: number) {
  const { uniform, gaussian } = randomSource(seed) as { uniform(): number; gaussian(): number };
  const between = (low: number, high: number) => low + uniform() * (high - low);

  let time = 0;
  /* The car: place along the road, speed and acceleration. */
  let [s, v, a] = [0, 0, 0];
  const lead = { s: 25, v: 0, target: 14, until: 0, stopping: false, stood: 0 };
  let intersection = 180;
  let brake = 0;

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

      /* Cruise control. */
      const gap = lead.s - s - LENGTH;
      const asked = clamp(0.25 * (gap - 5 - 1.1 * v) + 0.9 * (lead.v - v) + 0.3 * push, -5, 2.5);
      a += (asked - a) * Math.min(1, dt / 0.25);
      v = Math.max(0, v + a * dt);
      if (v === 0 && a < 0) a = 0;
      s += v * dt;
      if (s > intersection) intersection += between(250, 420);

      /* What the motors cannot slow down by themselves is left to the brakes. */
      const drag = 0.5 * 1.2 * 0.28 * 2.3 * v ** 2 + (v > 0.05 ? 0.011 * MASS * 9.81 : 0);
      const axles = (MASS * a + drag) * WHEEL;
      const motors = Math.max(-2400 * Math.min(1, v / 3), axles);
      let pressure = Math.max(0, -a - 0.6) * 18 + Math.max(0, motors - axles) / 60;
      if (v < 0.1 && lead.v < 0.1) pressure = Math.max(pressure, 25);
      brake = Math.max(0, brake + (pressure - brake) * Math.min(1, dt / 0.12));
    },

    read(): Sample {
      return { time, speed: v * 3.6, target: lead.target * 3.6, gap: Math.max(0, lead.s - s - LENGTH) + gaussian() * 0.05, brake };
    },
  };
}
