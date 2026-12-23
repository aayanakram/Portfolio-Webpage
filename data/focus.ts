import type { History } from "../lib/focus/hours.ts";

/* The Latent profile on the focus widget. The photo is square, at least 204 x 204 pixels, in public/. The invite link is where "Add me!" goes. */
export type Profile = { handle: string; photo: string; invite: string };

export const profile: Profile = { handle: "aayana", photo: "/focus-avatar.jpg", invite: "https://trylatent.co/i/SMMTU8" };

export const zone = "America/Toronto";

/* From Latent's own screens on the evening of 22 December 2026. The total is what the days add up to: Latent's rounding reads a minute less. */
export const history: History = {
  through: Date.parse("2026-12-22T20:15:00-05:00"),
  firstDay: "2026-12-16",
  totalMin: 1405,
  longestMin: 275,
  days: { "2026-12-16": 520, "2026-12-17": 116, "2026-12-18": 379, "2026-12-19": 115, "2026-12-22": 275 },
};
