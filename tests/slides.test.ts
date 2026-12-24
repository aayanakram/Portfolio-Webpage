import assert from "node:assert/strict";
import { test } from "node:test";
import { random as seeded } from "../lib/accelerator/random.ts";
import { layoutStops, nearestStop, stepFrom } from "../lib/slides/stops.ts";
import { WheelGesture } from "../lib/slides/wheel.ts";

const SCREEN = 800;

test("each section that fits the screen is one stop", () => {
  const blocks = [0, 800, 1600].map((top) => ({ top, height: 800 }));
  assert.deepEqual(layoutStops(blocks, SCREEN, 100, 1600), [0, 800, 1600]);
});

test("a section taller than the screen can be read to its end, with some overlap between stops", () => {
  const stops = layoutStops([{ top: 0, height: 1900 }, { top: 1900, height: 800 }], SCREEN, 100, 1900);
  assert.deepEqual(stops, [0, 700, 1100, 1900]);
  /* Nothing between two stops is ever out of reach. */
  for (let i = 1; i < stops.length; i++) assert.ok(stops[i] - stops[i - 1] <= SCREEN);
});

test("a slide never begins in the middle of a part that fits on the screen", () => {
  const parts = [100, 400, 700, 1000, 1300].map((from) => ({ at: from - 60, end: from + 280 }));
  const stops = layoutStops([{ top: 0, height: 1640, parts }], SCREEN, 100, 5000);
  /* The third part is cut off by the first screen, so the second begins with it. */
  assert.deepEqual(stops, [0, 640, 840, 5000]);
});

test("a part taller than the screen can still be read to its end", () => {
  const stops = layoutStops([{ top: 0, height: 2000, parts: [{ at: 0, end: 2000 }] }], SCREEN, 100, 5000);
  assert.deepEqual(stops, [0, 700, 1200, 5000]);
});

test("the last stop is the end of the page, so the footer is never cut off", () => {
  const stops = layoutStops([{ top: 0, height: 800 }, { top: 800, height: 800 }], SCREEN, 100, 845);
  assert.deepEqual(stops, [0, 845]);
});

test("the end of the page never takes a heading out of view", () => {
  const stops = layoutStops([{ top: 0, height: 800 }, { top: 800, height: 860, parts: [{ at: 808, end: 1000 }, { at: 1100, end: 1600 }] }], SCREEN, 100, 860);
  assert.deepEqual(stops, [0, 800, 860]);
});

test("a step goes to the next stop from wherever the page is", () => {
  const stops = [0, 800, 1600];
  assert.equal(stepFrom(stops, 0, 1), 800);
  assert.equal(stepFrom(stops, 801, 1), 1600);
  assert.equal(stepFrom(stops, 500, -1), 0);
  assert.equal(stepFrom(stops, 1600, 1), null);
  assert.equal(stepFrom(stops, 0, -1), null);
  assert.equal(nearestStop(stops, 1100), 800);
});

type Event = { delta: number; time: number };
const every = (gap: number, deltas: number[]): Event[] => deltas.map((delta, i) => ({ delta, time: 1000 + i * gap }));

/* Feeds events and returns the steps taken. The page is busy for `glide` ms after each step. */
function playAll(events: Event[], glide = 800) {
  const wheel = new WheelGesture();
  let free = -Infinity;
  let steps = 0;
  for (const { delta, time } of events) {
    const step = wheel.feed(delta, time, time < free);
    if (!step) continue;
    steps += step;
    free = time + glide;
  }
  return steps;
}
const play = (deltas: number[], gap = 16, glide = 800) => playAll(every(gap, deltas), glide);

test("one turn of the wheel is one slide, whatever the mouse is set to", () => {
  for (const size of [4, 40, 100, 120, 600]) assert.equal(play([size]), 1, `wheel delta ${size}`);
  for (const size of [40, 100, 600]) assert.equal(play(Array(6).fill(size), 30), 1, `fast turn, wheel delta ${size}`);
  assert.equal(play(Array(3).fill(-120), 30), -1);
});

test("a touchpad flick is one slide, however hard, and its glide afterwards adds none", () => {
  for (const peak of [12, 60, 300]) {
    const rise = [0.1, 0.3, 0.7, 1].map((share) => share * peak);
    const fall = Array.from({ length: 110 }, (_, i) => peak * 0.96 ** i);
    assert.equal(play([...rise, ...fall]), 1, `peak ${peak}`);
  }
});

