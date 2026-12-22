import type { Mesh } from "three";
import type { ObjectModel, Part } from "../model.ts";
import { accelerator } from "./accelerator.ts";
import { adder } from "./adder.ts";
import { board } from "./board.ts";
import { camera } from "./camera.ts";
import { car } from "./car.ts";
import { drone } from "./drone.ts";
import { esp } from "./esp.ts";
import { motor } from "./motor.ts";
import { phone } from "./phone.ts";
import { rack } from "./rack.ts";
import { radar } from "./radar.ts";
import { robot } from "./robot.ts";
import { satellite } from "./satellite.ts";
import { station } from "./station.ts";
import { tracker } from "./tracker.ts";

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
};

/* Wires, lights and motion that are not part of the exported model. */
const dressers: Record<string, (model: ObjectModel) => Dress> = {
  accelerator,
  adder,
  board,
  camera,
  car,
  drone,
  esp,
  motor,
  phone,
  rack,
  radar,
  robot,
  satellite,
  station,
  tracker,
};

export const dressFor = (model: ObjectModel): Dress => dressers[model.id](model);
