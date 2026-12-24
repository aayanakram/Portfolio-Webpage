import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { history, zone } from "../data/focus.ts";
import { answer, record, tabulate, type Store } from "../lib/focus/api.ts";
import { finishedDays, summarize, type Fix, type FocusEvent, type History, type OldFix, type SavedDay } from "../lib/focus/hours.ts";

/* The numbers are test data. They say nothing about anybody's hours. */

const TZ = "America/Toronto"; // fixed for the tests, whatever the site uses
const SEED: History = { through: Date.parse("2026-12-22T16:31:00-05:00"), firstDay: "2026-12-19", totalMin: 423, longestMin: 214,
  days: { "2026-12-19": 92, "2026-12-20": 117, "2026-12-22": 214 } };
const EMPTY: History = { through: 0, firstDay: null, totalMin: 0, longestMin: 0, days: {} };
const at = (time: string, day = "2026-12-23") => Date.parse(`${day}T${time}:00-05:00`);
const NOW = at("18:00", "2026-12-24");
type Step = [kind: FocusEvent["kind"], time: string, day?: string];
const events = (list: Step[]) => list.map(([kind, time, day]) => ({ kind, at: at(time, day) }));
const run = (list: Step[], seed = SEED, now = NOW, saved: SavedDay[] = []) => summarize(events(list), now, seed, TZ, saved);
const save = (list: Step[], now = NOW, saved: SavedDay[] = []) => finishedDays(events(list), now, SEED, TZ, saved);

