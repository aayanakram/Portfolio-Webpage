import type { Mesh } from "three";
import type { ObjectModel, Part } from "../model.ts";
import { adder } from "./adder.ts";
import { basketball } from "./basketball.ts";
import { bionic } from "./bionic.ts";
import { board } from "./board.ts";
import { box } from "./box.ts";
import { car } from "./car.ts";
import { drone } from "./drone.ts";
import { factory } from "./factory.ts";
import { macbook } from "./macbook.ts";
import { mobile } from "./mobile.ts";
import { motor } from "./motor.ts";
import { remote } from "./remote.ts";
import { satellite } from "./satellite.ts";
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
  /* The disc on the canvas that the object is drawn in, in its own pixels from the bottom left. Without it, the whole canvas. */
  port?: { x: number; y: number; radius: number };
};

/* Where an object that chooses its own view wants to be seen from. */
export type Shot = {
  turn: number;
  tilt: number;
  /* 0 frames the object as usual, 1 looks from `distance` at `target`. Both are in units of the object's radius. */
  wide: number;
  distance: number;
  target: [number, number, number];
};

export type Dress = {
  /* Settles once something that the object fetched by itself is there, with shaders of its own to make ready. */
  ready?: Promise<unknown>;
  tick(time: number, dt: number, scene: Scene): void;
  /* A part was clicked, tapped, or pressed with the keyboard (then without a mesh). True if that did something. */
  press?(part: Part, mesh: Mesh | null): boolean;
  /* The object has just been opened in the window. */
  greet?(): void;
  /* The object comes into view, and begins from the start. */
  enter?(): void;
  shot?(calm: boolean): Shot;
};

/* Wires, lights and motion that are not part of the exported model. */
const dressers: Record<string, (model: ObjectModel) => Dress> = {
  adder,
  basketball,
  bionic,
  board,
  box,
  car,
  drone,
  factory,
  macbook,
  mobile,
  motor,
  remote,
  satellite,
  station,
  tracking,
  vacuum,
  webtest,
};

const still: Dress = { tick() {} };

export const dressFor = (model: ObjectModel): Dress => dressers[model.id]?.(model) ?? still;
