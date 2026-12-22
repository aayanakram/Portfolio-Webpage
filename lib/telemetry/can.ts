import type { Sample } from "./car.ts";

/*
 * The CAN frames that the Python telemetry logger reads, as in its
 * signals.yaml: every number is 16 bits, low byte first, and the numbers of a
 * message follow each other. Ids and factors are the example values of that
 * file, not those of a real vehicle.
 */

export type Key = Exclude<keyof Sample, "time">;
type Field = { key: Key; factor: number; signed: boolean };
export type Message = { id: number; name: string; rate: number; fields: Field[] };

const message = (id: number, name: string, rate: number, signed: boolean, fields: [key: Key, factor: number][]): Message => ({
  id,
  name,
  rate,
  fields: fields.map(([key, factor]) => ({ key, factor, signed })),
});

export const MESSAGES = [
  message(0x0c0, "EGO_STATE", 100, false, [["speed", 0.01], ["accelerator", 0.01], ["brake", 0.01], ["target", 0.01]]),
  message(0x1a0, "FRONT_DRIVE", 50, true, [["front", 0.1], ["frontWheel", 0.1], ["frontMotor", 0.1]]),
  message(0x1a4, "REAR_DRIVE", 50, true, [["rear", 0.1], ["rearMotor", 0.1]]),
  message(0x310, "OBJECT_TRACK", 20, false, [["intersection", 0.02], ["gap", 0.01], ["gap2", 0.01]]),
];

export const messageOf = (key: Key) => MESSAGES.find(({ fields }) => fields.some((field) => field.key === key))!;

/* The bytes of a message. A value that 16 bits cannot hold becomes the nearest one that they can. */
export const encode = ({ fields }: Message, sample: Sample) =>
  fields.flatMap(({ key, factor, signed }) => {
    const low = signed ? -0x8000 : 0;
    const raw = Math.min(low + 0xffff, Math.max(low, Math.round(sample[key] / factor))) & 0xffff;
    return [raw & 0xff, raw >> 8];
  });

/* One number out of the bytes: where it starts, its 16 bits, the whole number that they stand for, and its value. */
export function decode({ fields }: Message, key: Key, bytes: number[]) {
  const index = fields.findIndex((field) => field.key === key);
  const { factor, signed } = fields[index];
  const bits = bytes[index * 2] | (bytes[index * 2 + 1] << 8);
  const raw = signed && bits > 0x7fff ? bits - 0x10000 : bits;
  return { start: index * 2, bits, raw, factor, signed, value: raw * factor };
}
