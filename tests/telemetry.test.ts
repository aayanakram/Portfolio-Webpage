import assert from "node:assert/strict";
import { test } from "node:test";
import { decode, encode, messageOf, MESSAGES } from "../lib/telemetry/can.ts";
import { drive, type Sample } from "../lib/telemetry/car.ts";
import { SIGNALS } from "../lib/telemetry/logger.ts";

function run(seed: number, seconds: number) {
  const car = drive(seed);
  const readings: Sample[] = [];
  for (let t = 0; t < seconds; t += 0.05) {
    car.step(0.025);
    car.step(0.025);
    readings.push(car.read());
  }
  return readings;
}

test("the simulated car drives, keeps its distance, and stays inside the plots", () => {
  for (const seed of [1, 7, 42]) {
    const readings = run(seed, 300);
    assert.ok(Math.min(...readings.map(({ gap }) => gap)) > 4, "never close to the car ahead");
    assert.ok(Math.max(...readings.map(({ speed }) => speed)) > 40, "it drives");
    for (const { key, beside, ticks } of SIGNALS)
      for (const id of beside ? [key, beside.key] : [key]) assert.ok(readings.every((one) => one[id] >= ticks[0] && one[id] <= ticks[ticks.length - 1]), id);
  }
});

test("at a steady speed the torque is what air and tyres take, shared 40 to 60", () => {
  const steady = run(7, 600).filter(({ speed, target, accelerator, brake }, i, all) => i > 20 && Math.abs(speed - target) < 0.3 && Math.abs(speed - all[i - 20].speed) < 0.02 && accelerator > 0 && brake < 0.01);
  assert.ok(steady.length > 50);
  const mean = (of: (one: Sample) => number) => steady.reduce((sum, one) => sum + of(one), 0) / steady.length;
  const force = mean(({ speed }) => 0.5 * 1.2 * 0.28 * 2.3 * (speed / 3.6) ** 2 + 0.011 * 1850 * 9.81);
  const [front, rear] = [mean((one) => one.front), mean((one) => one.rear)];
  assert.ok(Math.abs(2 * (front + rear) - force * 0.34) < 12, `${front} ${rear} ${force * 0.34}`);
  assert.ok(rear > front);
});

test("a value goes into its CAN frame low byte first, and comes out again", () => {
  const sample = { ...run(1, 1)[0], speed: 48.52, front: -50, gap: 700 };
  const ego = messageOf("speed");
  assert.equal(ego.id, 0x0c0);
  assert.deepEqual(encode(ego, sample).slice(0, 2), [0xf4, 0x12]);
  assert.equal(decode(ego, "speed", encode(ego, sample)).raw, 4852);

  const drive = messageOf("front");
  const torque = decode(drive, "front", encode(drive, sample));
  assert.deepEqual([torque.bits, torque.raw, torque.value], [0xfe0c, -500, -50]);

  const track = messageOf("gap");
  assert.deepEqual(encode(track, sample).slice(2, 4), [0xff, 0xff], "more than 16 bits can hold");
});

test("every signal of a drive survives its frame", () => {
  for (const sample of run(42, 120))
    for (const message of MESSAGES) {
      const bytes = encode(message, sample);
      assert.equal(bytes.length, message.fields.length * 2);
      for (const { key, factor } of message.fields) assert.ok(Math.abs(decode(message, key, bytes).value - sample[key]) <= factor / 2 + 1e-9, key);
    }
});
