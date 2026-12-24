import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { entries } from "../data/entries.ts";
import { interests } from "../data/outside.ts";

test("every interest has an address that no entry has, and the files of its object", () => {
  const ids = [...entries, ...interests].map(({ id }) => id);
  assert.equal(new Set(ids).size, ids.length);
  for (const { id, model } of interests)
    for (const file of [`models/${model}.glb.gz`, `models/light/${model}.glb.gz`, `stills/${model}.webp`, `stills/light/${model}.webp`])
      assert.ok(existsSync(new URL(`../public/${file}`, import.meta.url)), `${id}: ${file}`);
});
