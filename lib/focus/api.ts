import { history, zone } from "../../data/focus.ts";
import { finishedDays, summarize, type Fix, type FocusEvent, type OldFix, type SavedDay } from "./hours.ts";

/* Where the hours are kept: the saved days, the events that are not in them yet, and the owner's corrections. A write must be readable at once, or a close could miss the open before it. */
export type Store = {
  read(): Promise<{ saved: SavedDay[]; events: FocusEvent[]; fixes: (Fix | OldFix)[] }>;
  add(event: FocusEvent): Promise<void>;
  save(days: SavedDay[]): Promise<void>;
  /* Replaces any earlier correction of that day. */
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
  const { saved, events, fixes } = await store.read();
  const now = Date.now();
  /* A correction that was kept as a difference becomes the minutes that it shows now, so that it no longer depends on the rules. */
  const shown = summarize(events, now, history, zone, saved, fixes).days;
  const set: Fix[] = [];
  for (const fix of fixes) {
    if (!("delta" in fix)) set.push(fix);
    else {
      set.push({ day: fix.day, minutes: shown[fix.day]?.min ?? 0, at: now });
      await store.fix(set.at(-1)!);
    }
  }
  await store.save(finishedDays(events, now, history, zone, saved, set));
}

/*
 * POST {"event":"open"} or {"event":"close"}: sent by an iPhone automation when Latent opens and closes.
 * POST {"day":"2026-12-22","minutes":275}: a correction, sent by the page /hours.
 */
export async function record(request: Request, store: Store | null, key: string | undefined) {
  if (!key || !store) return json({ error: "FOCUS_KEY or FOCUS_DB is not set up" }, 503);
  const now = Date.now(), who = network(request.headers.get("cf-connecting-ip") || "");
  const tries = guesses.get(who);
  const wait = tries && tries.count >= MOST ? tries.since + WAIT - now : 0;
  if (wait > 0 && wait <= WAIT) return json({ error: "too many wrong keys, wait" }, 429, { "Retry-After": String(Math.ceil(wait / 1000)) });
  if (!(await sameText(request.headers.get("authorization") || "", `Bearer ${key}`))) {
    const running = tries && now >= tries.since && now - tries.since < WAIT;
    if (guesses.size >= 5000) guesses.clear();
    guesses.set(who, running ? { since: tries.since, count: tries.count + 1 } : { since: now, count: 1 });
    return json({ error: "wrong key" }, 401);
  }
  const body = await request.json().catch(() => null);
  if (body?.day !== undefined) return correct(body, store);
  const kind = body?.event;
  if (kind !== "open" && kind !== "close") return json({ error: 'send {"event":"open"} or {"event":"close"}' }, 400);
  await store.add({ kind, at: Date.now() });
  return json({ ok: true, event: kind });
}

/*
 * Wrong keys by where they come from: after MOST of them, that address waits until WAIT has passed since its first one, right key or not.
 * Kept in memory, so every running copy of this code counts for itself. That makes guessing slow; it does not stop a flood of requests.
 */
const MOST = 10;
const WAIT = 10 * 60000;
const guesses = new Map<string, { since: number; count: number }>();

/* An IPv6 address stands for its network, its first half: the second half is the sender's to choose. */
function network(address: string) {
  if (!address.includes(":")) return address;
  const [head, tail = ""] = address.toLowerCase().split("::").map((side) => side.split(":").filter(Boolean));
  const groups = address.includes("::") ? [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill("0"), ...tail] : head;
  return groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, "")).join(":");
}

/* Makes a day's total what the owner says it is. */
async function correct({ day, minutes }: { day: unknown; minutes: unknown }, store: Store) {
  const now = Date.now();
  const { today } = summarize([], now, history, zone);
  if (!isDay(day) || day < (history.firstDay ?? day) || day > today) return json({ error: `send a day from ${history.firstDay} to ${today}` }, 400);
  if (!Number.isInteger(minutes) || Number(minutes) < 0 || Number(minutes) > 1440) return json({ error: "send the minutes, 0 to 1440" }, 400);
  await store.fix({ day, minutes: Number(minutes), at: now });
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
