import { MANOEUVRES, RADAR, RATE, BUILDING, simulate, qRotate } from "./droneSim";

/*
 * The drone tracking demo shown in the project popup: a 3D field with the
 * drone flying a chosen manoeuvre, and a panel of live radar measurements.
 * The numbers come from lib/droneSim.js; this file only draws them.
 *
 * mountDroneRadar(root) builds the demo inside root and returns a function
 * that removes it again.
 */

/*
 * Colours live in app/globals.css as custom properties on .drone-frame, one set
 * for the grey light theme and one for the dark theme. The series colours were
 * checked for colour-blind separation and contrast on both surfaces.
 */
const SERIES = ["truth", "raw", "cv", "ca"];
const FALLBACK = { ink: "238 243 239", gain: 1, surface: "#18251e", body: "#e9eee9", shade: "rgb(0 0 0 / 0.35)", truth: "#f1f5f2", raw: "#5ea078", cv: "#6991c9", ca: "#c2805b" };
/* "#5ea078" to "94 160 120", so a colour can be drawn at any strength. */
const channels = (hex) => {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? [...h].map((c) => c + c).join("") : h;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)).join(" ");
};
function readPalette(element) {
  const style = getComputedStyle(element);
  const value = (name, fallback) => style.getPropertyValue(name).trim() || fallback;
  const palette = {
    inkRgb: value("--ink-rgb", FALLBACK.ink),
    gain: Number(value("--ink-gain", FALLBACK.gain)) || 1,
    surface: value("--surface", FALLBACK.surface),
    body: value("--body", FALLBACK.body),
    shade: value("--shade", FALLBACK.shade),
  };
  for (const id of SERIES) palette[id] = value(`--c-${id}`, FALLBACK[id]);
  palette.rawRgb = /^#[0-9a-f]{3,6}$/i.test(palette.raw) ? channels(palette.raw) : channels(FALLBACK.raw);
  return palette;
}
const LAYERS = [
  { id: "truth", label: "True path" },
  { id: "raw", label: "Radar returns" },
  { id: "cv", label: "CV Kalman" },
  { id: "ca", label: "CA Kalman" },
];
const ERROR_SERIES = [
  { id: "raw", label: "Raw radar" },
  { id: "cv", label: "CV Kalman" },
  { id: "ca", label: "CA Kalman" },
];
const TAIL = 4; // seconds of track drawn behind each filter (the classifier also looks at 4 s windows)
const SPEEDS = [1, 2, 4];
const GROUND = -1; // the radar sits on a 1 m post
const GRID = { x: [-60, 80], y: [-90, 90], step: 10 };
const FOLLOW_DISTANCE = 17;
/* Starting camera angle: from behind the radar's left shoulder, further round for the flights that head sideways. */
const VIEW = { yaw: -1.78, pitch: 0.3 };
const SIDEWAYS_YAW = { horizdrop: -2.15, msmnew: -2.1 };
const FOCAL = 2.6; // lens length, as a multiple of half the view height
const FONT = '10px "SFMono-Regular", Consolas, "Liberation Mono", monospace';

