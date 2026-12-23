/*
 * Focus hours from the times at which the Latent app was opened and closed.
 * Latent has no public API, so this is time with the app open: close to
 * Latent's own number, not identical.
 */

export type FocusEvent = { kind: "open" | "close"; at: number };

/* Hours from before tracking began. Events up to `through` are left out, so that nothing counts twice. Days are "YYYY-MM-DD", times are minutes. */
export type History = { through: number; firstDay: string | null; totalMin: number; longestMin: number; days: Record<string, number> };

export type Hours = {
  today: string;
  updated: string | null;
  totalMin: number;
  dailyAvgMin: number;
  longestMin: number;
  days: Record<string, { min: number; level: number }>;
};

type Session = { start: number; end: number; active: number };

const MINUTE = 60000;
const BREAK = 15 * MINUTE; // Latent keeps a paused session waiting this long, so a shorter gap is the same session
const SHORTEST = 30 * MINUTE; // only sessions longer than this count
const LONGEST = 12 * 60 * MINUTE; // a longer stretch means a close was missed

const level = (min: number) => (min >= 180 ? 4 : min >= 90 ? 3 : min >= 25 ? 2 : min > 0 ? 1 : 0);

function sessionsFrom(events: FocusEvent[], through: number) {
  const sessions: Session[] = [];
  let open: number | null = null;
  for (const e of [...events].sort((a, b) => a.at - b.at)) {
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
  return sessions.filter((s) => s.active > SHORTEST);
}

/* Day totals only. The times of sessions never leave this function: they would give away a routine. */
export function summarize(events: FocusEvent[], now: number, history: History, zone: string): Hours {
  const format = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" });
  const dayOf = (ms: number) => format.format(ms);
  const sessions = sessionsFrom(events, history.through);

  const minutes = { ...history.days }, tracked: Record<string, number> = {};
  for (const s of sessions) tracked[dayOf(s.start)] = (tracked[dayOf(s.start)] || 0) + s.active;
  for (const [day, ms] of Object.entries(tracked)) minutes[day] = (minutes[day] || 0) + Math.round(ms / MINUTE);

  const today = dayOf(now);
  const totalMin = history.totalMin + Math.round(sessions.reduce((t, s) => t + s.active, 0) / MINUTE);
  const firstDay = history.firstDay || (sessions.length ? dayOf(sessions[0].start) : today);
  const elapsed = Math.max(1, Math.round((Date.parse(today) - Date.parse(firstDay)) / 86400000) + 1);
  const lastSeen = events.reduce((t, e) => Math.max(t, e.at), history.through);
  return {
    today,
    updated: lastSeen ? dayOf(lastSeen) : null,
    totalMin,
    dailyAvgMin: Math.round(totalMin / elapsed), // every day since the first one, rest days included, as Latent does
    longestMin: sessions.reduce((t, s) => Math.max(t, Math.round(s.active / MINUTE)), history.longestMin),
    days: Object.fromEntries(Object.entries(minutes).map(([day, min]) => [day, { min, level: level(min) }])),
  };
}
