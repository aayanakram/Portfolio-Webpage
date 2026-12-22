import { drive, type Sample } from "./car.ts";

/*
 * The Python telemetry logger, redrawn for the browser and cut down to what can
 * be read at a glance: three numbers, and one plot of the number that is
 * picked. The logger's own simulated car feeds it (car.ts). Colours are custom
 * properties in app/demos.css.
 *
 * mountLogger(root) builds it inside root and returns a function that removes
 * it again.
 */

/* Seconds that the plot shows, and between two readings. */
const SPAN = 30;
const STEP = 0.05;
/* The car has been driving for this long, so that the plot is full from the start. */
const BEFORE = 47;

type Shown = { key: "speed" | "gap" | "brake"; name: string; title: string; unit: string; top: number; ticks: number[] };
/* The tops hold everything that the simulated car does, so the scales never jump. */
export const SHOWN: Shown[] = [
  { key: "speed", name: "Speed", title: "Speed", unit: "km/h", top: 90, ticks: [0, 30, 60, 90] },
  { key: "gap", name: "Gap ahead", title: "Gap to the car ahead", unit: "m", top: 33, ticks: [0, 10, 20, 30] },
  { key: "brake", name: "Brake", title: "Brake pressure", unit: "bar", top: 80, ticks: [0, 40, 80] },
];
const PAD = { left: 44, right: 12, top: 12, bottom: 32 };

const ICONS = {
  pause: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 3h3v10H4zM9 3h3v10H9z" fill="currentColor"/></svg>Pause',
  play: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 2.8v10.4L13 8z" fill="currentColor"/></svg>Play',
};

const template = `
  <div class="log-head">
    <h2>Python telemetry logger</h2>
    <button type="button" class="drone-pick log-play"></button>
  </div>
  <div class="log-tiles" role="group" aria-label="Number to plot">${SHOWN.map(({ key, name, unit }) => `
    <button type="button" class="log-tile" data-key="${key}">${name} <span><b></b> ${unit}</span></button>`).join("")}
  </div>
  <div class="log-frame">
    <div class="log-plot-head"><h3></h3><p class="log-target"><i></i>Target speed</p></div>
    <div class="log-plot"><canvas tabindex="0" role="img"></canvas></div>
  </div>
  <p class="log-caption">A simulated car follows another one through traffic lights.</p>`;

