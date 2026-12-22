import { drive, SIGNALS, type Sample, type Signal } from "./car.ts";
import { ahead, CAR, gapTo, LANE, SENSORS, traffic, type Scene, type Track } from "./traffic.ts";

/*
 * The Python telemetry logger, redrawn for the browser: its Driving tab, its
 * Sensors tab and its list of signals, fed by the logger's own simulation
 * (car.ts and traffic.ts). Colours are custom properties in app/demos.css.
 *
 * mountLogger(root) builds it inside root and returns a function that removes
 * it again.
 */

const TABS = { driving: "Driving", sensors: "Sensors", signals: "Signals" };
type Tab = keyof typeof TABS;

/* Seconds that the plots show, and between two readings. */
const SPAN = 30;
const STEP = 0.05;
/* The car has been driving for this long, so that the plots are full from the start. */
const BEFORE = 47;

type Plot = { id: string; title: string; unit: string; range: [number, number]; ticks: number[]; lines: string[]; limit?: string };
/* One unit for each plot. The ranges hold everything that the simulated car does, so the scales never jump. */
const PLOTS: Plot[] = [
  { id: "speed", title: "Speed", unit: "km/h", range: [0, 90], ticks: [0, 30, 60, 90], lines: ["speed", "target"], limit: "set" },
  { id: "gap", title: "Distance", unit: "m", range: [0, 33], ticks: [0, 10, 20, 30], lines: ["gap"] },
  { id: "torque", title: "Wheel torque", unit: "N·m", range: [-750, 550], ticks: [-500, 0, 500], lines: ["front", "rear"] },
];
const BARS: [key: string, full: number][] = [["accelerator", 100], ["brake", 80]];
const COLUMNS = [["ID"], ["Type"], ["Ahead", "m"], ["Left", "m"], ["Speed", "km/h"], ["Closing", "km/h"]];
const PAD = { left: 40, right: 10, top: 8, bottom: 8, times: 22 };

const signal = Object.fromEntries(SIGNALS.map((one) => [one.key, one])) as Record<string, Signal>;
const groups = [...new Set(SIGNALS.map(({ group }) => group))];
const text = (value: number, digits: number) => {
  const shown = Math.abs(value).toFixed(digits);
  return (value < 0 && Number(shown) ? "−" : "") + shown;
};

const ICONS = {
  pause: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 3h3v10H4zM9 3h3v10H9z" fill="currentColor"/></svg>Pause',
  play: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 2.8v10.4L13 8z" fill="currentColor"/></svg>Play',
};
const ABOUT: Record<Tab, string> = {
  driving: "It follows another car through traffic lights. Point at a plot to read any moment.",
  sensors: "Traffic round the car, and what its radars and camera pick up.",
  signals: "Every signal now, and its lowest and highest value of the last 30 seconds.",
};

const key = (id: string, limit = false) =>
  `<button type="button" class="log-key" data-key="${id}" aria-pressed="true"><i${limit ? ' class="is-limit"' : ` style="background:var(--c-${id})"`}></i>${signal[id].name} <b data-value="${id}"></b></button>`;
const plot = ({ id, title, unit, lines, limit }: Plot) => `
  <section class="log-plot" data-plot="${id}">
    <div class="log-plot-head"><h3>${title} <span>${unit}</span></h3>${lines.map((line) => key(line)).join("")}${limit ? key(limit, true) : ""}</div>
    <div><canvas tabindex="0" role="img" aria-label="${title} over the last ${SPAN} seconds. The left and right arrow keys read a moment."></canvas></div>
  </section>`;
const bar = ([id]: (typeof BARS)[number]) => `
  <div class="log-bar"><p>${signal[id].name}</p><div class="log-track"><i data-bar="${id}"></i></div><p class="log-now"><b data-value="${id}"></b> ${signal[id].unit}</p></div>`;
const table = (group: string) => `
  <table><thead><tr><th scope="col">${group}</th><th scope="col">Now</th><th scope="col">Lowest</th><th scope="col">Highest</th></tr></thead><tbody>${SIGNALS.filter((one) => one.group === group)
    .map(({ key: id, name, unit }) => `<tr><th scope="row">${name} <span>${unit}</span></th><td data-now="${id}"></td><td data-low="${id}"></td><td data-high="${id}"></td></tr>`)
    .join("")}</tbody></table>`;

