import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mock, test } from "node:test";
import { readFileSync } from "node:fs";
import { SAFE } from "../lib/safe.ts";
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
    batch: async (list) => {
      /* As D1 answers a batch of nothing. */
      if (!list.length) throw new Error("D1_ERROR: No SQL statements detected.");
      return list.map((one) => (one as Real).all());
    },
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
  assert.deepEqual(await rows(env, "SELECT * FROM focus_corrections"), []);
});
test("a correction is kept as the minutes the owner set and when, never as a difference", async (t) => {
  t.after(() => mock.timers.reset());
  mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-01-05T10:00:00-05:00") });
  const env: Env = { ASSETS: page, FOCUS_DB: database(), FOCUS_KEY: "k" };
  await call(env, "POST", { event: "open" });
  mock.timers.tick(3600000);
  await call(env, "POST", { event: "close" });
  await call(env, "POST", { day: "2027-01-05", minutes: 95 });
  assert.deepEqual((await rows(env, "SELECT * FROM focus_corrections")).map((r) => ({ ...(r as object) })), [{ day: "2027-01-05", minutes: 95, at: Date.now() }]);
});
test("a correction from before they were kept that way still shows, and the nightly saving turns it into one", async (t) => {
  t.after(() => mock.timers.reset());
  mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-01-05T10:00:00-05:00") });
  const env: Env = { ASSETS: page, FOCUS_DB: database(), FOCUS_KEY: "k" };
  const day = "2027-01-05", shown = async () => (await (await call(env)).json()).days[day].min;
  await call(env, "POST", { event: "open" });
  mock.timers.tick(3600000);
  await call(env, "POST", { event: "close" });
  await rows(env, `INSERT INTO focus_fixes VALUES ('${day}', 35)`);
  assert.equal(await shown(), 95);
  for (const night of ["06", "07", "08"]) {
    mock.timers.setTime(Date.parse(`2027-01-${night}T00:05:00-05:00`));
    await worker.scheduled(null, env);
    assert.equal(await shown(), 95, `after the night of the ${night}th`);
  }
  assert.deepEqual(await rows(env, "SELECT * FROM focus_fixes"), []);
  assert.deepEqual((await rows(env, "SELECT day, minutes FROM focus_corrections")).map((r) => ({ ...(r as object) })), [{ day, minutes: 95 }]);
  assert.deepEqual((await rows(env, `SELECT minutes FROM focus_days WHERE day = '${day}'`)).map((r) => ({ ...(r as object) })), [{ minutes: 95 }]);
});
test("a new correction replaces one from before they were kept that way", async (t) => {
  t.after(() => mock.timers.reset());
  mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-01-05T10:00:00-05:00") });
  const env: Env = { ASSETS: page, FOCUS_DB: database(), FOCUS_KEY: "k" };
  await call(env);
  await rows(env, "INSERT INTO focus_fixes VALUES ('2027-01-05', 35)");
  await call(env, "POST", { day: "2027-01-05", minutes: 20 });
  assert.equal((await (await call(env)).json()).days["2027-01-05"].min, 20);
  assert.deepEqual(await rows(env, "SELECT * FROM focus_fixes"), []);
});
test("a night with no finished day to save is not an error", async (t) => {
  t.after(() => mock.timers.reset());
  mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-01-05T10:00:00-05:00") });
  const env: Env = { ASSETS: page, FOCUS_DB: database(), FOCUS_KEY: "k" };
  await call(env, "POST", { event: "open" });
  mock.timers.tick(3600000);
  await call(env, "POST", { event: "close" });
  await worker.scheduled(null, env);
  assert.deepEqual(await rows(env, "SELECT * FROM focus_days"), []);
  assert.equal((await (await call(env)).json()).days["2027-01-05"].min, 60);
});
test("the tables are made once for a database, not again with every request", async () => {
  const db = database();
  let made = 0;
  const counting: Database = { prepare: (sql) => ((made += Number(sql.startsWith("CREATE"))), db.prepare(sql)), batch: db.batch };
  const env: Env = { ASSETS: page, FOCUS_DB: counting, FOCUS_KEY: "k" };
  await call(env);
  const first = made;
  for (let i = 0; i < 3; i++) await call(env);
  await call(env, "POST", { event: "open" });
  assert.ok(first > 0);
  assert.equal(made, first);
});
test("a wrong key stores nothing", async () => {
  const env: Env = { ASSETS: page, FOCUS_DB: database(), FOCUS_KEY: "k" };
  const refused = await call(env, "POST", { event: "open" }, "wrong");
  assert.deepEqual([refused.status, await refused.json()], [401, { error: "wrong key" }]);
  await call(env);
  assert.deepEqual(await rows(env, "SELECT * FROM focus_events"), []);
});
const from = (env: Env, address: string, key: string) =>
  worker.fetch(new Request("https://example.com/api/focus", { method: "POST", headers: { authorization: `Bearer ${key}`, "cf-connecting-ip": address }, body: '{"event":"open"}' }), env);
