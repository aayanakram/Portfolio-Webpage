import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";

test("the icon is one drawing, and every page names all three forms of it", () => {
  assert.match(readFileSync("app/icon.svg", "utf8"), /viewBox="0 0 192 192"/);
  const layout = readFileSync("app/layout.tsx", "utf8");
  for (const [name, file] of [["icon.svg", "app/icon.svg"], ["favicon.ico", "app/favicon.ico/route.ts"], ["apple-icon.png", "app/apple-icon.png/route.ts"]]) {
    assert.ok(layout.includes(`"/${name}?`), name);
    assert.ok(existsSync(file), file);
  }
});
