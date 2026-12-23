import { history, zone } from "../../data/focus.ts";
import { finishedDays, summarize, type FocusEvent, type SavedDay } from "./hours.ts";

/* Where the hours are kept: the saved days, and the events that are not in them yet. A write must be readable at once, or a close could miss the open before it. */
export type Store = {
  read(): Promise<{ saved: SavedDay[]; events: FocusEvent[] }>;
  add(event: FocusEvent): Promise<void>;
  save(days: SavedDay[]): Promise<void>;
};

const json = (body: object, status = 200, headers = {}) => Response.json(body, { status, headers });

/* GET: day totals for the widget, never stored on the way, so that "live" is true. Without a store, those of the history alone. */
export async function answer(store: Store | null) {
  const { saved, events } = store ? await store.read() : { saved: [], events: [] };
  return json({ ...summarize(events, Date.now(), history, zone, saved), tracking: Boolean(store) }, 200, { "Cache-Control": "no-store" });
}

/* Every night: saves the total of each finished day. A night that was missed is made up for in the next one. */
export async function tabulate(store: Store) {
  const { saved, events } = await store.read();
  await store.save(finishedDays(events, Date.now(), history, zone, saved));
}

/* POST {"event":"open"} or {"event":"close"}: sent by an iPhone automation when Latent opens and closes. */
export async function record(request: Request, store: Store | null, key: string | undefined) {
  if (!key || !store) return json({ error: "FOCUS_KEY or FOCUS_DB is not set up" }, 503);
  if (!(await sameText(request.headers.get("authorization") || "", `Bearer ${key}`))) return json({ error: "wrong key" }, 401);
  const body = await request.json().catch(() => null);
  const kind = body?.event;
  if (kind !== "open" && kind !== "close") return json({ error: 'send {"event":"open"} or {"event":"close"}' }, 400);
  await store.add({ kind, at: Date.now() });
  return json({ ok: true, event: kind });
}

/* Compares digests, so that the response time says nothing about how much of the key was right. */
async function sameText(a: string, b: string) {
  const [x, y] = await Promise.all([a, b].map(async (s) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))));
  return x.reduce((diff, v, i) => diff | (v ^ y[i]), 0) === 0;
}
