/*
 * The opening, as one number that the page's scroll position gives: 0 is the
 * bare ring, 1 and 2 are the particles gathering speed, and 3 is after the
 * collision, with the five main entries in their places.
 */
export const OPENING_STEPS = 3;

/* The moment of the collision. */
export const IMPACT = 2.3;
/* From here on the page counts as open: the header and the words come in. */
export const OPEN = 2.62;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

export type Opening = {
  /* 0 at rest to 1 at the collision: how many particles there are and how fast they go. */
  energy: number;
  /* 0 before the collision to 1 when every object has taken shape. */
  form: number;
  /* 0 for the bare ring in the middle of the screen to 1 for the ring that joins the five entries. */
  spread: number;
};

export function openingAt(place: number): Opening {
  const energy = place <= 2 ? 0.35 * place : 0.7 + 0.3 * smooth(2, IMPACT, place);
  return { energy: clamp(energy), form: clamp((place - IMPACT) / (OPENING_STEPS - IMPACT - 0.02)), spread: smooth(IMPACT, 2.86, place) };
}

/* The share of all particles that are in the beam. They multiply rather than add up. */
export const crowd = (energy: number) => (energy <= 0 ? 0 : clamp(0.004 * Math.exp(energy * 5.55)));

/* Laps a second. */
export const lapSpeed = (energy: number) => (energy <= 0 ? 0 : 0.03 + 0.95 * energy ** 2.6);
