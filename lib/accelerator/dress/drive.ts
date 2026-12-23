/*
 * A drive that repeats: the car comes up behind a slower one, lets a van go by,
 * changes lane to overtake, comes back, and stops at a crossing for somebody on
 * foot until the light is green. Everything follows from the time alone, so the
 * way ahead can be drawn before the car gets there. Lengths are in the car
 * model's millimetres, a tenth of the real ones, and times in seconds.
 */

/* The width of a lane. There are three, and the car starts in the middle one. */
export const LANE = 350;
const LAP = 26;
const STEP = 1 / 60;

/* Speed, and place across the road with right as positive, at certain times. Between them both change smoothly. */
const SPEED: [time: number, value: number][] = [[0, 900], [3.2, 900], [4.8, 640], [6, 640], [7.6, 1000], [14.8, 1000], [17.6, 0], [19.6, 0], [22.4, 900], [LAP, 900]];
const SIDE: [time: number, value: number][] = [[0, 0], [6, 0], [8.6, -LANE], [11.8, -LANE], [14.4, 0], [LAP, 0]];
/* When the light changes, and when the car begins to brake for it. */
const GREEN = 19.4;
const BRAKES = 14.6;

function along(keys: [number, number][], time: number) {
  const next = Math.max(1, keys.findIndex(([at]) => at >= time));
  const [[a, from], [b, to]] = [keys[next - 1], keys[next]];
  const t = Math.min(1, Math.max(0, (time - a) / (b - a)));
  return from + (to - from) * t * t * (3 - 2 * t);
}

/* How far the car has come at each step of a lap. */
const WAY = [0];
for (let i = 1; i <= LAP / STEP; i++) WAY.push(WAY[i - 1] + ((along(SPEED, (i - 1) * STEP) + along(SPEED, i * STEP)) / 2) * STEP);
const SPAN = WAY[WAY.length - 1];

function wayAt(time: number) {
  const i = Math.min(WAY.length - 2, Math.max(0, Math.floor(time / STEP)));
  return WAY[i] + (WAY[i + 1] - WAY[i]) * (time / STEP - i);
}

/* Where the car stops, and the middle of the crossing in front of it. */
export const STOP = wayAt(18);
export const CROSSING = STOP + 400;

export type Moment = {
  time: number;
  /* How far the car has come in this lap, and in all. */
  lap: number;
  gone: number;
  side: number;
  speed: number;
  /* Radians that the car is turned to the left. */
  turned: number;
  /* 1 while it slows down. */
  braking: number;
  /* -1 while it signals to the left, 1 to the right. */
  signal: number;
  go: boolean;
  /* 0 to 1 while it gives way to somebody. */
  caution: number;
  /* The room up to where it is going to stop. */
  stop: number;
};

const between = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

export const drive = {
  lap: LAP,

  at(total: number): Moment {
    const time = ((total % LAP) + LAP) % LAP;
    const lap = wayAt(time);
    const side = along(SIDE, time);
    const speed = along(SPEED, time);
    const across = (along(SIDE, time + 0.05) - along(SIDE, time - 0.05)) / 0.1;
    const waiting = time < GREEN;
    return {
      time,
      lap,
      gone: Math.floor(total / LAP) * SPAN + lap,
      side,
      speed,
      turned: -Math.atan2(across, Math.max(speed, 200)),
      braking: speed > along(SPEED, time + 0.1) + 2 || speed < 1 ? 1 : 0,
      signal: time > 5.2 && time < 8 ? -1 : time > 11 && time < 13.8 ? 1 : 0,
      go: time < BRAKES - 4 || time >= GREEN,
      caution: between(BRAKES - 0.4, BRAKES + 0.5, time) * (1 - between(GREEN, GREEN + 0.3, time)),
      stop: waiting ? Math.max(0, STOP - lap) : 40 + 1e4 * between(GREEN, GREEN + 2.4, time),
    };
  },

  /* Where across the road the car will be once it has come `ahead` further. */
  sideAt({ lap }: Moment, ahead: number) {
    const way = lap + ahead;
    if (way >= SPAN) return 0;
    let [low, high] = [0, WAY.length - 1];
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (WAY[middle] <= way) low = middle;
      else high = middle;
    }
    return along(SIDE, low * STEP);
  },
};

export type Agent = {
  kind: "saloon" | "van" | "person";
  /* The car has to do something about it. */
  matters: boolean;
  /* Its place: to the right of the middle lane, and ahead of the car. */
  at(moment: Moment): { right: number; ahead: number };
};

/* Drives at a steady speed, and is `ahead` of the car at a given time. One that has been left behind waits out of sight after `until`. */
const steady = (kind: Agent["kind"], matters: boolean, lane: number, speed: number, when: number, ahead: number, until = LAP): Agent => {
  const start = wayAt(when) + ahead - speed * when;
  return { kind, matters, at: ({ time, lap }) => ({ right: lane * LANE, ahead: start + speed * Math.min(time, until) - lap }) };
};

export const agents: Agent[] = [
  steady("saloon", true, 0, 520, 6, 1000, 15),
  steady("van", false, -1, 1400, 2.4, 0),
  steady("saloon", false, 1, 620, 12, 0, 15),
  /* Waits at the light in the lane beside. */
  { kind: "saloon", matters: false, at: ({ time, lap }) => ({ right: -LANE, ahead: STOP + 215 * Math.max(0, time - 19.8) ** 2 - lap }) },
  /* Crosses from the right to the left. */
  { kind: "person", matters: true, at: ({ time, lap }) => ({ right: 640 - 260 * Math.min(4.9, Math.max(0, time - 14.6)), ahead: CROSSING - lap }) },
];

/* How far the limbs of the one on foot swing, and how the body goes up and down with them. */
export function walker({ time }: Moment) {
  const moving = between(14.4, 14.8, time) * (1 - between(19.3, 19.7, time));
  const phase = time * 10.4;
  return { swing: 0.5 * Math.sin(phase) * moving, bob: 1.6 * Math.abs(Math.cos(phase)) * moving };
}
