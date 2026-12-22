/*
 * The opening, as one number that goes up by itself: 0 is the bare ring, from
 * there the particles gather speed, and 3 is after the collision, with the
 * first entry in its place.
 */
export const OPENING_END = 3;

/* The moment of the collision. */
export const IMPACT = 2.3;
/* From here on the page counts as open: the header and the words come in. */
export const OPEN = 2.62;

/* Seconds: the bare ring at rest, the particles gathering speed, and the collision with what comes out of it. */
const REST = 0.4;
const BUILD = 3;
const CRASH = 1.9;
/* The particles go round for up to this much longer while the first object is still loading. */
const PATIENCE = 8;
/* Everything goes this much faster once the visitor has scrolled, tapped or pressed a key. */
const HURRY = 3;

export type Clock = { at: number; waited: number };

/* Moves the opening on by `dt` seconds. */
export function tick({ at, waited }: Clock, dt: number, loaded: boolean, hurried: boolean): Clock {
  const next = at + dt * (hurried ? HURRY : 1);
  const crash = REST + BUILD;
  if (at <= crash && next > crash && !loaded && waited < PATIENCE) return { at: crash, waited: waited + dt };
  return { at: next, waited };
}

export function placeAt(seconds: number) {
  const built = seconds - REST;
  if (built <= 0) return 0;
  return built <= BUILD ? (built / BUILD) * IMPACT : Math.min(OPENING_END, IMPACT + ((built - BUILD) / CRASH) * (OPENING_END - IMPACT));
}

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

export type Opening = {
  /* 0 at rest to 1 at the collision: how many particles there are and how fast they go. */
  energy: number;
  /* 0 before the collision to 1 when the first object has taken shape. */
  form: number;
  /* 0 for the bare ring in the middle of the screen to 1 for the ring beside the words. */
  spread: number;
};

export function openingAt(place: number): Opening {
  const energy = place <= 2 ? 0.35 * place : 0.7 + 0.3 * smooth(2, IMPACT, place);
  return { energy: clamp(energy), form: clamp((place - IMPACT) / (OPENING_END - IMPACT - 0.02)), spread: smooth(IMPACT, 2.86, place) };
}

/* The share of all particles that are in the beam. They multiply rather than add up. */
export const crowd = (energy: number) => (energy <= 0 ? 0 : clamp(0.004 * Math.exp(energy * 5.55)));

/* Laps a second. */
export const lapSpeed = (energy: number) => (energy <= 0 ? 0 : 0.03 + 0.95 * energy ** 2.6);