test("history alone reproduces Latent's own numbers", () => {
  const s = run([], SEED, at("16:31", "2026-12-22"));
  assert.deepEqual([s.totalMin, s.dailyAvgMin, s.longestMin], [423, 106, 214]);
  assert.deepEqual(Object.values(s.days).map((d) => d.level), [3, 3, 4]);
});
test("no history and no events is an empty page, not an error", () => {
  const s = run([], EMPTY);
  assert.deepEqual([s.totalMin, s.dailyAvgMin, s.longestMin, s.days], [0, 0, 0, {}]);
});
test("without history the average starts on the first tracked day", () => {
  assert.equal(run([["open", "10:00"], ["close", "12:00"]], EMPTY).dailyAvgMin, 60);
});
test("one session adds to its day and the total", () => {
  const s = run([["open", "10:00"], ["close", "11:00"]]);
  assert.deepEqual(s.days["2026-12-23"], { min: 60, level: 2 });
  assert.equal(s.totalMin, 483);
});
test("only sessions of 15 minutes or more count", () => {
  assert.equal(run([["open", "10:00"], ["close", "10:14"]]).totalMin, 423);
  assert.equal(run([["open", "10:00"], ["close", "10:15"]]).totalMin, 438);
});
/* Minutes on the test day: open for the first number, away for the second, open for the third, and so on. */
const spell = (...minutes: number[]) => {
  let time = at("10:00");
  const list = minutes.flatMap((min, i): FocusEvent[] => {
    const start = time;
    time += min * 60000;
    return i % 2 ? [] : [{ kind: "open", at: start }, { kind: "close", at: time }];
  });
  return summarize(list, NOW, SEED, TZ).days["2026-12-23"]?.min ?? 0;
};
test("open 15 minutes, break 15 minutes, open 3 hours = 3h 15m", () => assert.equal(spell(15, 15, 180), 195));
test("open 14 minutes, break 16 minutes, open 3 hours = 3h", () => assert.equal(spell(14, 16, 180), 180));
test("open 20 minutes, break 10 minutes, open 20 minutes = 40m", () => assert.equal(spell(20, 10, 20), 40));
test("open 20 minutes, break 20 minutes, open 20 minutes = 40m, as two sessions", () => assert.equal(spell(20, 20, 20), 40));
test("open 10 minutes, break 20 minutes, open 10 minutes = nothing counted", () => assert.equal(spell(10, 20, 10), 0));
test("a longer break starts a new session, and each side must count for itself", () => {
  const s = run([["open", "08:00"], ["close", "10:00"], ["open", "10:16"], ["close", "12:16"], ["open", "12:32"], ["close", "12:42"]]);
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
test("Latent is live from an open until the close, and no longer than six hours without one", () => {
  const live = (list: Step[], time: string) => run(list, SEED, at(time)).live;
  assert.equal(live([], "10:00"), false);
  assert.equal(live([["open", "10:00"]], "10:00"), true);
  assert.equal(live([["open", "10:00"]], "15:59"), true);
  assert.equal(live([["open", "10:00"]], "16:00"), false);
  assert.equal(live([["open", "10:00"], ["close", "10:20"]], "10:20"), false);
  assert.equal(live([["open", "10:00"], ["close", "10:20"], ["close", "10:21"], ["open", "10:30"]], "10:31"), true);
});
test("every finished day is saved, days without focus too, and today is not", () => {
  const list: Step[] = [["open", "20:00", "2026-12-22"], ["close", "21:00", "2026-12-22"], ["open", "10:00", "2026-12-24"], ["close", "11:00", "2026-12-24"]];
  assert.deepEqual(save(list), [{ day: "2026-12-22", minutes: 274, longest: 60 }, { day: "2026-12-23", minutes: 0, longest: 0 }]);
});
test("saved days and the latest events give the same hours as all events", () => {
  const list: Step[] = [["open", "20:00", "2026-12-22"], ["close", "21:00", "2026-12-22"], ["open", "09:00"], ["close", "13:30"], ["open", "23:30"], ["close", "00:30", "2026-12-24"], ["open", "10:00", "2026-12-24"], ["close", "11:00", "2026-12-24"]];
  const all = run(list);
  assert.deepEqual(run(list, SEED, NOW, save(list)), all);
  assert.deepEqual(run(list.slice(2), SEED, NOW, save(list)), all);
  assert.deepEqual([all.totalMin, all.longestMin], [423 + 60 + 270 + 60 + 60, 270]);
});
test("a session that runs past the nightly saving is added to its day, at once and in the next saving", () => {
  const night = save([["open", "23:30"]], at("00:05", "2026-12-24"));
  assert.deepEqual(night.at(-1), { day: "2026-12-23", minutes: 0, longest: 0 });
  const list: Step[] = [["open", "23:30"], ["close", "00:30", "2026-12-24"]];
  assert.equal(run(list, SEED, NOW, night).days["2026-12-23"].min, 60);
  assert.deepEqual(save(list, at("00:05", "2026-12-25"), night), [{ day: "2026-12-23", minutes: 60, longest: 60 }, { day: "2026-12-24", minutes: 0, longest: 0 }]);
});
test("a missed night is made up for in the next one", () => {
  const first = save([], at("00:05"));
  assert.deepEqual(save([["open", "10:00"], ["close", "11:00"]], at("00:05", "2026-12-26"), first).map((d) => [d.day, d.minutes]), [["2026-12-22", 214], ["2026-12-23", 60], ["2026-12-24", 0], ["2026-12-25", 0]]);
});
test("a correction kept as a difference changes its day, the total and the average, and later sessions still come on top", () => {
  const list: Step[] = [["open", "10:00"], ["close", "11:00"]];
  const fixed = (fixes: OldFix[], steps = list) => summarize(events(steps), NOW, SEED, TZ, [], fixes);
  assert.deepEqual([fixed([{ day: "2026-12-23", delta: 45 }]).days["2026-12-23"].min, fixed([{ day: "2026-12-23", delta: 45 }]).totalMin], [105, 528]);
  assert.equal(fixed([{ day: "2026-12-23", delta: 45 }], [...list, ["open", "15:00"], ["close", "15:30"]]).days["2026-12-23"].min, 135);
  assert.deepEqual([fixed([{ day: "2026-12-21", delta: 90 }]).days["2026-12-21"], fixed([{ day: "2026-12-21", delta: 90 }]).totalMin], [{ min: 90, level: 3 }, 573]);
  const none = fixed([{ day: "2026-12-20", delta: -117 }]);
  assert.deepEqual([none.days["2026-12-20"], none.totalMin], [undefined, 483 - 117]);
  assert.equal(fixed([{ day: "2026-12-23", delta: -500 }]).totalMin, 423);
});
test("a day is what the owner set it to, plus what is counted after that", () => {
  const list: Step[] = [["open", "10:00"], ["close", "11:00"]];
  const set: Fix = { day: "2026-12-23", minutes: 105, at: at("12:00") };
  const shown = (steps: Step[]) => summarize(events(steps), NOW, SEED, TZ, [], [set]);
  assert.deepEqual([shown(list).days["2026-12-23"].min, shown(list).totalMin], [105, 528]);
  assert.equal(shown([...list, ["open", "15:00"], ["close", "15:30"]]).days["2026-12-23"].min, 135);
});
test("a corrected day stays what the owner set when the history behind it changes", () => {
  const set: Fix = { day: "2026-12-22", minutes: 300, at: at("09:00") };
  const other: History = { ...SEED, totalMin: 459, days: { ...SEED.days, "2026-12-22": 250 } };
  for (const seed of [SEED, other]) assert.equal(summarize([], NOW, seed, TZ, [], [set]).days["2026-12-22"].min, 300);
});
test("the nightly saving keeps a corrected day, and it stays the same once its events are no longer read", () => {
  const list: Step[] = [["open", "10:00"], ["close", "11:00"], ["open", "15:00"], ["close", "15:30"]];
  const set: Fix[] = [{ day: "2026-12-23", minutes: 105, at: at("12:00") }];
  const first = finishedDays(events(list), at("00:05", "2026-12-24"), SEED, TZ, [], set);
  assert.deepEqual(first.at(-1), { day: "2026-12-23", minutes: 135, longest: 60 });
  const second = finishedDays(events(list), at("00:05", "2026-12-25"), SEED, TZ, first, set);
  assert.deepEqual(second[0], { day: "2026-12-23", minutes: 135, longest: 60 });
  const third = finishedDays([], at("00:05", "2026-12-26"), SEED, TZ, second, set);
  const kept = [...second.filter(({ day }) => day < third[0].day), ...third];
  assert.equal(summarize([], at("12:00", "2026-12-26"), SEED, TZ, kept, set).days["2026-12-23"].min, 135);
});
test("a day corrected long after it was saved is what the owner set", () => {
  const saved = finishedDays(events([["open", "10:00"], ["close", "11:00"]]), at("00:05", "2026-12-27"), SEED, TZ);
  const set: Fix[] = [{ day: "2026-12-23", minutes: 100, at: at("12:00", "2026-12-27") }];
  const shown = summarize([], at("13:00", "2026-12-27"), SEED, TZ, saved, set);
  assert.deepEqual([shown.days["2026-12-23"].min, shown.totalMin], [100, 523]);
});
test("level edges match the legend", () => {
  const day = (min: number) => summarize([{ kind: "open", at: at("10:00") }, { kind: "close", at: at("10:00") + min * 60000 }], NOW, SEED, TZ).days["2026-12-23"].level;
  assert.deepEqual([15, 24, 25, 89, 90, 179, 180].map(day), [1, 1, 2, 2, 3, 3, 4]);
});
test("posting needs the key and a known event", async () => {
  const fail = () => assert.fail("must not touch the database");
  const untouched: Store = { read: fail, add: fail, save: fail, fix: fail };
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
  const store: Store = { read: async () => ({ events: kept, saved: [], fixes: [] }), add: async (event) => void kept.push(event), save: async () => {}, fix: async () => {} };
  const post = new Request("https://x/api/focus", { method: "POST", headers: { authorization: "Bearer k" }, body: '{"event":"close"}' });
  assert.deepEqual(await (await record(post, store, "k")).json(), { ok: true, event: "close" });
  assert.equal(kept[1].at, Date.now());
  const text = await (await answer(store)).text();
  assert.doesNotMatch(text, /T\d\d:|\d{12,}/);
  const { totalMin, tracking, live } = JSON.parse(text);
  assert.deepEqual([totalMin - before.totalMin, before.tracking, tracking, before.live, live], [45, false, true, false, false]);
  mock.timers.reset();
});
test("the nightly saving stores what the site shows", async () => {
  mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-24T05:05:00Z") });
  let days: SavedDay[] = [];
  await tabulate({ read: async () => ({ events: events([["open", "10:00"], ["close", "11:00"]]), saved: [], fixes: [] }), add: async () => {}, save: async (list) => void (days = list), fix: async () => {} });
  assert.deepEqual(days, [{ day: "2026-12-23", minutes: 60, longest: 60 }]);
  mock.timers.reset();
});
test("the hours from before tracking add up to what Latent showed that evening", () => {
  const s = summarize([], history.through, history, zone);
  assert.equal(Object.values(history.days).reduce((a, b) => a + b, 0), history.totalMin);
  assert.deepEqual([s.today, s.days[s.today].min, s.dailyAvgMin], ["2026-12-22", 4 * 60 + 35, 3 * 60 + 21]);
  assert.deepEqual(Object.values(s.days).map((d) => d.level), [4, 3, 4, 3, 4]);
});
