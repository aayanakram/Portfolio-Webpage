import assert from "node:assert/strict";
import { test } from "node:test";
import { firstScript } from "../lib/first.ts";

/* Runs the script as a browser would on a first visit to the front page, and gives back what it left behind. */
function visit({ path = "/", host = "aayan.ca", visited = 0 } = {}) {
  const root = { dataset: {} as Record<string, string> };
  const kept: Record<string, string> = visited ? { visited: String(visited) } : {};
  const heard: { type: string; run(event: object): void }[] = [];
  const timers: { run(): void; ms: number }[] = [];
  const page = {
    document: { documentElement: root, querySelector: () => ({ content: "" }) },
    localStorage: { getItem: (name: string) => kept[name] ?? null, setItem: (name: string, value: unknown) => void (kept[name] = String(value)) },
    location: { pathname: path, host, origin: `https://${host}`, hash: "" },
    addEventListener: (type: string, run: (event: object) => void) => void heard.push({ type, run }),
    setTimeout: (run: () => void, ms: number) => timers.push({ run, ms }),
  };
  new Function(...Object.keys(page), firstScript)(...Object.values(page));
  const failed = (tag: string, src = `https://${host}/_next/static/chunks/a.js`) => heard.filter(({ type }) => type === "error").forEach(({ run }) => run({ target: { tagName: tag, src } }));
  return { root, timers, failed };
}

test("a first visit to the front page waits for the opening behind the ring", () => {
  assert.deepEqual(visit().root.dataset, { stage: "wait", view: "ring" });
  assert.equal(visit({ path: "/simple" }).root.dataset.view, undefined);
  assert.equal(visit({ host: "city.aayan.ca" }).root.dataset.view, undefined);
  assert.equal(visit({ visited: Date.now() - 3600000 }).root.dataset.view, undefined);
});

test("when a script file of the page does not arrive, the words and still pictures show instead of an empty ring", () => {
  const { root, failed } = visit();
  failed("IMG");
  assert.equal(root.dataset.view, "ring");
  failed("SCRIPT");
  assert.deepEqual(root.dataset, { stage: "off", view: "in" });
});

test("a script of someone else that is blocked, such as Cloudflare's counter, does not cancel the opening", () => {
  const { root, failed } = visit();
  failed("SCRIPT", "https://static.cloudflareinsights.com/beacon.min.js");
  assert.deepEqual(root.dataset, { stage: "wait", view: "ring" });
});

test("when the page's code has not started after ten seconds, the words and still pictures show", () => {
  const { root, timers } = visit();
  assert.deepEqual(timers.map(({ ms }) => ms), [10000]);
  timers[0].run();
  assert.deepEqual(root.dataset, { stage: "off", view: "in" });
});

test("once the page's code runs, it is left alone", () => {
  const { root, timers, failed } = visit();
  root.dataset.deck = "";
  failed("SCRIPT");
  timers[0]?.run();
  assert.deepEqual(root.dataset, { stage: "wait", view: "ring", deck: "" });
});

test("a later visit whose scripts do not arrive still gets its still pictures", () => {
  const { root, failed } = visit({ visited: Date.now() - 3600000 });
  failed("SCRIPT");
  assert.deepEqual(root.dataset, { stage: "off" });
});

test("other pages are left as they are", () => {
  for (const place of [{ path: "/simple" }, { host: "city.aayan.ca" }]) {
    const { root, timers, failed } = visit(place);
    failed("SCRIPT");
    assert.deepEqual([root.dataset, timers.length], [{ stage: "wait" }, 0]);
  }
});
