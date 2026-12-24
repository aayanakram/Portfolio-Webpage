import assert from "node:assert/strict";
import { test } from "node:test";
import { mendScript, WAITS } from "../lib/mend.ts";

const HOME = "https://city.aayan.ca";
const FILE = `${HOME}/_next/static/chunks/a.js`;

/* Runs the script as a browser would. `answers` says for each round of asking whether the files are there. */
function visit({ answers = [true], listed = [] as string[], kept = {} as Record<string, string> } = {}) {
  const heard: Record<string, (event: object) => void> = {};
  const asked: string[] = [];
  const waited: number[] = [];
  let reloads = 0;
  const page = {
    location: { origin: HOME, reload: () => reloads++ },
    sessionStorage: { getItem: (name: string) => kept[name] ?? null, setItem: (name: string, value: string) => void (kept[name] = value) },
    performance: { getEntriesByType: () => [{ name: `${HOME}/fine.js`, responseStatus: 200 }, ...listed.map((name) => ({ name, responseStatus: 404 }))] },
    addEventListener: (type: string, run: (event: object) => void) => void (heard[type] = run),
    setTimeout: (run: () => void, ms: number) => (waited.push(ms), setImmediate(run)),
    fetch: async (file: string, { cache }: { cache: string }) => {
      asked.push(`${file} ${cache}`);
      return { ok: answers[waited.length - 1] ?? false };
    },
  };
  new Function(...Object.keys(page), mendScript)(...Object.values(page));
  const failed = (tagName: string, src: string) => heard.error({ target: { tagName, src } });
  const rest = async () => {
    for (let i = 0; i < 60; i++) await new Promise((go) => setImmediate(go));
    return { asked, waited, reloads };
  };
  return { failed, rest, kept };
}

test("a page whose files all arrive is left alone", async () => {
  assert.deepEqual(await visit().rest(), { asked: [], waited: [], reloads: 0 });
});

test("a file that did not arrive is asked for past the browser's copy, and the page loads anew when it is there", async () => {
  const page = visit({ answers: [false, false, true] });
  page.failed("SCRIPT", FILE);
  const { asked, waited, reloads } = await page.rest();
  assert.deepEqual([asked.length, asked[0], waited, reloads], [3, `${FILE} reload`, WAITS.slice(0, 3), 1]);
});

test("a file that failed before the script ran is found too", async () => {
  assert.equal((await visit({ listed: [FILE] }).rest()).reloads, 1);
});

test("it gives up on a file that never comes", async () => {
  const page = visit({ answers: [] });
  page.failed("SCRIPT", FILE);
  const { waited, reloads } = await page.rest();
  assert.deepEqual([waited, reloads], [WAITS, 0]);
});

test("a file that something in the browser blocks does not make the page go round", async () => {
  const first = visit();
  first.failed("SCRIPT", FILE);
  assert.equal((await first.rest()).reloads, 1);
  const second = visit({ kept: first.kept });
  second.failed("SCRIPT", FILE);
  assert.equal((await second.rest()).reloads, 0);
});

test("only the site's own code and styles count", async () => {
  const page = visit({ listed: ["https://static.cloudflareinsights.com/beacon.min.js", `${HOME}/api/focus`] });
  page.failed("SCRIPT", "https://static.cloudflareinsights.com/beacon.min.js");
  page.failed("IMG", `${HOME}/_next/static/media/a.webp`);
  assert.equal((await page.rest()).asked.length, 0);
});
