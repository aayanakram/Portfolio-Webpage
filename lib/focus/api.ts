import { history, zone } from "../../data/focus.ts";
import { finishedDays, summarize, type Fix, type FocusEvent, type SavedDay } from "./hours.ts";

/* Where the hours are kept: the saved days, the events that are not in them yet, and the owner's corrections. A write must be readable at once, or a close could miss the open before it. */
export type Store = {
  read(): Promise<{ saved: SavedDay[]; events: FocusEvent[]; fixes: Fix[] }>;
  add(event: FocusEvent): Promise<void>;
  save(days: SavedDay[]): Promise<void>;
  fix(fix: Fix): Promise<void>;
};

const json = (body: object, status = 200, headers = {}) => Response.json(body, { status, headers });

/* GET: day totals for the widget, never stored on the way, so that "live" is true. Without a store, those of the history alone. */
export async function answer(store: Store | null) {
  const { saved, events, fixes } = store ? await store.read() : { saved: [], events: [], fixes: [] };
  return json({ ...summarize(events, Date.now(), history, zone, saved, fixes), tracking: Boolean(store) }, 200, { "Cache-Control": "no-store" });
}

/* Every night: saves the total of each finished day. A night that was missed is made up for in the next one. */
export async function tabulate(store: Store) {
  const { saved, events } = await store.read();
  await store.save(finishedDays(events, Date.now(), history, zone, saved));
}

/*
 * POST {"event":"open"} or {"event":"close"}: sent by an iPhone automation when Latent opens and closes.
 * POST {"day":"2026-12-22","minutes":275}: a correction, sent by the page /hours.
 */
export async function record(request: Request, store: Store | null, key: string | undefined) {
  if (!key || !store) return json({ error: "FOCUS_KEY or FOCUS_DB is not set up" }, 503);
  if (!(await sameText(request.headers.get("authorization") || "", `Bearer ${key}`))) return json({ error: "wrong key" }, 401);
  const body = await request.json().catch(() => null);
  if (body?.day !== undefined) return correct(body, store);
  const kind = body?.event;
  if (kind !== "open" && kind !== "close") return json({ error: 'send {"event":"open"} or {"event":"close"}' }, 400);
  await store.add({ kind, at: Date.now() });
  return json({ ok: true, event: kind });
}

/* Makes a day's total what the owner says it is. */
async function correct({ day, minutes }: { day: unknown; minutes: unknown }, store: Store) {
  const { saved, events } = await store.read();
  const { today, days } = summarize(events, Date.now(), history, zone, saved);
  if (!isDay(day) || day < (history.firstDay ?? day) || day > today) return json({ error: `send a day from ${history.firstDay} to ${today}` }, 400);
  if (!Number.isInteger(minutes) || Number(minutes) < 0 || Number(minutes) > 1440) return json({ error: "send the minutes, 0 to 1440" }, 400);
  await store.fix({ day, delta: Number(minutes) - (days[day]?.min ?? 0) });
  return json({ ok: true, day, minutes });
}

function isDay(day: unknown): day is string {
  if (typeof day !== "string" || !/^\d{4}-\d\d-\d\d$/.test(day)) return false;
  const time = Date.parse(day);
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(day);
}

/* Compares digests, so that the response time says nothing about how much of the key was right. */
async function sameText(a: string, b: string) {
  const [x, y] = await Promise.all([a, b].map(async (s) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))));
  return x.reduce((diff, v, i) => diff | (v ^ y[i]), 0) === 0;
}
