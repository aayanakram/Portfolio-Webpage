import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { briefEntries, entries, mainEntries, otherEntries, simpleEarlier, simpleEntries } from "../data/entries.ts";

test("the Kaizen Radical job and its IoT system are one entry", () => {
  const found = entries.filter(({ title, sub, summary }) => /kaizen|IoT/i.test([title, sub, ...summary].join(" ")));
  assert.equal(found.length, 1);
  const [entry] = found;
  assert.equal(entry.title, "Embedded Systems Developer");
  assert.equal(entry.sub, "Kaizen Radical");
  assert.equal(entry.date, "July – September 2026");
  assert.equal(entry.place, "Quebec, Canada");
  assert.equal(entry.repo, "https://github.com/aayanakram/IoT-Visual-Management-System");
  assert.equal(entry.website, "https://kaizenradical.com/?lang=en");
  assert.deepEqual(entry.tags, ["ESP32-S3", "C++", "Firmware", "GPIO"]);
  for (const fact of ["Industrial IoT Visual Management System", "system architecture", "modular", "rotary encoders", "analog inputs", "status indicators", "Odoo", "Wi-Fi", "MQTT", "connection changes"])
    assert.ok(entry.summary.join(" ").includes(fact), fact);
});

test("every entry has an address of its own, and the files of its objects", () => {
  assert.equal(new Set(entries.map(({ id }) => id)).size, entries.length);
  const objects = entries.flatMap(({ id, model, demo }) => [{ id, model }, ...(typeof demo === "object" ? [{ id, model: demo.model }] : [])]);
  for (const { id, model } of objects)
    for (const file of [`models/${model}.glb.gz`, `models/light/${model}.glb.gz`, `stills/${model}.webp`, `stills/light/${model}.webp`])
      assert.ok(existsSync(new URL(`../public/${file}`, import.meta.url)), `${id}: ${file}`);
});

test("every entry has one place: a slide, the list or the line of names", () => {
  const ids = (some: typeof entries) => some.map(({ id }) => id);
  assert.deepEqual(ids(mainEntries), ["drone-tracking-research", "stm32-flight-controller", "autonomous-uav", "mcmaster-ecocar", "ieee-mcmaster"]);
  assert.deepEqual(ids(otherEntries), ["kaizen-radical", "stealth-startup", "discrete-logic-adder"]);
  assert.deepEqual(ids(briefEntries), ["it-rapid-support", "ngf-europe", "stfc-daresbury", "arm", "siemens", "glxy-news"]);
  assert.deepEqual([...mainEntries, ...otherEntries, ...briefEntries], entries);
});

test("Simple view shows every entry once, with GLXY News as its last project", () => {
  assert.equal(new Set([...simpleEntries, ...simpleEarlier].map(({ id }) => id)).size, entries.length);
  assert.equal(simpleEntries.length + simpleEarlier.length, entries.length);
  assert.equal(simpleEntries.filter(({ kind }) => kind === "project").at(-1)?.id, "glxy-news");
  assert.ok(simpleEarlier.every(({ kind }) => kind === "experience"));
});

test("the radar research is called Student Researcher in Simple view only", () => {
  assert.equal(simpleEntries[0].title, "Student Researcher");
  assert.equal(entries[0].title, "UAV Radar Tracking & Classification");
});

test("the telemetry logger is linked from the EcoCAR entry, and only a named demo is", () => {
  assert.deepEqual(entries.filter(({ demoName }) => demoName).map(({ id, demo, demoName }) => [id, demo, demoName]), [["mcmaster-ecocar", "telemetry", "Python telemetry logger"]]);
});