test("after ten wrong keys an address has to wait ten minutes, even with the right key, and other addresses do not", async (t) => {
  t.after(() => mock.timers.reset());
  mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-02-01T10:00:00-05:00") });
  const env: Env = { ASSETS: page, FOCUS_DB: database(), FOCUS_KEY: "k" };
  for (let i = 0; i < 10; i++) {
    assert.equal((await from(env, "203.0.113.7", "wrong")).status, 401);
    mock.timers.tick(1000);
  }
  const refused = await from(env, "203.0.113.7", "k");
  assert.deepEqual([refused.status, refused.headers.get("retry-after")], [429, "590"]);
  assert.equal((await from(env, "203.0.113.8", "k")).status, 200);
  mock.timers.tick(590000);
  assert.equal((await from(env, "203.0.113.7", "k")).status, 200);
  assert.deepEqual((await rows(env, "SELECT kind FROM focus_events")).length, 2);
});
test("the right key can be used as often as it likes", async (t) => {
  t.after(() => mock.timers.reset());
  mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-02-02T10:00:00-05:00") });
  const env: Env = { ASSETS: page, FOCUS_DB: database(), FOCUS_KEY: "k" };
  for (let i = 0; i < 30; i++) assert.equal((await from(env, "203.0.113.9", "k")).status, 200);
});
test("wrong keys from one IPv6 network count together, however its last half is written", async (t) => {
  t.after(() => mock.timers.reset());
  mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-02-03T10:00:00-05:00") });
  const env: Env = { ASSETS: page, FOCUS_DB: database(), FOCUS_KEY: "k" };
  for (let i = 0; i < 10; i++) assert.equal((await from(env, `2001:db8:1:2::${i + 1}`, "wrong")).status, 401);
  assert.equal((await from(env, "2001:db8:1:2:ffff:0:0:1", "k")).status, 429);
  assert.equal((await from(env, "2001:db8:1:3::1", "k")).status, 200);
  assert.equal((await from(env, "2001:db8:1::2:0:0:1", "k")).status, 200);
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

test("everything this code answers carries the security headers, whatever the answer is", async () => {
  const env: Env = { ASSETS: { fetch: async () => new Response("a page", { headers: { "X-Frame-Options": "SAMEORIGIN" } }) }, FOCUS_DB: database(), FOCUS_KEY: "k" };
  const answers = [await call(env), await call(env, "POST", { event: "open" }, "wrong"), await call(env, "DELETE"), await call(env, "GET", undefined, "k", "/"), await worker.fetch(new Request("https://city.aayan.ca/"), env)];
  assert.deepEqual(answers.map(({ status }) => status), [200, 401, 405, 200, 200]);
  for (const answer of answers) for (const [name, value] of Object.entries(SAFE)) assert.equal(answer.headers.get(name), value, `${name} on ${answer.status}`);
  assert.equal(await answers[3].text(), "a page");
});
test("nobody may put the site in a frame, and nothing but the site's own files may run or be loaded", () => {
  const policy = Object.fromEntries(SAFE["Content-Security-Policy"].split("; ").map((rule) => [rule.split(" ")[0], rule.split(" ").slice(1)]));
  assert.deepEqual([policy["frame-ancestors"], policy["object-src"], policy["base-uri"], policy["form-action"], policy["default-src"]], [["'none'"], ["'none'"], ["'self'"], ["'self'"], ["'self'"]]);
  for (const sources of Object.values(policy)) for (const source of sources) assert.doesNotMatch(source, /^(\*|https?:|'unsafe-eval')/);
  assert.equal(SAFE["X-Frame-Options"], "DENY");
  assert.equal(SAFE["X-Content-Type-Options"], "nosniff");
});
test("the plain files, which this code never sees, are given the same headers", () => {
  const lines = readFileSync(new URL("../public/_headers", import.meta.url), "utf8").split("\n");
  const from = lines.indexOf("/*");
  assert.ok(from >= 0, "public/_headers has no rule for /*");
  const rule = lines.slice(from + 1, lines.findIndex((line, i) => i > from && !line.startsWith("  ")));
  assert.deepEqual(Object.fromEntries(rule.map((line) => [line.trim().split(": ")[0], line.trim().split(": ").slice(1).join(": ")])), SAFE);
});
