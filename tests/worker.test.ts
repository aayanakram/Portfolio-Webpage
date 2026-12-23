import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mock, test } from "node:test";
import worker, { type Database, type Env } from "../worker/index.ts";

/* Cloudflare's D1 is SQLite, so the real statements run here. */
function database(): Database {
  const db = new DatabaseSync(":memory:");
  type Real = ReturnType<Database["prepare"]> & { all(): { results: never[] } };
  return {
    prepare(sql) {
      const statement = (values: (string | number)[]): Real => ({ bind: (...next) => statement(next), all: () => ({ results: db.prepare(sql).all(...values) as never[] }) });
      return statement([]);
    },
    batch: async (list) => list.map((one) => (one as Real).all()),
  };
}
const rows = async (env: Env, sql: string) => (await env.FOCUS_DB!.batch([env.FOCUS_DB!.prepare(sql)]))[0].results;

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
  assert.deepEqual([before.live, (await (await call(env)).json()).live], [false, true]);
  mock.timers.tick(3600000);
  await call(env, "POST", { event: "close" });
  const after = await (await call(env)).json();
  assert.equal(after.live, false);
  assert.equal(after.days["2027-01-05"].min, 60);
  assert.equal(after.totalMin - before.totalMin, 60);
});
test("each night saves the day before, and the hours stay the same without the old events", async (t) => {
  t.after(() => mock.timers.reset());
  mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-01-05T10:00:00-05:00") });
  const env: Env = { ASSETS: page, FOCUS_DB: database(), FOCUS_KEY: "k" };
  const go = (hours: number) => mock.timers.setTime(Date.now() + hours * 3600000);
  await call(env, "POST", { event: "open" });
  go(1);
  await call(env, "POST", { event: "close" });
  go(13); // 00:00 on 6 January
  await worker.scheduled(null, env);
  await worker.scheduled(null, env); // twice a night is no harm
  assert.deepEqual(await rows(env, "SELECT day, minutes, longest FROM focus_days").then((r) => r.map((x) => ({ ...(x as object) }))), [{ day: "2027-01-05", minutes: 60, longest: 60 }]);
  for (let night = 0; night < 4; night++) {
    go(24);
    await worker.scheduled(null, env);
  }
  const all = await (await call(env)).json();
  await rows(env, "DELETE FROM focus_events");
  const without = await (await call(env)).json();
  assert.deepEqual([without.days, without.totalMin], [all.days, all.totalMin]);
  assert.equal(all.days["2027-01-05"].min, 60);
});
test("days saved under other rules or another history are worked out again", async (t) => {
  t.after(() => mock.timers.reset());
  mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-01-05T10:00:00-05:00") });
  const env: Env = { ASSETS: page, FOCUS_DB: database(), FOCUS_KEY: "k" };
  await call(env, "POST", { event: "open" });
  mock.timers.tick(3600000);
  await call(env, "POST", { event: "close" });
  await rows(env, "INSERT INTO focus_days VALUES ('2027-01-05', 999, 999, 'old'), ('2027-01-06', 999, 999, 'old')");
  assert.equal((await (await call(env)).json()).days["2027-01-05"].min, 60);
  mock.timers.setTime(Date.parse("2027-01-07T00:05:00-05:00"));
  await worker.scheduled(null, env);
  assert.deepEqual((await rows(env, "SELECT minutes FROM focus_days ORDER BY day")).map((r) => (r as { minutes: number }).minutes), [60, 0]);
});
test("a wrong key stores nothing", async () => {
  const env: Env = { ASSETS: page, FOCUS_DB: database(), FOCUS_KEY: "k" };
  const refused = await call(env, "POST", { event: "open" }, "wrong");
  assert.deepEqual([refused.status, await refused.json()], [401, { error: "wrong key" }]);
  await call(env);
  assert.deepEqual(await rows(env, "SELECT * FROM focus_events"), []);
});
test("without a database or a key the hours still show and nothing is taken", async () => {
  assert.equal((await (await call({ ASSETS: page })).json()).tracking, false);
  assert.equal((await call({ ASSETS: page }, "POST", { event: "open" })).status, 503);
  assert.equal((await call({ ASSETS: page, FOCUS_DB: database() }, "POST", { event: "open" })).status, 503);
});
test("without a database the nightly saving does nothing", async () => {
  await worker.scheduled(null, { ASSETS: page });
});
test("other methods are refused, other addresses get the site's files", async () => {
  const refused = await call({ ASSETS: page }, "DELETE");
  assert.deepEqual([refused.status, refused.headers.get("allow")], [405, "GET, POST"]);
  assert.equal(await (await call({ ASSETS: page }, "GET", undefined, "k", "/api/other")).text(), "a page");
});
