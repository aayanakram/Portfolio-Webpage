/* How each object is shown: which way it is turned to begin with, whether it comes apart, and whether its parts have names to point at. */
export type View = {
  /* The camera's place in radians: `turn` around the object, 0 being its front, and `tilt` down from straight above. */
  turn: number;
  tilt: number;
  apart?: boolean;
  /* The part under the pointer lights up and shows its name. */
  names?: boolean;
  /* The tags of the parts that do something when pressed. The mouse pointer shows it. */
  press?: string[];
  /* Turns this far to each side instead of all the way round, because what happens is on its front. */
  sway?: number;
  /* How far away it is seen from, against the distance at which it would fit whichever way it is turned. */
  away?: number;
};

const USUAL: View = { turn: 0.62, tilt: 1.16 };

const VIEWS: Record<string, View> = {
  tracking: { turn: 0.3, tilt: 1.24 },
  board: { turn: 0.5, tilt: 0.72, apart: true, names: true },
  drone: { turn: 0.62, tilt: 0.98, apart: true, names: true },
  /* Where it begins. After that it chooses its own view, in dress/car.ts. */
  car: { turn: -0.72, tilt: 1.3 },
  basketball: { turn: 0.3, tilt: 1.3 },
  mobile: { turn: -0.3, tilt: 1.24 },
  bionic: { turn: 0.12, tilt: 1.38 },
  macbook: { turn: -0.34, tilt: 1.24 },
  adder: { turn: 0.36, tilt: 0.7, apart: true },
  box: { turn: 0.62, tilt: 1.12 },
  webtest: { turn: 0.34, tilt: 1.32 },
  factory: { turn: 0.56, tilt: 1.02 },
  vacuum: { turn: 0.56, tilt: 1.12 },
  satellite: { turn: 0, tilt: 1.1, sway: 0.45 },
  remote: { turn: 0, tilt: 1.12, sway: 0.25, away: 0.76, press: ["button", "remote"] },
};

export const viewOf = (model: string): View => VIEWS[model] ?? USUAL;
