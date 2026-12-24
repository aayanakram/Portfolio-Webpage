/*
 * Focus hours from the times at which the Latent app was opened and closed.
 * Latent has no public API, so this is time with the app open: close to
 * Latent's own number, not identical.
 */

export type FocusEvent = { kind: "open" | "close"; at: number };

/* Hours from before tracking began. Events up to `through` are left out, so that nothing counts twice. Days are "YYYY-MM-DD", times are minutes. */
export type History = { through: number; firstDay: string | null; totalMin: number; longestMin: number; days: Record<string, number> };

/* A finished day, as it is saved in the night after it. */
export type SavedDay = { day: string; minutes: number; longest: number };

/* A day that the owner has corrected: the minutes that it had at that time. What is counted after it still comes on top, under whatever rules count then. */
export type Fix = { day: string; minutes: number; at: number };
/* As corrections were kept at first: the minutes to add to what the rules of that time counted. The nightly saving makes a Fix of each. */
export type OldFix = { day: string; delta: number };

export type Hours = {
  today: string;
  live: boolean; // Latent is open right now
  totalMin: number;
  dailyAvgMin: number;
  longestMin: number;
  days: Record<string, { min: number; level: number }>;
};

type Session = { start: number; end: number; active: number };

const MINUTE = 60000;
const DAY = 1440 * MINUTE;
const BREAK = 15 * MINUTE; // the longest break that Latent allows: both sides of it are one session
const SHORTEST = 15 * MINUTE; // only sessions of at least this count, their breaks left out
const LONGEST = 12 * 60 * MINUTE; // a longer stretch means a close was missed
const LIVE = 6 * 60 * MINUTE; // open for this long without a close: too long to go on saying so

const level = (min: number) => (min >= 180 ? 4 : min >= 90 ? 3 : min >= 25 ? 2 : min > 0 ? 1 : 0);
const inOrder = (events: FocusEvent[]) => [...events].sort((a, b) => a.at - b.at);

/* Saved days are good only for the rules and the history that they were worked out with. */
export const basis = ({ through, totalMin }: History) => [through, totalMin, BREAK / MINUTE, SHORTEST / MINUTE, LONGEST / MINUTE].join("-");

function sessionsFrom(events: FocusEvent[], through: number) {
  const sessions: Session[] = [];
  let open: number | null = null;
  for (const e of inOrder(events)) {
    if (e.at <= through) continue;
    if (e.kind === "open") { open = e.at; continue; }
    if (open === null) continue;
    const start = open, active = e.at - start;
    open = null;
    if (active > LONGEST) continue;
    const last = sessions.at(-1);
    if (last && start - last.end <= BREAK) { last.end = e.at; last.active += active; }
    else sessions.push({ start, end: e.at, active });
  }
  return sessions.filter((s) => s.active >= SHORTEST);
}

function calendar(zone: string) {
  const format = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" });
  return (ms: number) => format.format(ms);
}

/*
 * Every day with its minutes and its longest session. The last saved day is worked out again, because a session may have run past the saving.
 * A corrected day is what the owner set, plus what has been counted since. Saved days before the last one already hold that, and their events
 * are no longer read: such a day changes only if it was corrected after nothing of it could still be open.
 */
function count(events: FocusEvent[], history: History, zone: string, saved: SavedDay[], fixes: (Fix | OldFix)[] = []) {
  const dayOf = calendar(zone), from = saved.at(-1)?.day ?? "";
  const days: Record<string, { min: number; longest: number }> = {};
  const trackedBy = (list: FocusEvent[]) => {
    const tracked: Record<string, number[]> = {};
    for (const s of sessionsFrom(list, history.through)) (tracked[dayOf(s.start)] ??= []).push(s.active);
    return tracked;
  };
  const minutes = (times: number[] = []) => Math.round(times.reduce((a, b) => a + b, 0) / MINUTE);
  const tracked = trackedBy(events), finished = new Set(saved.filter(({ day }) => day < from).map(({ day }) => day));
  for (const [day, min] of Object.entries(history.days)) days[day] = { min, longest: 0 };
  for (const { day, minutes, longest } of saved) days[day] = { min: minutes, longest };
  for (const [day, times] of Object.entries(tracked)) {
    if (day < from) continue;
    days[day] = { min: (history.days[day] ?? 0) + minutes(times), longest: Math.round(Math.max(...times) / MINUTE) };
  }
  for (const fix of fixes) {
    const { day } = fix, { min, longest } = days[day] ?? { min: 0, longest: 0 };
    let fixed = min;
    if ("delta" in fix) fixed = min + fix.delta;
    else if (!finished.has(day)) fixed = fix.minutes + minutes(tracked[day]) - minutes(trackedBy(events.filter((e) => e.at <= fix.at))[day]);
    else if (dayOf(fix.at - LONGEST - BREAK) > day) fixed = fix.minutes;
    fixed = Math.max(0, fixed);
    days[day] = { min: fixed, longest: Math.min(longest, fixed) };
  }
  return days;
}

/* Day totals, and whether Latent is open now. The times of sessions never leave this file: they would give away a routine. */
export function summarize(events: FocusEvent[], now: number, history: History, zone: string, saved: SavedDay[] = [], fixes: (Fix | OldFix)[] = []): Hours {
  const counted = count(events, history, zone, saved, fixes);
  const days = Object.entries(counted).filter(([, { min }]) => min > 0).sort(([a], [b]) => (a < b ? -1 : 1));
  const today = calendar(zone)(now), last = inOrder(events).at(-1);
  const totalMin = Object.entries(counted).reduce((sum, [day, { min }]) => sum + min - (history.days[day] ?? 0), history.totalMin);
  const firstDay = history.firstDay ?? days[0]?.[0] ?? today;
  const elapsed = Math.max(1, Math.round((Date.parse(today) - Date.parse(firstDay)) / DAY) + 1);
  return {
    today,
    live: last?.kind === "open" && now - last.at < LIVE,
    totalMin,
    dailyAvgMin: Math.round(totalMin / elapsed), // every day since the first one, rest days included, as Latent does
    longestMin: days.reduce((most, [, { longest }]) => Math.max(most, longest), history.longestMin),
    days: Object.fromEntries(days.map(([day, { min }]) => [day, { min, level: level(min) }])),
  };
}

/* The days to save at night, corrections included: from the last saved one, or the first one tracked, up to yesterday. */
export function finishedDays(events: FocusEvent[], now: number, history: History, zone: string, saved: SavedDay[] = [], fixes: Fix[] = []): SavedDay[] {
  const days = count(events, history, zone, saved, fixes), dayOf = calendar(zone), today = dayOf(now), list: SavedDay[] = [];
  const first = saved.at(-1)?.day ?? dayOf(Math.max(history.through, events[0]?.at ?? 0) || now);
  for (let t = Date.parse(first); t < Date.parse(today); t += DAY) {
    const day = new Date(t).toISOString().slice(0, 10);
    list.push({ day, minutes: days[day]?.min ?? 0, longest: days[day]?.longest ?? 0 });
  }
  return list;
}
