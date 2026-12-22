import type { Mesh } from "three";
import type { ObjectModel, Part } from "../model.ts";
import { adder } from "./adder.ts";
import { board } from "./board.ts";
import { box } from "./box.ts";
import { car } from "./car.ts";
import { drone } from "./drone.ts";
import { esp } from "./esp.ts";
import { factory } from "./factory.ts";
import { humanoid } from "./humanoid.ts";
import { macbook } from "./macbook.ts";
import { motor } from "./motor.ts";
import { station } from "./station.ts";
import { tracking } from "./tracking.ts";
import { vacuum } from "./vacuum.ts";
import { webtest } from "./webtest.ts";

/* What the moving details need to know on each frame. */
export type Scene = {
  /* 0 assembled, 1 fully apart. */
  explode: number;
  /* 0 hidden, 1 solid. */
  reveal: number;
  /* The visitor asked for reduced motion, so show a still working state. */
  calm: boolean;
};
export type Dress = {
  tick(time: number, dt: number, scene: Scene): void;
  /* A part was clicked, tapped, or pressed with the keyboard (then without a mesh). True if that did something. */
  press?(part: Part, mesh: Mesh | null): boolean;
  /* The object has just been opened in the window. */
  greet?(): void;
};

/* Wires, lights and motion that are not part of the exported model. The processor chip has none. */
const dressers: Record<string, (model: ObjectModel) => Dress> = {
  adder,
  board,
  box,
  car,
  drone,
  esp,
  factory,
  humanoid,
  macbook,
  motor,
  station,
  tracking,
  vacuum,
  webtest,
};

const still: Dress = { tick() {} };

export const dressFor = (model: ObjectModel): Dress => dressers[model.id]?.(model) ?? still;
