import { answer, record, type Store } from "../lib/focus/api.ts";
import type { FocusEvent } from "../lib/focus/hours.ts";

/* The site on Cloudflare: its pages are plain files, and only /api/ runs this code (wrangler.jsonc). */

/* As much of Cloudflare's D1 database as is used here. */
type Statement = { bind(...values: (string | number)[]): Statement; run(): Promise<unknown>; all<T>(): Promise<{ results: T[] }> };
export type Database = { prepare(sql: string): Statement };

export type Env = { ASSETS: { fetch(request: Request): Promise<Response> }; FOCUS_DB?: Database; FOCUS_KEY?: string };

const events = (db: Database): Store => {
  const ready = () => db.prepare("CREATE TABLE IF NOT EXISTS focus_events (at INTEGER NOT NULL, kind TEXT NOT NULL)").run();
  return {
    async all() {
      await ready();
      return (await db.prepare("SELECT kind, at FROM focus_events ORDER BY at").all<FocusEvent>()).results;
    },
    async add({ kind, at }) {
      await ready();
      await db.prepare("INSERT INTO focus_events (kind, at) VALUES (?, ?)").bind(kind, at).run();
    },
  };
};

const worker = {
  async fetch(request: Request, env: Env) {
    if (new URL(request.url).pathname !== "/api/focus") return env.ASSETS.fetch(request);
    const store = env.FOCUS_DB ? events(env.FOCUS_DB) : null;
    if (request.method === "GET") return answer(store);
    if (request.method === "POST") return record(request, store, env.FOCUS_KEY);
    return new Response(null, { status: 405, headers: { Allow: "GET, POST" } });
  },
};

export default worker;
