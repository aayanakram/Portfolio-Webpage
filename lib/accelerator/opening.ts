/*
 * The opening, as one number that goes up by itself: 0 is the bare ring. From
 * there it turns faster and faster and its line grows inwards, until the circle
 * is full and bursts from its centre. 3 is after that, with the first entry in
 * its place.
 */
export const OPENING_END = 3;

/* The moment at which the circle is full and bursts. */
export const IMPACT = 2.3;
/* From here on the page counts as open: the header and the words come in. */
export const OPEN = 2.62;

/* Seconds: the bare ring at rest, the ring gathering speed, and the collision with what comes out of it. */
const REST = 0.4;
const BUILD = 3.6;
const CRASH = 1.9;
/* While the first object is still loading, the ring goes on turning at this share of the way there, for up to this much longer. */
const WAIT_AT = 0.8;
const PATIENCE = 8;
/* Everything goes this much faster once the visitor has scrolled, tapped or pressed a key. */
const HURRY = 3;

export type Clock = { at: number; waited: number };

/* Moves the opening on by `dt` seconds. */
export function tick({ at, waited }: Clock, dt: number, loaded: boolean, hurried: boolean): Clock {
  const next = at + dt * (hurried ? HURRY : 1);
  const hold = REST + BUILD * WAIT_AT;
  if (at <= hold && next > hold && !loaded && waited < PATIENCE) return { at: hold, waited: waited + dt };
  return { at: next, waited };
}

export function placeAt(seconds: number) {
  const built = seconds - REST;
  if (built <= 0) return 0;
  return built <= BUILD ? (built / BUILD) * IMPACT : Math.min(OPENING_END, IMPACT + ((built - BUILD) / CRASH) * (OPENING_END - IMPACT));
}

/* How suddenly the line grows at the end. */
const GROWTH = 4.6;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

export type Opening = {
  /* 0 at rest to 1 at the collision: how many particles there are and how fast they go. */
  energy: number;
  /* How much of the circle its line covers, from 0 for the bare line to 1 for all of it. */
  fill: number;
  /* 0 for the line's own colour to 1 for the brightest there is. */
  heat: number;
  /* 0 before the collision to 1 when the first object has taken shape. */
  form: number;
  /* 0 for the bare ring in the middle of the screen to 1 for the ring beside the words. */
  spread: number;
};

export function openingAt(place: number): Opening {
  const energy = place <= 2 ? 0.35 * place : 0.7 + 0.3 * smooth(2, IMPACT, place);
  const form = clamp((place - IMPACT) / (OPENING_END - IMPACT - 0.02));
  /* Slowly at first and then faster and faster. The burst opens it again from the middle, as fast as its particles fly. */
  const fill = place <= IMPACT ? (Math.exp((GROWTH * place) / IMPACT) - 1) / (Math.exp(GROWTH) - 1) : clamp(1 - 1.2 * (1 - (1 - smooth(0, 0.5, form)) ** 2));
  return { energy: clamp(energy), fill, heat: fill ** 1.4, form, spread: smooth(IMPACT, 2.86, place) };
}

/* The share of all particles that are in the beam. They multiply rather than add up. */
export const crowd = (energy: number) => (energy <= 0 ? 0 : clamp(0.004 * Math.exp(energy * 5.55)));

/* Laps a second. */
export const lapSpeed = (energy: number) => (energy <= 0 ? 0 : 0.03 + 1.35 * energy ** 2.6);
