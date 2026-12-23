import { decode, encode, type Key, messageOf } from "./can.ts";
import { drive, type Sample } from "./car.ts";

/*
 * The Python telemetry logger, redrawn for the browser and cut down to one
 * screen: six signals, a plot of the one that is picked, and the CAN frame that
 * its number comes out of (can.ts). The logger's own simulated car feeds it
 * (car.ts). Colours are custom properties in app/demos.css.
 *
 * mountLogger(root) builds it inside root and returns a function that removes
 * it again.
 */

/* Seconds that the plot shows, and between two readings. */
const SPAN = 30;
const STEP = 0.05;
/* The car has been driving for this long, so that the plot is full from the start. */
const BEFORE = 47;

type Signal = { key: Key; name: string; unit: string; digits: number; ticks: number[]; beside?: { key: Key; name: string } };
const TORQUE = { unit: "N·m", digits: 0, ticks: [-750, -500, -250, 0, 250, 500, 750] };
/* Names and units as in signals.yaml. The ticks hold everything that the simulated car does, so the scales never jump. */
export const SIGNALS: Signal[] = [
  { key: "speed", name: "Ego vehicle speed", unit: "km/h", digits: 1, ticks: [0, 30, 60, 90], beside: { key: "target", name: "Target speed" } },
  { key: "accelerator", name: "Accelerator pedal", unit: "%", digits: 1, ticks: [0, 25, 50, 75, 100] },
  { key: "brake", name: "Brake pedal pressure", unit: "bar", digits: 1, ticks: [0, 20, 40, 60, 80] },
  { key: "front", name: "Front wheel torque", ...TORQUE, beside: { key: "rear", name: "Rear wheel torque" } },
  { key: "rear", name: "Rear wheel torque", ...TORQUE, beside: { key: "front", name: "Front wheel torque" } },
  { key: "gap", name: "Lead vehicle distance", unit: "m", digits: 1, ticks: [0, 10, 20, 30, 40] },
];
const PAD = { left: 52, right: 14, top: 12, bottom: 32 };

const hex = (value: number, digits: number) => value.toString(16).toUpperCase().padStart(digits, "0");
const idOf = (key: Key) => `0x${hex(messageOf(key).id, 3)}`;
const text = (value: number, digits: number) => {
  const shown = Math.abs(value).toFixed(digits);
  return (value < 0 && Number(shown) ? "−" : "") + shown;
};

const ICONS = {
  pause: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 3h3v10H4zM9 3h3v10H9z" fill="currentColor"/></svg>Pause',
  play: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 2.8v10.4L13 8z" fill="currentColor"/></svg>Play',
};

const template = `
  <div class="log-head">
    <h2>Python telemetry logger</h2>
    <button type="button" class="drone-pick log-play"></button>
  </div>
  <div class="log-frame">
    <div class="log-list" role="group" aria-label="Signal to plot">${SIGNALS.map(({ key, name, unit }) => `
      <button type="button" data-key="${key}"><span class="log-name">${name}</span> <code>${idOf(key)}</code> <span class="log-now"><b></b> ${unit}</span></button>`).join("")}
    </div>
    <section class="log-plot">
      <div class="log-plot-head"><h3></h3><p class="log-beside"><i></i><span></span> <b></b></p></div>
      <div><canvas tabindex="0" role="img"></canvas></div>
    </section>
    <section class="log-can" aria-label="CAN frame">
      <p class="log-id"><b></b> <span></span></p>
      <p class="log-bytes"></p>
      <p class="log-sum"><b></b> <b></b> <span></span></p>
    </section>
  </div>
  <p class="log-caption">A simulated car follows another one through traffic lights. CAN IDs and scaling are example values.</p>`;

