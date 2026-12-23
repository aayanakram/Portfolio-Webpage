import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mock, test } from "node:test";
import worker, { type Database, type Env } from "../worker/index.ts";

/* Cloudflare's D1 is SQLite, so the real statements run here. */
function database(): Database {
  const db = new DatabaseSync(":memory:");
  return {
    prepare(sql) {
      const statement = (values: (string | number)[]) => ({
        bind: (...next: (string | number)[]) => statement(next),
        run: async () => db.prepare(sql).run(...values),
        all: async <T>() => ({ results: db.prepare(sql).all(...values) as T[] }),
      });
      return statement([]);
    },
  };
}

const page = { fetch: async () => new Response("a page") };
const call = (env: Env, method = "GET", body?: object, key = "k", path = "/api/focus") =>
  worker.fetch(new Request(`https://example.com${path}`, { method, headers: { authorization: `Bearer ${key}` }, body: body && JSON.stringify(body) }), env);

test("an hour with Latent open is stored and read back", async (t) => {
  t.after(() => mock.timers.reset());
  mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-01-05T10:00:00-05:00") });
  const env: Env = { ASSETS: page, FOCUS_DB: database(), FOCUS_KEY: "k" };
  const before = await (await call(env)).json();
  assert.equal(before.tracking, true);
  assert.deepEqual(await (await call(env, "POST", { event: "open" })).json(), { ok: true, event: "open" });
  mock.timers.tick(3600000);
  await call(env, "POST", { event: "close" });
  const after = await (await call(env)).json();
  assert.equal(after.days["2027-01-05"].min, 60);
  assert.equal(after.totalMin - before.totalMin, 60);
});
test("a wrong key stores nothing", async () => {
  const env: Env = { ASSETS: page, FOCUS_DB: database(), FOCUS_KEY: "k" };
  const refused = await call(env, "POST", { event: "open" }, "wrong");
  assert.deepEqual([refused.status, await refused.json()], [401, { error: "wrong key" }]);
  await call(env);
  assert.deepEqual((await env.FOCUS_DB!.prepare("SELECT * FROM focus_events").all()).results, []);
});
test("without a database or a key the hours still show and nothing is taken", async () => {
  assert.equal((await (await call({ ASSETS: page })).json()).tracking, false);
  assert.equal((await call({ ASSETS: page }, "POST", { event: "open" })).status, 503);
  assert.equal((await call({ ASSETS: page, FOCUS_DB: database() }, "POST", { event: "open" })).status, 503);
});
test("other methods are refused, other addresses get the site's files", async () => {
  const refused = await call({ ASSETS: page }, "DELETE");
  assert.deepEqual([refused.status, refused.headers.get("allow")], [405, "GET, POST"]);
  assert.equal(await (await call({ ASSETS: page }, "GET", undefined, "k", "/api/other")).text(), "a page");
});
