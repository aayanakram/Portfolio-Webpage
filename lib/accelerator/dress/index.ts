import type { ObjectModel } from "../model.ts";
import { drone } from "./drone.ts";

/* What the moving details need to know on each frame. */
export type Scene = {
  /* 0 assembled, 1 fully apart. */
  explode: number;
  /* 0 hidden, 1 solid. */
  reveal: number;
  /* The visitor asked for reduced motion, so show a still working state. */
  calm: boolean;
};
export type Dress = (time: number, dt: number, scene: Scene) => void;

/* Wires, lights and motion that are not part of the exported model. */
const dressers: Record<string, (model: ObjectModel) => Dress> = { drone };

export const dressFor = (model: ObjectModel): Dress => dressers[model.id]?.(model) ?? (() => {});