test("a second flick counts once the page has come to rest, also while the first still sends events", () => {
  const flick = [10, 40, 80, ...Array.from({ length: 60 }, (_, i) => 80 * 0.95 ** i)];
  assert.equal(play([...flick, ...flick]), 2);
  /* While the page is still turning, it does not. */
  assert.equal(play([...flick.slice(0, 20), ...flick]), 1);
});

test("a wheel that keeps turning is one slide, however long, fast or slow", () => {
  for (const gap of [8, 30, 90, 200]) for (const size of [4, 100, 600]) assert.equal(play(Array(200).fill(size), gap), 1, `every ${gap} ms, wheel delta ${size}`);
  /* The same by the page, as some mice and settings scroll. */
  assert.equal(play(Array(12).fill(900), 60), 1);
});

test("a wheel that is turned again after a pause goes to the next slide", () => {
  const turns = [0, 1100, 2200].flatMap((from) => every(40, [100, 100, 100]).map(({ delta, time }) => ({ delta, time: time + from })));
  assert.equal(playAll(turns), 3);
});

test("a long scroll with two fingers that slows down and speeds up a little is one slide", () => {
  const wavy = Array.from({ length: 400 }, (_, i) => 40 + 14 * Math.sin(i / 15));
  assert.equal(play(wavy, 8), 1);
});

test("turning back goes back, once the page has come to rest", () => {
  assert.equal(play([100, 100, -100], 30), 1);
  assert.equal(playAll([...every(30, [100, 100]), { delta: -100, time: 2200 }]), 0);
});

/* A browser that is busy makes one event of several: their sizes added up, at the time of the last. */
function merged(events: Event[], most: number, random: () => number) {
  const out: Event[] = [];
  for (let i = 0; i < events.length; ) {
    const group = events.slice(i, i + 1 + Math.floor(random() * most));
    out.push({ delta: group.reduce((sum, { delta }) => sum + delta, 0), time: group[group.length - 1].time });
    i += group.length;
  }
  return out;
}
const glideOff = (peak: number) => [0.1, 0.3, 0.7, 1].map((share) => share * peak).concat(Array.from({ length: 150 }, (_, i) => peak * 0.97 ** i));

test("a flick is one slide when the browser merges some of its events", () => {
  for (let seed = 1; seed <= 200; seed++) {
    const random = seeded(seed * 7919);
    for (const peak of [12, 60, 300]) assert.equal(playAll(merged(every(8, glideOff(peak)), 1 + (seed % 5), random)), 1, `peak ${peak}, seed ${seed}`);
  }
});

test("a flick is one slide when its events come at uneven times", () => {
  for (let seed = 1; seed <= 200; seed++) {
    const random = seeded(seed * 7919);
    const uneven = every(8, glideOff(60)).map(({ delta, time }) => ({ delta, time: time + random() * 6 }));
    assert.equal(playAll(merged(uneven, 3, random)), 1, `seed ${seed}`);
  }
});

test("a second flick counts when the browser merges some of its events", () => {
  for (let seed = 1; seed <= 200; seed++) {
    const random = seeded(seed * 7919);
    const twice = [...glideOff(60).slice(0, 110), ...glideOff(60)];
    assert.equal(playAll(merged(every(8, twice), 3, random)), 2, `seed ${seed}`);
  }
});

test("a window lower than the overlap between stops still gets its stops", () => {
  const blocks = [{ top: 0, height: 1900 }];
  for (const screen of [96, 90, 1, 0]) {
    const stops = layoutStops(blocks, screen, 96, 1900 - screen);
    assert.equal(stops.at(-1), 1900 - screen);
    assert.ok(stops.length <= 1901, `${stops.length} stops at a height of ${screen}`);
    for (let i = 1; i < stops.length; i++) assert.ok(stops[i] > stops[i - 1] && stops[i] - stops[i - 1] <= Math.max(screen, 1));
  }
});

test("a low window is crossed in steps of half its height, not pixel by pixel", () => {
  const stops = layoutStops([{ top: 0, height: 1000 }], 100, 96, 900);
  assert.deepEqual(stops, [0, 50, 100, 150, 200, 250, 300, 350, 400, 450, 500, 550, 600, 650, 700, 750, 800, 850, 900]);
});