const template = `
  <div class="log-head">
    <h2>Python telemetry logger</h2>
    <div class="log-tabs" role="group" aria-label="Tabs of the logger">${Object.entries(TABS).map(([id, name]) => `<button type="button" class="drone-pick" data-tab="${id}">${name}</button>`).join("")}</div>
    <button type="button" class="drone-pick log-play"></button>
  </div>
  <div class="log-frame">
    <div class="log-driving" data-panel="driving">
      <div class="log-plots">${PLOTS.map(plot).join("")}</div>
      <section class="log-pedals" aria-label="Pedals">${BARS.map(bar).join("")}</section>
    </div>
    <div class="log-sensors" data-panel="sensors">
      <div class="log-road">
        <canvas role="img" aria-label="The car from above, with the view of each sensor and the vehicles around it"></canvas>
        <p class="log-gap">Gap to vehicle ahead <b></b></p>
        <ul class="log-legend">
          <li><i class="is-track"></i>Tracked vehicle</li><li><i class="is-ahead"></i>Vehicle ahead</li>
          ${SENSORS.slice(0, 3).map(({ id, name }) => `<li><i style="background:var(--s-${id})"></i>${name}</li>`).join("")}
        </ul>
      </div>
      <div class="log-tracks"><table><thead><tr>${COLUMNS.map(([name, unit]) => `<th scope="col">${name}${unit ? ` <span>${unit}</span>` : ""}</th>`).join("")}</tr></thead><tbody></tbody></table></div>
    </div>
    <div class="log-signals" data-panel="signals">${groups.map(table).join("")}</div>
  </div>
  <p class="log-caption"><b>Simulated car</b> <span></span> It runs on the logger's own simulation. A real car sends the numbers over CAN and ROS 2.</p>`;

