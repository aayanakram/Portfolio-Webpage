import type { History } from "../lib/focus/hours.ts";

/* The Latent profile on the focus panel. The photo is square, at least 204 x 204 pixels, in public/. */
export type Profile = { handle: string; invite: string; photo: string };

/* Until this is filled in, Simple view has no link to the panel. */
export const profile: Profile | null = null;

export const zone = "America/Toronto";

/* From Latent's stats screen on the day that tracking begins. Without one it stays empty: never put an invented number here. */
export const history: History = { through: 0, firstDay: null, totalMin: 0, longestMin: 0, days: {} };
