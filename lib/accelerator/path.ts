/*
 * Turns a scroll position into the state of the accelerator. Pure functions,
 * so the scroll story can be tested without a browser.
 */
export type Span = { top: number; height: number };
export type Timeline = { arrive: number[]; leave: number[]; screen: number };
export type Moment = {
  /* 0 outside the ring at the opening, 1 inside the beam pipe at the first station. */
  flight: number;
  /* Where the camera is, counted in stations: 2.5 is halfway from the third to the fourth. */
  position: number;
  /* How far each station's object has formed, 0 to 1. */
  forms: number[];
  /* The station on screen, or -1 before the first. */
  active: number;
  /* 1 once the page has moved on to the sections after the last station. */
  dim: number;
};

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const ramp = (value: number, from: number, to: number) => clamp((value - from) / (to - from));
const smooth = (value: number) => value * value * (3 - 2 * value);

/* `stations` are page positions of the entry sections, whose text stays pinned while the camera rests. */
export function layoutTimeline(stations: Span[], screen: number): Timeline {
  const arrive = stations.map((station) => station.top);
  const leave = stations.map((station) => Math.max(station.top, station.top + station.height - screen));
  return { arrive, leave, screen };
}

export function sampleTimeline({ arrive, leave, screen }: Timeline, scroll: number): Moment {
  const last = arrive.length - 1;
  if (last < 0) return { flight: 0, position: 0, forms: [], active: -1, dim: 0 };

  let position = 0;
  let active = scroll < arrive[0] - screen * 0.5 ? -1 : 0;
  for (let i = 0; i <= last; i++) {
    if (scroll >= arrive[i]) position = i;
    if (scroll >= arrive[i] - screen * 0.5) active = i;
    if (i < last && scroll > leave[i] && scroll < arrive[i + 1]) {
      position = i + smooth(ramp(scroll, leave[i], arrive[i + 1]));
      break;
    }
  }

  const forms = arrive.map((start, i) => {
    const gather = ramp(scroll, start - screen * 0.42, start - screen * 0.02);
    const scatter = 1 - ramp(scroll, leave[i] + screen * 0.06, leave[i] + screen * 0.5);
    return Math.min(gather, scatter);
  });

  return {
    flight: smooth(ramp(scroll, 0, arrive[0])),
    position,
    forms,
    active,
    dim: ramp(scroll, leave[last] + screen * 0.2, leave[last] + screen * 0.9),
  };
}