export function mountLogger(root: HTMLElement) {
  root.innerHTML = template;
  const $ = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const $$ = (selector: string) => [...root.querySelectorAll<HTMLElement>(selector)];
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const seed = 1 + Math.floor(Math.random() * 99999);

  const car = drive(seed);
  const move = traffic(seed);
  let readings: Sample[] = [];
  let scene: Scene = { speed: 0, tracks: [], hits: [] };
  /* What the sensors hit is kept for a tenth of a second, or it flickers. */
  let hits = { of: scene.hits, until: 0 };
  let [clock, travelled] = [0, 0];

  let tab: Tab = "driving";
  let playing = !still;
  /* Seconds before now that the pointer or the arrow keys are at. */
  let back: number | null = null;
  const hidden = new Set<string>();

  const advance = (seconds: number) => {
    clock += seconds;
    while (!readings.length || clock - readings[readings.length - 1].time >= STEP) {
      car.step(STEP / 2);
      car.step(STEP / 2);
      readings.push(car.read());
    }
    if (readings.length > (SPAN / STEP) * 1.5) readings = readings.slice(-SPAN / STEP - 2);
    scene = move(seconds);
    travelled += scene.speed * seconds;
    if (clock >= hits.until) hits = { of: scene.hits, until: clock + 0.1 };
  };
  for (let i = 0; i < BEFORE * 20; i++) advance(STEP);

  /* ---------- colours and sizes ---------- */

  let color: (name: string) => string;
  const readColors = () => {
    const style = getComputedStyle($(".log-frame"));
    const found = new Map<string, string>();
    color = (name) => {
      if (!found.has(name)) found.set(name, style.getPropertyValue(`--${name}`).trim());
      return found.get(name)!;
    };
  };
  const ink = (strength: number) => `rgb(${color("ink-rgb")} / ${Math.min(1, strength * Number(color("ink-gain")))})`;
  let font = "";

  /* Clears a canvas and returns its context in CSS pixels, or nothing while it is out of sight. */
  const begin = (canvas: HTMLCanvasElement) => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return null;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const [width, height] = [Math.round(w * ratio), Math.round(h * ratio)];
    if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
    const c = canvas.getContext("2d")!;
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    c.clearRect(0, 0, w, h);
    c.font = font;
    c.lineJoin = c.lineCap = "round";
    return { c, w, h };
  };

  /* ---------- the Driving tab ---------- */

  const at = (ago: number) => {
    const from = readings[0].time;
    return readings[Math.max(0, Math.min(readings.length - 1, Math.round((clock - ago - from) / STEP)))];
  };

  const plots = PLOTS.map((shown, i) => ({ ...shown, canvas: $<HTMLCanvasElement>(`[data-plot="${shown.id}"] canvas`), last: i === PLOTS.length - 1 }));

  const drawPlot = ({ canvas, range, ticks, lines, limit, last }: (typeof plots)[number]) => {
    const picture = begin(canvas);
    if (!picture) return;
    const { c, w, h } = picture;
    const [left, right, top, bottom] = [PAD.left, w - PAD.right, PAD.top, h - (last ? PAD.times : PAD.bottom)];
    const x = (ago: number) => right - (ago / SPAN) * (right - left);
    const y = (value: number) => bottom - ((value - range[0]) / (range[1] - range[0])) * (bottom - top);
    const rule = (...ends: [number, number, number, number]) => {
      c.beginPath();
      c.moveTo(ends[0], ends[1]);
      c.lineTo(ends[2], ends[3]);
      c.stroke();
    };

    c.lineWidth = 1;
    c.fillStyle = color("ink-3");
    c.textBaseline = "middle";
    c.textAlign = "right";
    for (const tick of ticks) {
      const height = Math.round(y(tick)) + 0.5;
      c.strokeStyle = ink(tick ? 0.12 : 0.26);
      rule(left, height, right, height);
      c.fillText(text(tick, 0), left - 8, height);
    }
    if (last) {
      c.textAlign = "center";
      for (const ago of [30, 20, 10]) c.fillText(`−${ago} s`, Math.max(x(ago), left + 8), h - 7);
      c.textAlign = "right";
      c.fillText("now", w - 2, h - 7);
    }

    const line = (id: string) => {
      c.beginPath();
      let pen = false;
      for (const reading of readings) {
        const ago = clock - reading.time;
        if (ago > SPAN) continue;
        if (pen) c.lineTo(x(Math.max(0, ago)), y(reading[id]));
        else c.moveTo(x(ago), y(reading[id]));
        pen = true;
      }
      c.stroke();
    };
    if (limit && !hidden.has(limit)) {
      c.strokeStyle = color("ink-2");
      c.lineWidth = 1.5;
      c.setLineDash([6, 4]);
      line(limit);
      c.setLineDash([]);
    }
    const drawn = lines.filter((id) => !hidden.has(id));
    c.lineWidth = 2;
    /* The first line is the one that matters most, so it lies on top. */
    for (const id of [...drawn].reverse()) {
      c.strokeStyle = color(`c-${id}`);
      line(id);
    }

    if (back !== null) {
      c.strokeStyle = ink(0.5);
      c.lineWidth = 1;
      rule(x(back), top, x(back), bottom);
      if (last) {
        const label = `−${back.toFixed(1)} s`;
        const wide = c.measureText(label).width + 12;
        const middle = Math.min(Math.max(x(back), left + wide / 2), w - wide / 2);
        c.fillStyle = color("surface");
        c.fillRect(middle - wide / 2, bottom + 4, wide, 18);
        c.fillStyle = color("ink");
        c.textAlign = "center";
        c.fillText(label, middle, h - 7);
      }
    }
    const marked = at(back ?? 0);
    for (const id of [...drawn].reverse()) {
      c.beginPath();
      c.arc(x(back ?? 0), y(marked[id]), 4, 0, 7);
      c.fillStyle = color(`c-${id}`);
      c.fill();
      c.strokeStyle = color("surface");
      c.lineWidth = 2;
      c.stroke();
    }
  };

  /* ---------- the Sensors tab ---------- */

  const road = $<HTMLCanvasElement>(".log-road canvas");

  const drawRoad = () => {
    const picture = begin(road);
    if (!picture) return;
    const { c, w, h } = picture;
    /* The road runs along the longer side. */
    const across = w > h;
    const scale = across ? w / 134 : h / 98;
    const [cx, cy] = across ? [w * 0.24, h / 2] : [w / 2, h * 0.72];
    const place = (x: number, y: number): [number, number] => (across ? [cx + x * scale, cy - y * scale] : [cx - y * scale, cy - x * scale]);
    const turn = across ? 0 : -Math.PI / 2;

    c.textBaseline = "middle";
    c.textAlign = "center";
    c.lineWidth = 1;
    for (let r = 10; r * scale < Math.hypot(w, h); r += 10) {
      c.beginPath();
      c.arc(cx, cy, r * scale, 0, 7);
      c.strokeStyle = ink(0.09);
      c.stroke();
    }

    for (const { id, x, y, yaw, view, reach } of SENSORS) {
      const [px, py] = place(x, y);
      c.beginPath();
      c.moveTo(px, py);
      c.arc(px, py, reach * scale, turn - yaw - view / 2, turn - yaw + view / 2);
      c.closePath();
      c.strokeStyle = c.fillStyle = color(`s-${id}`);
      c.globalAlpha = 0.1;
      c.fill();
      c.globalAlpha = 0.45;
      c.stroke();
    }
    c.globalAlpha = 1;

    /* Three lanes, whose dashes go by as fast as the car drives. */
    c.lineCap = "butt";
    c.lineWidth = 1.5;
    c.strokeStyle = ink(0.34);
    for (const y of [1.5, 0.5, -0.5, -1.5]) {
      c.setLineDash(Math.abs(y) < 1 ? [3 * scale, 6 * scale] : []);
      c.lineDashOffset = (travelled % 9) * scale;
      c.beginPath();
      c.moveTo(...place(-130, y * LANE));
      c.lineTo(...place(130, y * LANE));
      c.stroke();
    }
    c.setLineDash([]);

    c.fillStyle = color("ink-3");
    for (const r of [20, 40, 60, 80]) {
      const [x, y] = place(r * Math.cos(0.42), -r * Math.sin(0.42));
      if (x < w - 20 && y < h - 12) c.fillText(`${r} m`, x, y);
    }

    const box = ({ x, y, length, width, heading }: Pick<Track, "x" | "y" | "length" | "width" | "heading">) => {
      c.save();
      c.translate(...place(x, y));
      c.rotate(turn - heading);
      c.beginPath();
      c.roundRect((-length * scale) / 2, (-width * scale) / 2, length * scale, width * scale, 3);
      c.restore();
    };
    const lead = ahead(scene.tracks);
    c.textAlign = across ? "left" : "center";
    for (const track of scene.tracks) {
      c.strokeStyle = c.fillStyle = track === lead ? color("s-ahead") : color("ink");
      box(track);
      c.globalAlpha = 0.25;
      c.fill();
      c.globalAlpha = 1;
      c.lineWidth = 1.75;
      c.stroke();
      const [x, y] = place(track.x + track.length / 2, track.y);
      c.fillStyle = color("ink-2");
      c.fillText(`${track.id}`, across ? x + 7 : x, across ? y : y - 9);
    }
    for (const { sensor, x, y } of hits.of) {
      c.beginPath();
      c.arc(...place(x, y), 2.6, 0, 7);
      c.fillStyle = color(`s-${sensor}`);
      c.fill();
    }
    c.fillStyle = color("body");
    box({ x: 0, y: 0, ...CAR, heading: 0 });
    c.fill();
  };

  /* ---------- numbers ---------- */

  const write = (element: Element, words: string) => {
    if (element.textContent !== words) element.textContent = words;
  };
  const values = $$("[data-value]").map((element) => ({ element, ...signal[element.dataset.value!] }));
  const bars = BARS.map(([id, full]) => ({ id, full, element: $(`[data-bar="${id}"]`) }));
  const cells = SIGNALS.map((one) => ({ ...one, now: $(`[data-now="${one.key}"]`), low: $(`[data-low="${one.key}"]`), high: $(`[data-high="${one.key}"]`) }));
  const rows = $(".log-tracks tbody");

  const showNumbers = () => {
    if (tab === "driving") {
      const reading = at(back ?? 0);
      for (const { element, key: id, digits } of values) write(element, text(reading[id], digits));
    } else if (tab === "sensors") {
      const lead = ahead(scene.tracks);
      write($(".log-gap b"), lead ? `${gapTo(lead).toFixed(0)} m` : "None");
      const tracks = [...scene.tracks].sort((a, b) => a.id - b.id);
      while (rows.children.length > tracks.length) rows.lastElementChild!.remove();
      while (rows.children.length < tracks.length) rows.insertAdjacentHTML("beforeend", `<tr>${"<td></td>".repeat(COLUMNS.length)}</tr>`);
      tracks.forEach((track, i) => {
        const row = rows.children[i];
        row.classList.toggle("is-ahead", track === lead);
        [`${track.id}`, track.kind, text(track.x, 0), text(track.y, 1), text(track.speed * 3.6, 0), text(track.closing * 3.6, 0)].forEach((words, k) => write(row.children[k], words));
      });
    } else {
      const shown = readings.slice(-SPAN / STEP);
      for (const { key: id, digits, now, low, high } of cells) {
        const all = shown.map((reading) => reading[id]);
        write(now, text(all[all.length - 1], digits));
        write(low, text(Math.min(...all), digits));
        write(high, text(Math.max(...all), digits));
      }
    }
  };

  const draw = () => {
    if (tab === "sensors") return drawRoad();
    if (tab === "signals") return;
    plots.forEach(drawPlot);
    const reading = at(back ?? 0);
    for (const { id, full, element } of bars) element.style.setProperty("--level", String(Math.min(1, reading[id] / full)));
  };

  /* ---------- running it ---------- */

  let frame = 0;
  let [last, drawn, told] = [0, 0, 0];
  const tick = (now: number) => {
    frame = 0;
    if (playing) {
      schedule();
      /* Thirty pictures a second are enough. */
      if (now - drawn < 30) return;
      advance(Math.min(0.1, last ? (now - last) / 1000 : 0));
    }
    last = drawn = now;
    draw();
    /* Numbers that change faster than this cannot be read. */
    if (!playing || back !== null || now - told > 200) {
      showNumbers();
      told = now;
    }
  };
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(tick);
  };

  const setPlaying = (value: boolean) => {
    playing = value;
    last = 0;
    $(".log-play").innerHTML = value ? ICONS.pause : ICONS.play;
    schedule();
  };
  const setTab = (value: Tab) => {
    tab = value;
    back = null;
    told = 0;
    for (const button of $$("[data-tab]")) button.setAttribute("aria-pressed", String(button.dataset.tab === tab));
    for (const panel of $$("[data-panel]")) panel.hidden = panel.dataset.panel !== tab;
    write($(".log-caption span"), ABOUT[tab]);
    schedule();
  };

  const stop = new AbortController();
  const on = (target: EventTarget, type: string, handler: (event: never) => void) => target.addEventListener(type, handler as EventListener, { signal: stop.signal });

  on(root, "click", ({ target }: MouseEvent) => {
    const button = (target as Element).closest("button");
    if (!button) return;
    if (button.dataset.tab) setTab(button.dataset.tab as Tab);
    else if (button.dataset.key) {
      const id = button.dataset.key;
      if (!hidden.delete(id)) hidden.add(id);
      button.setAttribute("aria-pressed", String(!hidden.has(id)));
      schedule();
    } else if (button.matches(".log-play")) setPlaying(!playing);
  });

  const point = (ago: number | null) => {
    back = ago === null ? null : Math.min(SPAN, Math.max(0, ago));
    told = 0;
    schedule();
  };
  for (const { canvas } of plots) {
    on(canvas, "pointermove", ({ offsetX }: PointerEvent) => point(((canvas.clientWidth - PAD.right - offsetX) / (canvas.clientWidth - PAD.left - PAD.right)) * SPAN));
    on(canvas, "pointerleave", () => point(null));
    on(canvas, "blur", () => point(null));
    on(canvas, "keydown", (event: KeyboardEvent) => {
      const way = { ArrowLeft: 1, ArrowRight: -1 }[event.key];
      if (!way) return;
      event.preventDefault();
      point((back ?? 0) + way * 0.5);
    });
  }
  on(document, "visibilitychange", () => (last = 0));

  const sizes = new ResizeObserver(schedule);
  for (const canvas of root.querySelectorAll("canvas")) sizes.observe(canvas);
  const restyle = () => {
    readColors();
    font = `12px ${getComputedStyle(root).fontFamily}`;
    schedule();
  };
  const theme = new MutationObserver(restyle);
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

  restyle();
  setTab("driving");
  setPlaying(playing);

  return () => {
    cancelAnimationFrame(frame);
    stop.abort();
    sizes.disconnect();
    theme.disconnect();
    root.innerHTML = "";
  };
}
