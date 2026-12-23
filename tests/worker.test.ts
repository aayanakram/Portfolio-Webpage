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
test("the owner corrects a day, again if need be, and the nightly saving keeps it", async (t) => {
  t.after(() => mock.timers.reset());
  mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-01-05T10:00:00-05:00") });
  const env: Env = { ASSETS: page, FOCUS_DB: database(), FOCUS_KEY: "k" };
  const before = await (await call(env)).json();
  const day = "2027-01-05", hours = async () => (await call(env)).json();
  await call(env, "POST", { event: "open" });
  mock.timers.tick(3600000);
  await call(env, "POST", { event: "close" });
  assert.deepEqual(await (await call(env, "POST", { day, minutes: 95 })).json(), { ok: true, day, minutes: 95 });
  assert.deepEqual([(await hours()).days[day].min, (await hours()).totalMin - before.totalMin], [95, 95]);
  await call(env, "POST", { day, minutes: 80 });
  assert.equal((await hours()).days[day].min, 80);
  mock.timers.tick(3600000);
  await call(env, "POST", { event: "open" });
  mock.timers.tick(1800000);
  await call(env, "POST", { event: "close" });
  assert.equal((await hours()).days[day].min, 110);
  for (const night of ["06", "07", "08"]) {
    mock.timers.setTime(Date.parse(`2027-01-${night}T00:05:00-05:00`));
    await worker.scheduled(null, env);
    assert.equal((await hours()).days[day].min, 110);
  }
  await call(env, "POST", { day: "2026-12-22", minutes: 300 });
  assert.equal((await hours()).days["2026-12-22"].min, 300);
});
test("a correction needs the key, a real day that is not ahead, and possible minutes", async (t) => {
  t.after(() => mock.timers.reset());
  mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-03-05T10:00:00-05:00") });
  const env: Env = { ASSETS: page, FOCUS_DB: database(), FOCUS_KEY: "k" };
  assert.equal((await call(env, "POST", { day: "2027-01-05", minutes: 5 }, "wrong")).status, 401);
  for (const [day, minutes] of [["2027-03-06", 5], ["2026-12-15", 5], ["2027-02-31", 5], ["yesterday", 5], [5, 5], [null, 5], ["2027-01-05", -1], ["2027-01-05", 1441], ["2027-01-05", 1.5], ["2027-01-05", "5"], ["2027-01-05", undefined]])
    assert.equal((await call(env, "POST", { day, minutes })).status, 400, `${day} ${minutes}`);
  await call(env);
  assert.deepEqual(await rows(env, "SELECT * FROM focus_fixes"), []);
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
test("city.aayan.ca opens on the city, and aayan.ca on the portfolio", async () => {
  const asked: string[] = [];
  const env: Env = { ASSETS: { fetch: async (request) => (asked.push(new URL(request.url).pathname), new Response("a page")) } };
  for (const address of ["https://city.aayan.ca/", "https://aayan.ca/", "https://city.aayan.ca/simple"]) await worker.fetch(new Request(address), env);
  assert.deepEqual(asked, ["/city", "/", "/simple"]);
});