export function mountLogger(root: HTMLElement) {
  root.innerHTML = template;
  const $ = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const car = drive(1 + Math.floor(Math.random() * 99999));
  let readings: Sample[] = [];
  let clock = 0;
  let shown = SIGNALS[0];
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

    const { key, ticks, beside } = shown;
    const [least, most] = [ticks[0], ticks[ticks.length - 1]];
    const [left, right, high, low] = [PAD.left, w - PAD.right, PAD.top, h - PAD.bottom];
    const x = (ago: number) => right - (ago / SPAN) * (right - left);
    const y = (value: number) => low - ((value - least) / (most - least)) * (low - high);

    c.lineWidth = 1;
    c.fillStyle = color("ink-2");
    c.textAlign = "right";
    /* On a low plot, only every second line, counted from zero. */
    const skip = (low - high) / (ticks.length - 1) < 26 ? 2 : 1;
    for (const tick of ticks.filter((_, i) => (i - ticks.indexOf(0)) % skip === 0)) {
      const level = Math.round(y(tick)) + 0.5;
      c.strokeStyle = color(tick ? "rule" : "ink-3");
      c.beginPath();
      c.moveTo(left, level);
      c.lineTo(right, level);
      c.stroke();
      c.fillText(text(tick, 0), left - 10, level);
    }
    c.fillText("now", right, h - 11);
    c.textAlign = "left";
    c.fillText(`−${SPAN} s`, left, h - 11);
    c.textAlign = "center";
    for (const ago of [20, 10]) c.fillText(`−${ago} s`, x(ago), h - 11);

    const trace = (id: Key) => {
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
    c.lineTo(right, y(0));
    c.lineTo(left, y(0));
    c.fillStyle = color("line");
    c.globalAlpha = 0.14;
    c.fill();
    c.globalAlpha = 1;
    if (beside) {
      trace(beside.key);
      c.strokeStyle = color("ink-2");
      c.lineWidth = 1.5;
      c.setLineDash([6, 6]);
      c.stroke();
      c.setLineDash([]);
    }
    trace(key);
    c.strokeStyle = color("line");
    c.lineWidth = 2.5;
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
  /* The number as it comes out of its frame, which is what the logger shows. */
  const read = (key: Key, reading: Sample) => {
    const message = messageOf(key);
    const bytes = encode(message, reading);
    return { message, bytes, ...decode(message, key, bytes) };
  };
  const rows = SIGNALS.map((one) => ({ one, button: $(`[data-key="${one.key}"]`), number: $(`[data-key="${one.key}"] b`) }));
  const showNumbers = () => {
    const reading = at(back ?? 0);
    for (const { one, number } of rows) write(number, text(read(one.key, reading).value, one.digits));
    const { key, name, unit, digits, beside } = shown;
    write($("h3"), `${name}, ${back === null ? `last ${SPAN} s` : `${back.toFixed(1)} s ago`}`);
    if (beside) write($(".log-beside b"), text(read(beside.key, reading).value, digits));

    const { message, bytes, start, bits, raw, factor, signed, value } = read(key, reading);
    write($(".log-id b"), `CAN ${idOf(key)}`);
    write($(".log-id span"), `${message.name}, ${message.rate} Hz`);
    const cells = $(".log-bytes");
    while (cells.children.length > bytes.length) cells.lastElementChild!.remove();
    while (cells.children.length < bytes.length) cells.append(document.createElement("code"), " ");
    bytes.forEach((byte, i) => {
      write(cells.children[i], hex(byte, 2));
      cells.children[i].classList.toggle("is-picked", i === start || i === start + 1);
    });
    write($(".log-sum b"), `0x${hex(bits, 4)} = ${text(raw, 0)},`);
    write($(".log-sum b + b"), `× ${factor} = ${text(value, -Math.log10(factor))} ${unit}`);
    write($(".log-sum span"), `Bytes ${start} and ${start + 1}, low byte first, ${signed ? "signed" : "unsigned"}`);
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
  const show = (one: Signal) => {
    shown = one;
    told = 0;
    for (const { one: other, button } of rows) button.setAttribute("aria-pressed", String(other === one));
    canvas.setAttribute("aria-label", `${one.name} over the last ${SPAN} seconds. The left and right arrow keys read a moment.`);
    $(".log-beside").hidden = !one.beside;
    write($(".log-beside span"), one.beside?.name ?? "");
    schedule();
  };
  const point = (ago: number | null) => {
    back = ago === null ? null : Math.min(SPAN, Math.max(0, ago));
    told = 0;
    schedule();
  };

  $(".log-play").onclick = () => setPlaying(!playing);
  for (const { one, button } of rows) button.onclick = () => show(one);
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