export function mountLogger(root: HTMLElement) {
  root.innerHTML = template;
  const $ = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const car = drive(1 + Math.floor(Math.random() * 99999));
  let readings: Sample[] = [];
  let clock = 0;
  let shown = SHOWN[0];
  let playing = !still;
  /* Seconds before now that the pointer or the arrow keys are at. */
  let back: number | null = null;

  const advance = (seconds: number) => {
    clock += seconds;
    while (!readings.length || clock - readings[readings.length - 1].time >= STEP) {
      car.step(STEP / 2);
      car.step(STEP / 2);
      readings.push(car.read());
    }
    if (readings.length > (SPAN / STEP) * 1.5) readings = readings.slice(-SPAN / STEP - 2);
  };
  for (let i = 0; i < BEFORE * 20; i++) advance(STEP);
  const at = (ago: number) => readings[Math.max(0, Math.min(readings.length - 1, Math.round((clock - ago - readings[0].time) / STEP)))];

  /* ---------- the plot ---------- */

  const canvas = $<HTMLCanvasElement>("canvas");
  let color: (name: string) => string;
  let font = "";

  const draw = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const [width, height] = [Math.round(w * ratio), Math.round(h * ratio)];
    if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
    const c = canvas.getContext("2d")!;
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    c.clearRect(0, 0, w, h);
    c.font = font;
    c.lineJoin = c.lineCap = "round";
    c.textBaseline = "middle";

    const { key, top, ticks } = shown;
    const [left, right, high, low] = [PAD.left, w - PAD.right, PAD.top, h - PAD.bottom];
    const x = (ago: number) => right - (ago / SPAN) * (right - left);
    const y = (value: number) => low - (value / top) * (low - high);

    c.lineWidth = 1;
    c.fillStyle = color("ink-2");
    c.textAlign = "right";
    for (const tick of ticks) {
      const level = Math.round(y(tick)) + 0.5;
      c.strokeStyle = color("rule");
      c.beginPath();
      c.moveTo(left, level);
      c.lineTo(right, level);
      c.stroke();
      c.fillText(`${tick}`, left - 10, level);
    }
    c.fillText("Now", w - 4, h - 11);
    c.textAlign = "left";
    c.fillText(`${SPAN} seconds ago`, left, h - 11);

    const trace = (id: "target" | typeof key) => {
      c.beginPath();
      let pen = false;
      for (const reading of readings) {
        const ago = clock - reading.time;
        if (ago > SPAN) continue;
        if (pen) c.lineTo(x(Math.max(0, ago)), y(reading[id]));
        else c.moveTo(x(ago), y(reading[id]));
        pen = true;
      }
    };
    trace(key);
    c.lineTo(right, low);
    c.lineTo(left, low);
    c.fillStyle = color("line");
    c.globalAlpha = 0.14;
    c.fill();
    c.globalAlpha = 1;
    if (key === "speed") {
      trace("target");
      c.strokeStyle = color("ink-2");
      c.lineWidth = 1.5;
      c.setLineDash([6, 6]);
      c.stroke();
      c.setLineDash([]);
    }
    trace(key);
    c.strokeStyle = color("line");
    c.lineWidth = 3;
    c.stroke();

    const place = x(back ?? 0);
    if (back !== null) {
      c.beginPath();
      c.moveTo(place, high);
      c.lineTo(place, low);
      c.strokeStyle = color("ink-2");
      c.lineWidth = 1;
      c.stroke();
    }
    c.beginPath();
    c.arc(place, y(at(back ?? 0)[key]), 5, 0, 7);
    c.fillStyle = color("line");
    c.fill();
    c.strokeStyle = color("surface");
    c.lineWidth = 2;
    c.stroke();
  };

  /* ---------- the numbers ---------- */

  const write = (element: Element, words: string) => {
    if (element.textContent !== words) element.textContent = words;
  };
  const tiles = SHOWN.map((one) => ({ one, button: $(`[data-key="${one.key}"]`), number: $(`[data-key="${one.key}"] b`) }));
  const showNumbers = () => {
    const reading = at(back ?? 0);
    for (const { one, number } of tiles) write(number, reading[one.key].toFixed(0));
    write($("h3"), `${shown.title}, ${back === null ? `last ${SPAN} seconds` : `${back.toFixed(0)} seconds ago`}`);
  };

  /* ---------- running it ---------- */

  let frame = 0;
  let [last, told] = [0, 0];
  const tick = (now: number) => {
    frame = 0;
    if (playing) {
      schedule();
      /* Thirty pictures a second are enough. */
      if (last && now - last < 30) return;
      advance(Math.min(0.1, last ? (now - last) / 1000 : 0));
    }
    last = now;
    draw();
    /* Numbers that change faster than this cannot be read. */
    if (!playing || back !== null || now - told > 300) {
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
  const show = (one: Shown) => {
    shown = one;
    told = 0;
    for (const { one: other, button } of tiles) button.setAttribute("aria-pressed", String(other === one));
    canvas.setAttribute("aria-label", `${one.title} over the last ${SPAN} seconds. The left and right arrow keys read a moment.`);
    $(".log-target").hidden = one.key !== "speed";
    schedule();
  };
  const point = (ago: number | null) => {
    back = ago === null ? null : Math.min(SPAN, Math.max(0, ago));
    told = 0;
    schedule();
  };

  $(".log-play").onclick = () => setPlaying(!playing);
  for (const { one, button } of tiles) button.onclick = () => show(one);
  canvas.onpointermove = ({ offsetX }) => point(((canvas.clientWidth - PAD.right - offsetX) / (canvas.clientWidth - PAD.left - PAD.right)) * SPAN);
  canvas.onpointerleave = canvas.onblur = () => point(null);
  canvas.onkeydown = (event) => {
    const way = { ArrowLeft: 1, ArrowRight: -1 }[event.key];
    if (!way) return;
    event.preventDefault();
    point((back ?? 0) + way);
  };
  const wake = () => (last = 0);
  document.addEventListener("visibilitychange", wake);

  const sizes = new ResizeObserver(schedule);
  sizes.observe(canvas);
  const restyle = () => {
    const style = getComputedStyle($(".log-frame"));
    const found = new Map<string, string>();
    color = (name) => {
      if (!found.has(name)) found.set(name, style.getPropertyValue(`--${name}`).trim());
      return found.get(name)!;
    };
    font = `14px ${getComputedStyle(root).fontFamily}`;
    schedule();
  };
  const theme = new MutationObserver(restyle);
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

  restyle();
  show(shown);
  setPlaying(playing);

  return () => {
    cancelAnimationFrame(frame);
    document.removeEventListener("visibilitychange", wake);
    sizes.disconnect();
    theme.disconnect();
    root.innerHTML = "";
  };
}
