import { history } from "../data/focus.ts";
import { answer, record, tabulate, type Store } from "../lib/focus/api.ts";
import { basis, type Fix, type FocusEvent, type SavedDay } from "../lib/focus/hours.ts";

/* The site on Cloudflare: its pages are plain files, and only /api/, the front page and the nightly saving run this code (wrangler.jsonc). */

/* As much of Cloudflare's D1 database as is used here. A batch is one trip, and all of it happens or nothing. */
type Statement = { bind(...values: (string | number)[]): Statement };
export type Database = { prepare(sql: string): Statement; batch(statements: Statement[]): Promise<{ results: unknown[] }[]> };

export type Env = { ASSETS: { fetch(request: Request): Promise<Response> }; FOCUS_DB?: Database; FOCUS_KEY?: string };

const TABLES = [
  "CREATE TABLE IF NOT EXISTS focus_events (at INTEGER NOT NULL, kind TEXT NOT NULL)",
  "CREATE INDEX IF NOT EXISTS focus_events_at ON focus_events (at)",
  "CREATE TABLE IF NOT EXISTS focus_days (day TEXT PRIMARY KEY, minutes INTEGER NOT NULL, longest INTEGER NOT NULL, basis TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS focus_fixes (day TEXT PRIMARY KEY, delta INTEGER NOT NULL)",
];
/* A day more than the last saved one, which is worked out again: a session may have begun the evening before. */
const RECENT = `SELECT kind, at FROM focus_events
  WHERE at >= COALESCE((SELECT unixepoch(MAX(day)) * 1000 - 86400000 FROM focus_days WHERE basis = ?), 0) ORDER BY at`;

function focusStore(db: Database): Store {
  const now = basis(history);
  const run = async (...statements: Statement[]) => (await db.batch([...TABLES.map((sql) => db.prepare(sql)), ...statements])).slice(TABLES.length);
  return {
    async read() {
      const [saved, events, fixes] = await run(
        db.prepare("SELECT day, minutes, longest FROM focus_days WHERE basis = ? ORDER BY day").bind(now),
        db.prepare(RECENT).bind(now),
        db.prepare("SELECT day, delta FROM focus_fixes"),
      );
      return { saved: saved.results as SavedDay[], events: events.results as FocusEvent[], fixes: fixes.results as Fix[] };
    },
    async add({ kind, at }) {
      await run(db.prepare("INSERT INTO focus_events (kind, at) VALUES (?, ?)").bind(kind, at));
    },
    async fix({ day, delta }) {
      await run(db.prepare("INSERT OR REPLACE INTO focus_fixes (day, delta) VALUES (?, ?)").bind(day, delta));
    },
    async save(days) {
      await run(...days.map(({ day, minutes, longest }) => db.prepare("INSERT OR REPLACE INTO focus_days (day, minutes, longest, basis) VALUES (?, ?, ?, ?)").bind(day, minutes, longest, now)));
    },
  };
}

const worker = {
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url);
    /* city.aayan.ca opens on the city. Everything else is the same on both addresses. */
    if (url.pathname === "/" && url.hostname.startsWith("city.")) return env.ASSETS.fetch(new Request(new URL("/city", url), request));
    if (url.pathname !== "/api/focus") return env.ASSETS.fetch(request);
    const store = env.FOCUS_DB ? focusStore(env.FOCUS_DB) : null;
    if (request.method === "GET") return answer(store);
    if (request.method === "POST") return record(request, store, env.FOCUS_KEY);
    return new Response(null, { status: 405, headers: { Allow: "GET, POST" } });
  },
  async scheduled(_: unknown, env: Env) {
    if (env.FOCUS_DB) await tabulate(focusStore(env.FOCUS_DB));
  },
};

export default worker;
