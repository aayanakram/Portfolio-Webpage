import assert from "node:assert/strict";
import { test } from "node:test";
import { agents, CROSSING, drive, LANE, STOP } from "../lib/accelerator/dress/drive.ts";

const times = Array.from({ length: Math.round(drive.lap * 30) }, (_, i) => i / 30);
/* Half the length and width of each, in millimetres. */
const HALF = { saloon: [243, 98], van: [270, 104], person: [32, 32] };
const CAR = [246, 99];

test("the car never touches anybody", () => {
  for (const time of times) {
    const moment = drive.at(time);
    for (const agent of agents) {
      const { right, ahead } = agent.at(moment);
      const [long, wide] = HALF[agent.kind];
      const clear = Math.max(Math.abs(ahead) - long - CAR[0], Math.abs(right - moment.side) - wide - CAR[1]);
      assert.ok(clear > 25, `${agent.kind} at ${time.toFixed(1)} s: ${clear.toFixed(0)}`);
    }
  }
});

test("it stops before the crossing while somebody is on its lane, and goes on afterwards", () => {
  const person = agents.find(({ kind }) => kind === "person")!;
  for (const time of times) {
    const moment = drive.at(time);
    const { right, ahead } = person.at(moment);
    if (Math.abs(right) < LANE / 2) assert.ok(ahead > 340, `${time}`);
    if (moment.lap > STOP - 5 && !moment.go) assert.ok(moment.lap + CAR[0] < CROSSING - 95);
  }
  assert.ok(drive.at(drive.lap - 0.1).lap > CROSSING);
});

test("others come into view and leave it out of sight", () => {
  for (const time of [0, drive.lap - 0.01]) {
    const moment = drive.at(time);
    for (const agent of agents) {
      const { ahead } = agent.at(moment);
      assert.ok(ahead > 2700 || ahead < -1050, `${agent.kind} is ${ahead.toFixed(0)} ahead at ${time}`);
    }
  }
});

test("the drive repeats without a jump", () => {
  const [end, start] = [drive.at(drive.lap - 1e-4), drive.at(drive.lap + 1e-4)];
  assert.ok(Math.abs(end.gone - start.gone) < 1);
  assert.equal(end.side, start.side);
  assert.ok(Math.abs(end.speed - start.speed) < 1);
});

test("the way that is drawn ahead is the way the car then takes", () => {
  for (const time of [5, 6.5, 7, 12, 13]) {
    const now = drive.at(time);
    const later = drive.at(time + 0.8);
    assert.ok(Math.abs(drive.sideAt(now, later.lap - now.lap) - later.side) < 6, `${time}`);
  }
});
