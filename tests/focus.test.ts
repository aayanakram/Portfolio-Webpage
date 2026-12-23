import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { history, zone } from "../data/focus.ts";
import { answer, record, type Store } from "../lib/focus/api.ts";
import { summarize, type FocusEvent, type History } from "../lib/focus/hours.ts";

/* The numbers are test data. They say nothing about anybody's hours. */

const TZ = "America/Toronto"; // fixed for the tests, whatever the site uses
const SEED: History = { through: Date.parse("2026-12-22T16:31:00-05:00"), firstDay: "2026-12-19", totalMin: 423, longestMin: 214,
  days: { "2026-12-19": 92, "2026-12-20": 117, "2026-12-22": 214 } };
const EMPTY: History = { through: 0, firstDay: null, totalMin: 0, longestMin: 0, days: {} };
const at = (time: string, day = "2026-12-23") => Date.parse(`${day}T${time}:00-05:00`);
const NOW = at("18:00", "2026-12-24");
type Step = [kind: FocusEvent["kind"], time: string, day?: string];
const run = (list: Step[], seed = SEED, now = NOW) => summarize(list.map(([kind, time, day]) => ({ kind, at: at(time, day) })), now, seed, TZ);

test("history alone reproduces Latent's own numbers", () => {
  const s = run([], SEED, at("16:31", "2026-12-22"));
  assert.deepEqual([s.totalMin, s.dailyAvgMin, s.longestMin, s.updated], [423, 106, 214, "2026-12-22"]);
  assert.deepEqual(Object.values(s.days).map((d) => d.level), [3, 3, 4]);
});
test("no history and no events is an empty page, not an error", () => {
  const s = run([], EMPTY);
  assert.deepEqual([s.totalMin, s.dailyAvgMin, s.longestMin, s.updated, s.days], [0, 0, 0, null, {}]);
});
test("without history the average starts on the first tracked day", () => {
  assert.equal(run([["open", "10:00"], ["close", "12:00"]], EMPTY).dailyAvgMin, 60);
});
test("one session adds to its day and the total", () => {
  const s = run([["open", "10:00"], ["close", "11:00"]]);
  assert.deepEqual(s.days["2026-12-23"], { min: 60, level: 2 });
  assert.equal(s.totalMin, 483);
});
test("only sessions longer than 30 minutes count", () => {
  assert.equal(run([["open", "10:00"], ["close", "10:30"]]).totalMin, 423);
  assert.equal(run([["open", "10:00"], ["close", "10:31"]]).totalMin, 454);
});
test("a break of up to 15 minutes keeps the session going, uncounted", () => {
  const s = run([["open", "10:00"], ["close", "10:20"], ["open", "10:35"], ["close", "10:55"]]);
  assert.equal(s.days["2026-12-23"].min, 40);
});
test("a longer break starts a new session", () => {
  const s = run([["open", "08:00"], ["close", "10:00"], ["open", "10:30"], ["close", "12:30"]]);
  assert.deepEqual([s.longestMin, s.days["2026-12-23"].min], [214, 240]);
});
test("a missed close is dropped, never guessed", () => {
  assert.equal(run([["open", "08:00"], ["open", "20:00"], ["close", "20:40"]]).totalMin, 463);
  assert.equal(run([["open", "00:10"], ["close", "23:00"]]).totalMin, 423);
});
test("a session past midnight counts for the local day it started on", () => {
  assert.equal(run([["open", "23:30"], ["close", "00:30", "2026-12-24"]]).days["2026-12-23"].min, 60);
});
test("events already covered by the history are not counted twice", () => {
  assert.equal(run([["open", "10:00", "2026-12-22"], ["close", "12:00", "2026-12-22"]]).totalMin, 423);
});
test("level edges match the legend", () => {
  const day = (min: number) => summarize([{ kind: "open", at: at("10:00") }, { kind: "close", at: at("10:00") + min * 60000 }], NOW, SEED, TZ).days["2026-12-23"].level;
  assert.deepEqual([31, 89, 90, 179, 180].map(day), [2, 2, 3, 3, 4]);
});
test("posting needs the key and a known event", async () => {
  const untouched = { all: () => assert.fail("must not touch the database"), add: () => assert.fail("must not touch the database") };
  const status = async (headers: HeadersInit, body: string, store: Store | null = untouched, secret: string | undefined = "k") =>
    (await record(new Request("https://x/api/focus", { method: "POST", headers, body }), store, secret)).status;
  const key = { authorization: "Bearer k" };
  assert.equal(await status(key, "{}", null), 503);
  assert.equal(await status(key, "{}", untouched, ""), 503);
  assert.equal(await status({}, "{}"), 401);
  assert.equal(await status({ authorization: "Bearer nope" }, "{}"), 401);
  assert.equal(await status(key, "not json"), 400);
  assert.equal(await status(key, '{"open":"event"}'), 400);
});
test("the public answer carries day totals only, never times", async () => {
  assert.doesNotMatch(await (await answer(null)).text(), /T\d\d:|\d{12,}/);
});
test("a posted event is kept with the server's time and shows in the answer, still without times", async () => {
  mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-01-05T17:00:00Z") });
  const before = await (await answer(null)).json();
  const kept: FocusEvent[] = [{ kind: "open", at: Date.now() - 45 * 60000 }];
  const store: Store = { all: async () => kept, add: async (event) => void kept.push(event) };
  const post = new Request("https://x/api/focus", { method: "POST", headers: { authorization: "Bearer k" }, body: '{"event":"close"}' });
  assert.deepEqual(await (await record(post, store, "k")).json(), { ok: true, event: "close" });
  assert.equal(kept[1].at, Date.now());
  const text = await (await answer(store)).text();
  assert.doesNotMatch(text, /T\d\d:|\d{12,}/);
  const { totalMin, tracking } = JSON.parse(text);
  assert.deepEqual([totalMin - before.totalMin, before.tracking, tracking], [45, false, true]);
  mock.timers.reset();
});
test("the hours from before tracking add up to what Latent showed that evening", () => {
  const s = summarize([], history.through, history, zone);
  assert.equal(Object.values(history.days).reduce((a, b) => a + b, 0), history.totalMin);
  assert.deepEqual([s.today, s.days[s.today].min, s.dailyAvgMin], ["2026-12-22", 4 * 60 + 35, 3 * 60 + 21]);
  assert.deepEqual(Object.values(s.days).map((d) => d.level), [4, 3, 4, 3, 4]);
});
