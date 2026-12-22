import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { TONES } from "../lib/accelerator/tone.ts";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

/* The 3D scene fades into the page, so a difference would show as an edge. */
test("the scene, the page and the browser's bars share one ground in each mode", () => {
  const [dark, light] = [...read("app/globals.css").matchAll(/--ground: (\d+) (\d+) (\d+);/g)].map(
    ([, ...channels]) => "#" + channels.map((channel) => Number(channel).toString(16).padStart(2, "0")).join(""),
  );
  assert.deepEqual({ dark, light }, { dark: TONES.dark.ground, light: TONES.light.ground });

  const toggle = read("components/ThemeToggle.tsx");
  assert.ok(toggle.includes(`dark: "${dark}"`) && toggle.includes(`light: "${light}"`));
  assert.ok(read("app/layout.tsx").includes(`.content="${light}"`));
});