/* The simulation counts negative z as up, with the radar at z = 10. Here: x, y, height above the radar. */
const world = (p) => [p[0], p[1], RADAR.position[2] - p[2]];
const worldVector = (v) => [v[0], v[1], -v[2]];
const RADAR_AT = world(RADAR.position);

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => scale(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const signed = (v, digits) => (v < 0 ? "−" : "") + Math.abs(v).toFixed(digits);

const ICONS = {
  play: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 2.8v10.4L13 8z" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 3h3v10H4zM9 3h3v10H9z" fill="currentColor"/></svg>',
};

function template(uid) {
  const picks = MANOEUVRES.map((m, i) => `<button type="button" class="drone-pick" data-pick="${i}" aria-pressed="${i === 0}">${m.label}</button>`).join("");
  const legend = LAYERS.map((l) => `<button type="button" class="drone-key" data-layer="${l.id}" aria-pressed="true"><i style="background:var(--c-${l.id})"></i>${l.label}</button>`).join("");
  const series = ERROR_SERIES.map((s) => `<li><i style="background:var(--c-${s.id})"></i><span>${s.label}</span><b data-error="${s.id}">0.00 m</b></li>`).join("");
  const lines = ERROR_SERIES.map((s) => `<polyline data-line="${s.id}" fill="none" style="stroke:var(--c-${s.id})" vector-effect="non-scaling-stroke" />`).join("");
  return `
    <p class="adder-hint drone-hint">
      <svg class="drone-hint-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="19" r="2" fill="currentColor"/><path d="M5 12a7 7 0 0 1 7 7M5 6a13 13 0 0 1 13 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
      <span><strong>Pick a manoeuvre</strong> and watch the radar and two Kalman filters track the drone. Drag the view to look around.</span>
    </p>
    <div class="drone-picker" role="group" aria-label="Manoeuvre">${picks}</div>
    <div class="drone-frame">
      <div class="drone-view">
        <canvas class="drone-canvas" tabindex="0" role="img" aria-label="3D view of the drone flying the chosen manoeuvre in front of the radar"></canvas>
        <div class="drone-legend" role="group" aria-label="Show or hide">${legend}</div>
        <div class="drone-camera" role="group" aria-label="Camera">
          <button type="button" data-camera="field" aria-pressed="true">Field</button>
          <button type="button" data-camera="follow" aria-pressed="false">Follow</button>
        </div>
        <div class="drone-transport">
          <button type="button" class="drone-play" aria-label="Pause">${ICONS.pause}</button>
          <input type="range" class="drone-seek" min="0" max="1" step="0.1" value="0" aria-label="Time in the flight" />
          <span class="drone-time">0.0 s</span>
          <button type="button" class="drone-speed" aria-label="Playback speed">2×</button>
        </div>
      </div>
      <aside class="drone-panel" aria-label="Live radar measurements">
        <div class="drone-panel-head"><span>Radar</span><span class="drone-returns"><i></i><span data-read="count">0 returns</span></span></div>
        <dl class="drone-readouts">
          <div><dt>Range</dt><dd><b data-read="range">0.00</b> m</dd></div>
          <div><dt>Azimuth</dt><dd><b data-read="azimuth">0.0</b>°</dd></div>
          <div><dt>Elevation</dt><dd><b data-read="elevation">0.0</b>°</dd></div>
          <div><dt>Range rate</dt><dd><b data-read="rate">0.00</b> m/s</dd></div>
        </dl>
        <div class="drone-panel-head"><span>Position error</span><span data-read="mode">RMSE so far</span></div>
        <div class="drone-chart">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <defs><clipPath id="drone-clip-${uid}"><rect x="0" y="-5" width="0" height="110" /></clipPath></defs>
            <line class="drone-chart-grid" x1="0" x2="100" y1="50" y2="50" vector-effect="non-scaling-stroke" />
            <line class="drone-chart-grid" x1="0" x2="100" y1="0" y2="0" vector-effect="non-scaling-stroke" />
            <g clip-path="url(#drone-clip-${uid})">${lines}</g>
            <line class="drone-chart-cursor" y1="0" y2="100" vector-effect="non-scaling-stroke" />
          </svg>
          <span class="drone-chart-max"></span>
        </div>
        <ul class="drone-series">${series}</ul>
      </aside>
    </div>
    <p class="drone-caption" aria-live="polite"></p>`;
}

export function mountDroneRadar(root) {
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  root.innerHTML = template(Math.random().toString(36).slice(2, 8));

  const $ = (selector) => root.querySelector(selector);
  const $$ = (selector) => [...root.querySelectorAll(selector)];
  const view = $(".drone-view");
  /* The colours of the current theme, read again whenever the theme changes. */
  let palette = readPalette($(".drone-frame"));
  const ink = (strength) => `rgb(${palette.inkRgb} / ${Math.min(1, strength * palette.gain)})`;
  const canvas = $(".drone-canvas");
  const ctx = canvas.getContext("2d");
  const seek = $(".drone-seek");
  const chart = $(".drone-chart");
  const read = Object.fromEntries($$("[data-read]").map((el) => [el.dataset.read, el]));
  const errorText = Object.fromEntries($$("[data-error]").map((el) => [el.dataset.error, el]));
  const lines = Object.fromEntries($$("[data-line]").map((el) => [el.dataset.line, el]));
  const clip = $("clipPath rect");
  const cursor = $(".drone-chart-cursor");

  let run = null;
  let seed = 1 + Math.floor(Math.random() * 99999);
  let picked = 0;
  let time = 0;
  let playing = !still;
  let speed = 2;
  let scrubbing = false;
  let endHold = 0;
  let hoverStep = null;
  let shownStep = -1;
  let smooth = [];
  const hidden = new Set();

  let width = 0;
  let height = 0;
  let mode = "field";
  let fieldFit = null;
  let snap = true;
  const cam = { ...VIEW, distance: 150, target: [0, 0, 10] };
  let lens = null;

  let frame = 0;
  let lastTick = 0;
  let dirty = true;

  /* ---------- camera ---------- */

  const lensFor = (c) => {
    const cp = Math.cos(c.pitch);
    const eye = add(c.target, scale([cp * Math.cos(c.yaw), cp * Math.sin(c.yaw), Math.sin(c.pitch)], c.distance));
    const forward = unit(sub(c.target, eye));
    const right = unit(cross(forward, [0, 0, 1]));
    return { eye, forward, right, up: cross(right, forward), focal: (FOCAL * height) / 2 };
  };
  const toCamera = (l, p) => {
    const d = sub(p, l.eye);
    return [dot(d, l.right), dot(d, l.up), dot(d, l.forward)];
  };
  const toScreen = (l, c) => [width / 2 + (l.focal * c[0]) / c[2], height / 2 - (l.focal * c[1]) / c[2]];

  /* Where to aim and how far back to stand so the whole flight and the radar are in view. */
  const fitField = () => {
    const points = [add(RADAR_AT, [0, -3, 1]), add(RADAR_AT, [0, 3, GROUND])];
    for (let i = 0; i < run.steps.length; i += 3) {
      const p = world(run.steps[i].position);
      points.push(add(p, [0, 0, 2]), [p[0], p[1], GROUND]);
    }
    const box = { left: 44, right: width - 44, top: width < 560 ? 74 : 48, bottom: height - 62 };
    const lows = [Infinity, Infinity, Infinity];
    const highs = [-Infinity, -Infinity, -Infinity];
    for (const p of points) for (let i = 0; i < 3; i++) { lows[i] = Math.min(lows[i], p[i]); highs[i] = Math.max(highs[i], p[i]); }
    const fit = { yaw: cam.yaw, pitch: cam.pitch, distance: 120, target: mix(lows, highs, 0.5) };
    for (let pass = 0; pass < 24; pass++) {
      const l = lensFor(fit);
      let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
      for (const p of points) {
        const c = toCamera(l, p);
        if (c[2] < 1) continue;
        const s = toScreen(l, c);
        x0 = Math.min(x0, s[0]); x1 = Math.max(x1, s[0]); y0 = Math.min(y0, s[1]); y1 = Math.max(y1, s[1]);
      }
      const grow = Math.max((x1 - x0) / (box.right - box.left), (y1 - y0) / (box.bottom - box.top));
      const metresPerPixel = fit.distance / l.focal;
      const slide = 0.7 * metresPerPixel; // a little short of the full correction, so it settles instead of overshooting
      fit.target = add(fit.target, add(scale(l.right, ((x0 + x1) / 2 - (box.left + box.right) / 2) * slide), scale(l.up, -((y0 + y1) / 2 - (box.top + box.bottom) / 2) * slide)));
      fit.distance = clamp(fit.distance * (0.5 + grow / 2), 25, 900);
    }
    return fit;
  };

  /* ---------- the flight at a moment in time ---------- */

  const stepAt = (t) => clamp(Math.floor(t * RATE + 1e-6), 0, run.steps.length - 1);
  const poseAt = (t) => {
    const i = stepAt(t);
    const a = run.steps[i];
    const b = run.steps[Math.min(i + 1, run.steps.length - 1)];
    const f = clamp(t * RATE - i, 0, 1);
    const flip = dot4(a.quaternion, b.quaternion) < 0 ? -1 : 1;
    const q = a.quaternion.map((v, k) => v + (flip * b.quaternion[k] - v) * f);
    const n = Math.hypot(...q) || 1;
    return { position: world(mix(a.position, b.position, f)), quaternion: q.map((v) => v / n) };
  };
  const dot4 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];

  /* ---------- drawing ---------- */

  const NEAR = 0.5;
  /* Draws a 3D polyline, cutting it where it passes behind the camera. */
  const trace = (points, closed = false) => {
    let pen = false;
    const count = points.length + (closed ? 1 : 0);
    let previous = null;
    for (let i = 0; i < count; i++) {
      const current = toCamera(lens, points[i % points.length]);
      if (previous) {
        let [a, b] = [previous, current];
        if (a[2] < NEAR && b[2] < NEAR) { pen = false; previous = current; continue; }
        if (a[2] < NEAR) { a = mix(a, b, (NEAR - a[2]) / (b[2] - a[2])); pen = false; }
        if (b[2] < NEAR) b = mix(b, a, (NEAR - b[2]) / (a[2] - b[2]));
        if (!pen) ctx.moveTo(...toScreen(lens, a));
        ctx.lineTo(...toScreen(lens, b));
        pen = current[2] >= NEAR;
      }
      previous = current;
    }
  };
  const stroke = (points, color, lineWidth = 1, closed = false) => {
    ctx.beginPath();
    trace(points, closed);
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  };
  /* Fills a flat shape, skipped when any corner is behind the camera. */
  const fill = (points, color) => {
    const corners = points.map((p) => toCamera(lens, p));
    if (corners.some((c) => c[2] < NEAR)) return;
    ctx.beginPath();
    corners.forEach((c, i) => (i ? ctx.lineTo(...toScreen(lens, c)) : ctx.moveTo(...toScreen(lens, c))));
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };
  const spot = (p) => {
    const c = toCamera(lens, p);
    return c[2] < NEAR ? null : { at: toScreen(lens, c), scale: lens.focal / c[2] };
  };
  const label = (p, text, color, dx = 0, dy = 0) => {
    const s = spot(p);
    if (!s) return;
    ctx.fillStyle = color;
    ctx.fillText(text, s.at[0] + dx, s.at[1] + dy);
  };
  const ring = (centre, axisA, axisB, radius, sides = 20) => Array.from({ length: sides }, (_, i) => {
    const a = (i / sides) * 2 * Math.PI;
    return add(centre, add(scale(axisA, radius * Math.cos(a)), scale(axisB, radius * Math.sin(a))));
  });

  const drawGround = () => {
    const [fanHalf, fanReach] = [(RADAR.fieldOfView[0] / 2) * (Math.PI / 180), 125];
    const base = [RADAR_AT[0], RADAR_AT[1], GROUND];
    const arc = (radius, sides = 36) => Array.from({ length: sides + 1 }, (_, i) => {
      const a = -fanHalf + (2 * fanHalf * i) / sides;
      return add(base, [radius * Math.cos(a), radius * Math.sin(a), 0]);
    });

    fill([base, ...arc(fanReach, 18)], `rgb(${palette.rawRgb} / 0.06)`);

    ctx.beginPath();
    for (let x = GRID.x[0]; x <= GRID.x[1]; x += GRID.step) trace([[x, GRID.y[0], GROUND], [x, GRID.y[1], GROUND]]);
    for (let y = GRID.y[0]; y <= GRID.y[1]; y += GRID.step) trace([[GRID.x[0], y, GROUND], [GRID.x[1], y, GROUND]]);
    ctx.strokeStyle = ink(0.06);
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.beginPath();
    for (const radius of [25, 50, 75, 100, fanReach]) trace(arc(radius));
    trace([arc(fanReach, 1)[0], base, arc(fanReach, 1)[1]]);
    ctx.strokeStyle = `rgb(${palette.rawRgb} / 0.34)`;
    ctx.stroke();

    ctx.font = FONT;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const radius of [25, 50, 75, 100]) label(arc(radius, 1)[0], `${radius} m`, ink(0.5), 0, 10);
  };

  const drawBuilding = () => {
    const [cx, cy] = BUILDING.position;
    const [sx, sy, sz] = BUILDING.size;
    const corner = (i, top) => [cx + (i === 0 || i === 3 ? -1 : 1) * (sx / 2), cy + (i < 2 ? -1 : 1) * (sy / 2), GROUND + (top ? sz : 0)];
    const foot = [0, 1, 2, 3].map((i) => corner(i, false));
    const roof = [0, 1, 2, 3].map((i) => corner(i, true));
    for (let i = 0; i < 4; i++) fill([foot[i], foot[(i + 1) % 4], roof[(i + 1) % 4], roof[i]], ink(0.035));
    fill(roof, ink(0.05));
    ctx.beginPath();
    trace(foot, true);
    trace(roof, true);
    for (let i = 0; i < 4; i++) trace([foot[i], roof[i]]);
    ctx.strokeStyle = ink(0.2);
    ctx.lineWidth = 1;
    ctx.stroke();
  };

  const drawRadar = () => {
    const [x, y, z] = RADAR_AT;
    const at = spot(RADAR_AT);
    /* Like the drone, drawn larger than life from far away. */
    const k = at ? Math.max(1, 5 / at.scale) : 1;
    stroke([[x, y, GROUND], [x, y, z]], ink(0.7), 2);
    const face = [[x, y - 1.3 * k, z - 0.8 * k], [x, y + 1.3 * k, z - 0.8 * k], [x, y + 1.3 * k, z + 0.8 * k], [x, y - 1.3 * k, z + 0.8 * k]];
    fill(face, palette.body);
    stroke(face, palette.surface, 1, true);
    ctx.font = FONT;
    ctx.textAlign = "center";
    label([x, y, z + 0.8 * k], "RADAR", ink(0.75), 0, -9);
  };

  const drawPlan = () => {
    const points = run.manoeuvre.waypoints.map((w) => world(w));
    ctx.setLineDash([3, 4]);
    stroke(points, ink(0.28), 1);
    ctx.setLineDash([]);
    for (const p of points) {
      const s = spot(p);
      if (!s) continue;
      ctx.beginPath();
      ctx.arc(s.at[0], s.at[1], 3, 0, 2 * Math.PI);
      ctx.strokeStyle = ink(0.6);
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  };

  const drawTracks = (index, pose) => {
    const steps = run.steps;

    if (!hidden.has("truth")) {
      const path = [];
      for (let i = 0; i <= index; i++) path.push(world(steps[i].position));
      path.push(pose.position);
      ctx.lineJoin = "round";
      stroke(path, palette.truth, 1.6);
    }

    if (!hidden.has("raw")) {
      ctx.fillStyle = palette.raw;
      for (let i = 0; i <= index; i++) {
        const fresh = index - i < 4;
        ctx.globalAlpha = fresh ? 1 : 0.38;
        for (const point of steps[i].returns) {
          const s = spot(world(point));
          if (!s) continue;
          const size = clamp(s.scale * 0.09, fresh ? 1.6 : 1, 4);
          ctx.beginPath();
          ctx.arc(s.at[0], s.at[1], size, 0, 2 * Math.PI);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;

      /* The line of sight to the newest measurement, flashing with each radar update. */
      const measurement = steps[index].measurement;
      if (measurement) {
        const phase = clamp(time * RATE - index, 0, 1);
        ctx.globalAlpha = 0.2 + 0.5 * (1 - phase);
        stroke([RADAR_AT, world(measurement.position)], palette.raw, 1);
        ctx.globalAlpha = 1;
      }
    }

    for (const id of ["cv", "ca"]) {
      if (hidden.has(id)) continue;
      const tail = [];
      for (let i = Math.max(0, index - TAIL * RATE); i <= index; i++) if (steps[i][id]) tail.push(world(steps[i][id].position));
      if (!tail.length) continue;
      stroke(tail, palette[id], 2);
      const s = spot(tail[tail.length - 1]);
      if (!s) continue;
      ctx.beginPath();
      ctx.arc(s.at[0], s.at[1], 4, 0, 2 * Math.PI);
      ctx.fillStyle = palette.surface;
      ctx.fill();
      ctx.strokeStyle = palette[id];
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  };

  const drawDrone = (pose) => {
    const centre = spot(pose.position);
    if (!centre) return;
    /* Drawn larger than life from far away so it stays readable; true size (2 m across) up close. */
    const size = Math.max(1, 12 / centre.scale);
    const shadowAt = [pose.position[0], pose.position[1], GROUND];

    ctx.setLineDash([2, 3]);
    stroke([shadowAt, pose.position], ink(0.35), 1);
    ctx.setLineDash([]);
    fill(ring(shadowAt, [1, 0, 0], [0, 1, 0], 1.3 * size, 16), palette.shade);

    const axisX = worldVector(qRotate(pose.quaternion, [1, 0, 0]));
    const axisY = worldVector(qRotate(pose.quaternion, [0, 1, 0]));
    const rotors = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([x, y]) => add(pose.position, add(scale(axisX, x * size), scale(axisY, y * size))));

    ctx.lineCap = "round";
    for (const rotor of rotors) stroke([pose.position, rotor], palette.body, clamp(centre.scale * size * 0.16, 1.5, 5));
    const spin = time * 31;
    rotors.forEach((rotor, i) => {
      const disc = ring(rotor, axisX, axisY, 0.62 * size, 18);
      fill(disc, ink(0.16));
      stroke(disc, ink(0.8), 1, true);
      const a = spin * (i % 3 === 0 ? 1 : -1);
      const blade = add(scale(axisX, 0.62 * size * Math.cos(a)), scale(axisY, 0.62 * size * Math.sin(a)));
      stroke([sub(rotor, blade), add(rotor, blade)], ink(0.9), 1.2);
    });
    ctx.lineCap = "butt";

    ctx.beginPath();
    ctx.arc(centre.at[0], centre.at[1], clamp(centre.scale * size * 0.38, 3, 12), 0, 2 * Math.PI);
    ctx.fillStyle = "#d5645a";
    ctx.fill();
    ctx.strokeStyle = palette.surface;
    ctx.lineWidth = 1;
    ctx.stroke();
  };

  const draw = () => {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    if (!run || !width) return;
    const index = stepAt(time);
    const pose = poseAt(time);
    lens = lensFor(cam);
    drawGround();
    drawBuilding();
    drawRadar();
    drawPlan();
    drawTracks(index, pose);
    drawDrone(pose);
  };

  /* ---------- the measurement panel ---------- */

  const write = (el, text) => { if (el.textContent !== text) el.textContent = text; };

  const showPanel = () => {
    const index = stepAt(time);
    const step = run.steps[index];
    const m = step.measurement;
    root.querySelector(".drone-returns").classList.toggle("is-empty", !m);
    write(read.count, m ? `${m.count} return${m.count === 1 ? "" : "s"}` : "No return");
    if (m) {
      write(read.range, m.range.toFixed(2));
      write(read.azimuth, signed(m.azimuth, 1));
      write(read.elevation, signed(-m.elevation, 1)); // shown as degrees above the horizon
      write(read.rate, signed(m.rangeRate, 2));
    }

    const frac = run.duration ? time / run.duration : 0;
    clip.setAttribute("width", String(clamp(frac, 0, 1) * 100));

    const hovered = hoverStep === null ? null : run.steps[hoverStep];
    const values = hovered ? smooth[hoverStep] : step.rmse;
    write(read.mode, hovered ? `at ${hovered.time.toFixed(1)} s` : "RMSE so far");
    for (const s of ERROR_SERIES) write(errorText[s.id], values ? `${values[s.id].toFixed(2)} m` : "–");
    const x = ((hovered ? hovered.time : time) / (run.duration || 1)) * 100;
    cursor.setAttribute("x1", x);
    cursor.setAttribute("x2", x);
    cursor.classList.toggle("is-hover", !!hovered);

    write($(".drone-time"), `${time.toFixed(1)} s`);
    if (!scrubbing) seek.value = String(time);
    seek.style.setProperty("--done", `${clamp(frac, 0, 1) * 100}%`);
    shownStep = index;
  };

  /* The chart shows each error averaged over half a second, so the three lines can be told apart. */
  const buildChart = () => {
    const steps = run.steps;
    smooth = steps.map((_, i) => {
      const near = steps.slice(Math.max(0, i - 2), i + 3).filter((step) => step.error);
      if (!near.length) return null;
      return Object.fromEntries(ERROR_SERIES.map((s) => [s.id, near.reduce((sum, step) => sum + step.error[s.id], 0) / near.length]));
    });
    const peak = Math.max(...smooth.map((e) => (e ? Math.max(e.raw, e.cv, e.ca) : 0)));
    const top = Math.max(0.4, Math.ceil(peak * 5) / 5);
    write($(".drone-chart-max"), `${top.toFixed(1)} m`);
    for (const s of ERROR_SERIES) {
      const points = steps.map((step, i) => (smooth[i] ? `${((step.time / run.duration) * 100).toFixed(2)},${(100 - (smooth[i][s.id] / top) * 100).toFixed(2)}` : null)).filter(Boolean);
      lines[s.id].setAttribute("points", points.join(" "));
    }
  };

  /* ---------- running it ---------- */

  const fly = (keepTime = false) => {
    run = simulate(MANOEUVRES[picked], seed);
    if (!keepTime) time = still ? run.duration : 0;
    time = Math.min(time, run.duration);
    endHold = 0;
    hoverStep = null;
    seek.max = String(run.duration);
    buildChart();
    if (width) fieldFit = fitField();
    const m = run.manoeuvre;
    $(".drone-caption").innerHTML = `<b>${m.motionClass}</b> ${m.about}`;
    shownStep = -1;
    dirty = true;
  };

  const setPlaying = (value) => {
    playing = value;
    const button = $(".drone-play");
    button.innerHTML = playing ? ICONS.pause : ICONS.play;
    button.setAttribute("aria-label", playing ? "Pause" : "Play");
    schedule();
  };

  const tick = (now) => {
    frame = 0;
    const elapsed = Math.min(0.1, (now - (lastTick || now)) / 1000);
    lastTick = now;

    if (playing && !scrubbing) {
      if (time < run.duration) time = Math.min(run.duration, time + elapsed * speed);
      else if ((endHold += elapsed) > 1.8) {
        /* Fly it again as a fresh trial: same path, new measurement noise. */
        seed += 1;
        fly();
      }
    }

    /* Ease the camera to where it should be. */
    const goal = mode === "follow" ? { target: poseAt(time).position, distance: FOLLOW_DISTANCE } : fieldFit;
    let moving = false;
    if (goal) {
      const ease = snap || still ? 1 : 1 - Math.exp(-elapsed * 7);
      cam.target = mix(cam.target, goal.target, ease);
      cam.distance += (goal.distance - cam.distance) * ease;
      /* Keep drawing until the camera has arrived, even while the flight is paused. */
      moving = Math.abs(goal.distance - cam.distance) > 0.02 || goal.target.some((v, i) => Math.abs(v - cam.target[i]) > 0.02);
      snap = false;
    }

    if (stepAt(time) !== shownStep || dirty || scrubbing) showPanel();
    draw();
    dirty = false;
    if (playing || moving) schedule();
    else lastTick = 0;
  };
  const schedule = () => { if (!frame) frame = requestAnimationFrame(tick); };
  const redraw = () => { dirty = true; schedule(); };

  const resize = () => {
    /* Layout size, not the on-screen box: the popup is still scaling up when the demo mounts. */
    if (!view.clientWidth || !view.clientHeight) return;
    width = view.clientWidth;
    height = view.clientHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    if (run) fieldFit = fitField();
    snap = true;
    redraw();
  };

  /* ---------- controls ---------- */

  const listeners = [];
  const on = (target, type, handler, options) => {
    target.addEventListener(type, handler, options);
    listeners.push(() => target.removeEventListener(type, handler, options));
  };

  on(root, "click", (event) => {
    const pick = event.target.closest("[data-pick]");
    if (pick) {
      picked = Number(pick.dataset.pick);
      $$("[data-pick]").forEach((b) => b.setAttribute("aria-pressed", String(b === pick)));
      seed += 1;
      cam.yaw = SIDEWAYS_YAW[MANOEUVRES[picked].id] ?? VIEW.yaw;
      cam.pitch = VIEW.pitch;
      snap = true;
      fly();
      if (!still) setPlaying(true);
      return redraw();
    }
    const key = event.target.closest("[data-layer]");
    if (key) {
      const id = key.dataset.layer;
      if (hidden.has(id)) hidden.delete(id); else hidden.add(id);
      key.setAttribute("aria-pressed", String(!hidden.has(id)));
      return redraw();
    }
    const camera = event.target.closest("[data-camera]");
    if (camera) {
      mode = camera.dataset.camera;
      $$("[data-camera]").forEach((b) => b.setAttribute("aria-pressed", String(b === camera)));
      return redraw();
    }
    if (event.target.closest(".drone-play")) {
      if (!playing && time >= run.duration) { time = 0; endHold = 0; }
      return setPlaying(!playing);
    }
    if (event.target.closest(".drone-speed")) {
      speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
      write($(".drone-speed"), `${speed}×`);
    }
  });

  on(seek, "pointerdown", () => { scrubbing = true; });
  on(seek, "input", () => { time = Number(seek.value); endHold = 0; redraw(); });
  on(seek, "change", () => { scrubbing = false; redraw(); });
  on(window, "pointerup", () => { if (scrubbing) { scrubbing = false; redraw(); } });

  /* Drag to orbit. Touch drags only turn the view sideways, so the page can still scroll. */
  let drag = null;
  on(canvas, "pointerdown", (event) => {
    drag = { x: event.clientX, y: event.clientY, touch: event.pointerType === "touch" };
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add("is-dragging");
  });
  on(canvas, "pointermove", (event) => {
    if (!drag) return;
    cam.yaw -= (event.clientX - drag.x) * 0.008;
    if (!drag.touch) cam.pitch = clamp(cam.pitch + (event.clientY - drag.y) * 0.006, 0.08, 1.35);
    drag.x = event.clientX;
    drag.y = event.clientY;
    redraw();
  });
  const endDrag = () => {
    if (!drag) return;
    drag = null;
    canvas.classList.remove("is-dragging");
    /* Re-frame the field for the new angle. */
    fieldFit = fitField();
    redraw();
  };
  on(canvas, "pointerup", endDrag);
  on(canvas, "pointercancel", endDrag);

  /* Arrow keys belong to the demo while it has focus, not to the popup's previous/next. */
  on(root, "keydown", (event) => {
    if (!event.key.startsWith("Arrow")) return;
    if (event.target === seek) return event.stopPropagation();
    if (event.target !== canvas) return;
    event.stopPropagation();
    event.preventDefault();
    if (event.key === "ArrowLeft") cam.yaw += 0.12;
    if (event.key === "ArrowRight") cam.yaw -= 0.12;
    if (event.key === "ArrowUp") cam.pitch = clamp(cam.pitch + 0.08, 0.08, 1.35);
    if (event.key === "ArrowDown") cam.pitch = clamp(cam.pitch - 0.08, 0.08, 1.35);
    redraw();
  });

  /* Hover the error chart to read a moment in time; click it to jump there. */
  const chartStep = (event) => {
    const box = chart.getBoundingClientRect();
    return stepAt(clamp((event.clientX - box.left) / box.width, 0, 1) * run.duration);
  };
  on(chart, "pointermove", (event) => {
    const step = chartStep(event);
    if (run.steps[step].time > time) hoverStep = null;
    else hoverStep = step;
    redraw();
  });
  on(chart, "pointerleave", () => { hoverStep = null; redraw(); });
  on(chart, "click", (event) => { time = run.steps[chartStep(event)].time; endHold = 0; hoverStep = null; redraw(); });

  on(document, "visibilitychange", () => { lastTick = 0; });

  const observer = new ResizeObserver(resize);
  observer.observe(view);
  const themeWatch = new MutationObserver(() => {
    palette = readPalette($(".drone-frame"));
    redraw();
  });
  themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class", "style"] });

  fly();
  resize();
  setPlaying(playing);

  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    themeWatch.disconnect();
    listeners.forEach((off) => off());
    root.innerHTML = "";
  };
}
