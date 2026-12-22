/*
 * Drone radar tracking, re-created from the MATLAB research code
 * (github.com/aayanakram/Drone-Tracking-Research) so it can run in a browser.
 *
 * Kept from the original: the waypoint files, the 10 Hz update rate, the PD
 * waypoint steering and its limits, the radar position, field of view and
 * resolutions, the median consolidation of returns, the spherical-to-Cartesian
 * step, and both Kalman filters with their noise settings.
 *
 * Approximated: MATLAB's uavWaypointFollower (a look-ahead point on the
 * current leg, held at the leg's end) and radarDataGenerator (Gaussian noise sized from the radar's
 * resolution, with a return from the body and from each rotor on nearly every update).
 */

/* Code/parameters/sharedParams.m */
export const RATE = 10;
const DT = 1 / RATE;
export const RADAR = {
  position: [-50, 0, 10],
  fieldOfView: [120, 80], // azimuth, elevation (degrees)
  rangeLimit: 150,
  resolution: { azimuth: 1.45, elevation: 3, range: 0.25, rangeRate: 0.284 },
  maxRadialSpeed: 6,
};
const TARGET = { lookahead: 10, kp: 1, kd: 2, transitionRadius: 1, maxAcceleration: 5, maxSpeed: 20, maxAngularAcceleration: 10 };
const ROTORS = [[-1, 1, 0], [1, 1, 0], [-1, -1, 0], [1, -1, 0]]; // RotorOffset.m, geometry 1
export const BUILDING = { position: [50, 0, 0], size: [10, 20, 30] };

/* Code/run/validate_tracking.m */
const FILTER = { cvProcessNoise: 2, caProcessNoise: 4, measurementNoise: 0.25 };

/* How far a measurement strays, as a share of the radar's resolution. */
const NOISE = { azimuth: 0.1, elevation: 0.1, range: 0.05, rangeRate: 0.05 };
const DETECTION_CHANCE = 0.98;

/*
 * Code/parameters/trial_templates/*.csv. Each waypoint is x, y, z (negative z
 * is up), then yaw, pitch, roll in degrees, then the wait in seconds.
 */
export const MANOEUVRES = [
  {
    id: "straight",
    label: "Straight",
    motionClass: "straight_flight",
    about: "One 20 m run straight away from the radar.",
    waypoints: [[0, 0, -10, 0, 0, 0, 1], [20, 0, -10, 0, 0, 0, 2]],
  },
  {
    id: "vsv",
    label: "Vertical",
    motionClass: "vertical",
    about: "Two 10 m climbs with a hover in between.",
    waypoints: [[0, 0, -10, 0, 0, 0, 1], [0, 0, -20, 0, 0, 0, 2], [0, 0, -30, 0, 0, 0, 1]],
  },
  {
    id: "highmaneuver",
    label: "Sharp turns",
    motionClass: "sharp_turning",
    about: "A tight 5 m square with a stop at every corner.",
    waypoints: [[0, 0, -10, 0, 0, 0, 1], [5, 0, -10, 0, 0, 0, 1], [5, 5, -10, 0, 0, 0, 1], [0, 5, -10, 0, 0, 0, 1]],
  },
  {
    id: "msmsame",
    label: "Stop and go",
    motionClass: "stop_and_go",
    about: "Two 20 m runs on one line with a 5 s stop between them.",
    waypoints: [[0, 0, -10, 0, 0, 0, 2], [20, 0, -10, 0, 0, 0, 5], [40, 0, -10, 0, 0, 0, 0]],
  },
  {
    id: "horizdrop",
    label: "Fly and drop",
    motionClass: "horizontal_vertical",
    about: "Sideways for 20 m, a 5 s hover, then a descending run.",
    waypoints: [[0, 0, -10, 0, 0, 0, 0], [0, 20, -10, 0, 0, 0, 5], [0, 30, -5, 0, 0, 0, 0], [0, 50, -5, 0, 0, 0, 0]],
  },
  {
    id: "zshape",
    label: "Z shape",
    motionClass: "mixed_axis",
    about: "Forward, a 30 m climb, then forward again, stopping at each corner.",
    waypoints: [[0, 0, -10, 0, 0, 0, 1], [20, 0, -10, 0, 0, 0, 3], [20, 0, -40, 0, 0, 0, 3], [40, 0, -40, 0, 0, 0, 1]],
  },
  {
    id: "msmnew",
    label: "Orientation",
    motionClass: "orientation_manoeuvre",
    about: "A dog-leg path flown while the airframe pitches hard over.",
    waypoints: [[0, 0, -10, 0, 90, 0, 0], [20, 0, -10, 0, 70, 0, 0], [40, 30, -10, 0, 170, 0, 0]],
  },
];

/* ---------- small maths helpers ---------- */

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => Math.hypot(a[0], a[1], a[2]);
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;

/* Quaternions are [w, x, y, z]. */
const qMul = (a, b) => [
  a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
  a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
  a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
  a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0],
];
const qConj = (q) => [q[0], -q[1], -q[2], -q[3]];
const qNormalize = (q) => {
  const n = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
  return [q[0] / n, q[1] / n, q[2] / n, q[3] / n];
};
export const qRotate = (q, v) => {
  const r = qMul(qMul(q, [0, v[0], v[1], v[2]]), qConj(q));
  return [r[1], r[2], r[3]];
};
/* eul2quat with MATLAB's default "ZYX" order. */
const qFromEuler = (yaw, pitch, roll) => {
  const [cy, sy, cp, sp, cr, sr] = [Math.cos(yaw / 2), Math.sin(yaw / 2), Math.cos(pitch / 2), Math.sin(pitch / 2), Math.cos(roll / 2), Math.sin(roll / 2)];
  return [cy * cp * cr + sy * sp * sr, cy * cp * sr - sy * sp * cr, cy * sp * cr + sy * cp * sr, sy * cp * cr - cy * sp * sr];
};
const qFromRotationVector = (v) => {
  const angle = norm(v);
  if (angle < 1e-12) return [1, 0, 0, 0];
  const s = Math.sin(angle / 2) / angle;
  return [Math.cos(angle / 2), v[0] * s, v[1] * s, v[2] * s];
};

/* Seeded random numbers, so a run can be replayed exactly. */
export function randomSource(seed) {
  let state = seed >>> 0;
  const uniform = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const gaussian = () => Math.sqrt(-2 * Math.log(1 - uniform())) * Math.cos(2 * Math.PI * uniform());
  return { uniform, gaussian };
}

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

/* ---------- flight (get_next_motion in Code/src/main.m) ---------- */

/* The point on the current leg that sits one look-ahead distance in front of the drone. */
function lookaheadPoint(position, from, to) {
  const leg = sub(to, from);
  const length = norm(leg);
  if (length < 1e-9) return to;
  const direction = scale(leg, 1 / length);
  const offset = sub(position, from);
  const along = dot(offset, direction);
  const across2 = Math.max(0, dot(offset, offset) - along * along);
  const reach = TARGET.lookahead ** 2 > across2 ? Math.sqrt(TARGET.lookahead ** 2 - across2) : 0;
  /* Held at the end of the leg, so the drone settles onto each waypoint instead of flying through it. */
  return add(from, scale(direction, Math.min(length, along + reach)));
}

function stepOrientation(quaternion, angularVelocity, target) {
  let error = qMul(target, qConj(quaternion));
  if (error[0] < 0) error = error.map((v) => -v); // take the short way round
  const angle = 2 * Math.acos(Math.min(1, Math.max(-1, error[0])));
  const axisLength = Math.hypot(error[1], error[2], error[3]);
  const wanted = axisLength > 1e-9 && angle > 1e-9 ? scale([error[1], error[2], error[3]], (angle * RATE) / axisLength) : [0, 0, 0];
  const gap = sub(wanted, angularVelocity);
  const gapSize = norm(gap);
  const change = TARGET.maxAngularAcceleration * DT;
  /* The original always applies the full angular acceleration; settle exactly once within one step of the goal. */
  const next = gapSize <= change ? wanted : add(angularVelocity, scale(gap, change / gapSize));
  return { quaternion: qNormalize(qMul(qFromRotationVector(scale(next, DT)), quaternion)), angularVelocity: next };
}

function flyWaypoints(waypoints) {
  const points = waypoints.map((w) => [w[0], w[1], w[2]]);
  const waits = waypoints.map((w) => w[6]);
  const attitudes = waypoints.map((w) => qFromEuler(rad(w[3]), rad(w[4]), rad(w[5])));
  const last = points.length - 1;

  let position = [...points[0]];
  let velocity = [0, 0, 0];
  let quaternion = [1, 0, 0, 0];
  let angularVelocity = [0, 0, 0];
  let target = 0;
  let stopTicks = 0;
  let finished = false;
  let ticksAfterFinish = 0;
  const frames = [];

  for (let k = 0; k < 600 && ticksAfterFinish < 2 * RATE; k++) {
    frames.push({ time: k * DT, position, velocity, quaternion, target, holding: stopTicks > 0 });

    if (norm(sub(position, points[target])) <= TARGET.transitionRadius && stopTicks === 0) {
      stopTicks = Math.round(waits[target] * RATE);
      if (target !== last) target += 1;
      else { stopTicks = Infinity; finished = true; }
    }
    if (finished) ticksAfterFinish += 1;

    let acceleration;
    if (stopTicks > 0) {
      stopTicks -= 1;
      /* As written in the original: the direction is only normalised when no component is exactly zero. */
      const everyAxisMoving = velocity.every((v) => v !== 0);
      const direction = everyAxisMoving ? scale(velocity, 1 / norm(velocity)) : velocity;
      acceleration = scale(direction, -TARGET.maxAcceleration);
    } else {
      const ahead = lookaheadPoint(position, points[Math.max(0, target - 1)], points[target]);
      acceleration = sub(scale(sub(ahead, position), TARGET.kp), scale(velocity, TARGET.kd));
    }
    const size = norm(acceleration);
    if (size > TARGET.maxAcceleration) acceleration = scale(acceleration, TARGET.maxAcceleration / size);

    velocity = add(velocity, scale(acceleration, DT));
    const speed = norm(velocity);
    if (speed > TARGET.maxSpeed) velocity = scale(velocity, TARGET.maxSpeed / speed);
    position = add(position, scale(velocity, DT));
    ({ quaternion, angularVelocity } = stepOrientation(quaternion, angularVelocity, attitudes[target]));
  }
  return frames;
}

/* ---------- radar (radarDataGenerator settings in oneScenario.m) ---------- */

const wrapRadialSpeed = (v) => {
  const span = 2 * RADAR.maxRadialSpeed;
  return ((((v + RADAR.maxRadialSpeed) % span) + span) % span) - RADAR.maxRadialSpeed;
};

/* Spherical-to-Cartesian, as in Code/run/validate_baseline.m. */
export const toCartesian = (azimuth, elevation, range) => [
  range * Math.cos(rad(elevation)) * Math.cos(rad(azimuth)) + RADAR.position[0],
  range * Math.cos(rad(elevation)) * Math.sin(rad(azimuth)) + RADAR.position[1],
  range * Math.sin(rad(elevation)) + RADAR.position[2],
];

function observe(frame, random) {
  const scatterers = [frame.position, ...ROTORS.map((offset) => add(frame.position, qRotate(frame.quaternion, offset)))];
  const returns = [];
  for (const point of scatterers) {
    const line = sub(point, RADAR.position);
    const range = norm(line);
    const azimuth = deg(Math.atan2(line[1], line[0]));
    const elevation = deg(Math.asin(line[2] / range));
    const inView = Math.abs(azimuth) <= RADAR.fieldOfView[0] / 2 && Math.abs(elevation) <= RADAR.fieldOfView[1] / 2 && range <= RADAR.rangeLimit;
    if (!inView || random.uniform() > DETECTION_CHANCE) continue;
    returns.push({
      azimuth: azimuth + random.gaussian() * NOISE.azimuth * RADAR.resolution.azimuth,
      elevation: elevation + random.gaussian() * NOISE.elevation * RADAR.resolution.elevation,
      range: range + random.gaussian() * NOISE.range * RADAR.resolution.range,
      rangeRate: wrapRadialSpeed(dot(line, frame.velocity) / range + random.gaussian() * NOISE.rangeRate * RADAR.resolution.rangeRate),
    });
  }
  return returns;
}

/* ---------- Kalman filters (Code/src/tracking) ---------- */

/*
 * The original filters carry x, y and z in one state vector, but nothing in
 * them links one axis to another, so each axis is filtered on its own here.
 * order 2 is constant velocity (position, velocity); order 3 is constant
 * acceleration (position, velocity, acceleration).
 */
function axisFilter(order, processNoise, first) {
  const r = FILTER.measurementNoise ** 2;
  let state = [first, 0, 0].slice(0, order);
  let P = Array.from({ length: order }, (_, i) => Array.from({ length: order }, (_, j) => (i === j ? (i === 0 ? r : 25) : 0)));

  return {
    get state() { return state; },
    update(measurement, dt) {
      const F = order === 2 ? [[1, dt], [0, 1]] : [[1, dt, 0.5 * dt * dt], [0, 1, dt], [0, 0, 1]];
      const G = order === 2 ? [0.5 * dt * dt, dt] : [dt ** 3 / 6, 0.5 * dt * dt, dt];
      const n = order;
      const predicted = F.map((row) => row.reduce((sum, f, j) => sum + f * state[j], 0));
      const FP = F.map((row) => P[0].map((_, j) => row.reduce((sum, f, k) => sum + f * P[k][j], 0)));
      const Pp = FP.map((row, i) => F.map((fRow, j) => row.reduce((sum, v, k) => sum + v * fRow[k], 0) + processNoise ** 2 * G[i] * G[j]));
      const gain = Pp.map((row) => row[0] / (Pp[0][0] + r));
      const innovation = measurement - predicted[0];
      state = predicted.map((v, i) => v + gain[i] * innovation);
      /* Joseph form: (I - KH) P (I - KH)' + K R K' */
      const A = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0) - (j === 0 ? gain[i] : 0)));
      const AP = A.map((row) => Pp[0].map((_, j) => row.reduce((sum, a, k) => sum + a * Pp[k][j], 0)));
      P = AP.map((row, i) => A.map((aRow, j) => row.reduce((sum, v, k) => sum + v * aRow[k], 0) + gain[i] * r * gain[j]));
    },
  };
}

function tracker(order, processNoise, first) {
  const axes = first.map((value) => axisFilter(order, processNoise, value));
  return {
    update(measurement, dt) { axes.forEach((axis, i) => axis.update(measurement[i], dt)); },
    read: (index) => axes.map((axis) => axis.state[index]),
  };
}

/* ---------- one whole trial ---------- */

/*
 * Flies one manoeuvre and runs the whole pipeline over it. Returns one step
 * per radar update: the true state, the raw returns, the consolidated
 * measurement, both filter estimates and their position errors.
 */
export function simulate(manoeuvre, seed = 1) {
  const random = randomSource(seed);
  const frames = flyWaypoints(manoeuvre.waypoints);
  let cv = null;
  let ca = null;
  let lastTime = 0;
  let previous = null;
  const sums = { raw: 0, cv: 0, ca: 0, count: 0 };

  const steps = frames.map((frame) => {
    const returns = observe(frame, random);
    const step = { ...frame, returns: returns.map((r) => toCartesian(r.azimuth, r.elevation, r.range)), measurement: null };

    if (returns.length) {
      const measurement = {
        azimuth: median(returns.map((r) => r.azimuth)),
        elevation: median(returns.map((r) => r.elevation)),
        range: median(returns.map((r) => r.range)),
        rangeRate: median(returns.map((r) => r.rangeRate)),
        count: returns.length,
      };
      measurement.position = toCartesian(measurement.azimuth, measurement.elevation, measurement.range);
      step.measurement = measurement;

      if (!cv) {
        cv = tracker(2, FILTER.cvProcessNoise, measurement.position);
        ca = tracker(3, FILTER.caProcessNoise, measurement.position);
      } else {
        cv.update(measurement.position, frame.time - lastTime);
        ca.update(measurement.position, frame.time - lastTime);
      }
      lastTime = frame.time;
      step.cv = { position: cv.read(0), velocity: cv.read(1) };
      step.ca = { position: ca.read(0), velocity: ca.read(1), acceleration: ca.read(2) };
      step.error = {
        raw: norm(sub(measurement.position, frame.position)),
        cv: norm(sub(step.cv.position, frame.position)),
        ca: norm(sub(step.ca.position, frame.position)),
      };
      sums.raw += step.error.raw ** 2;
      sums.cv += step.error.cv ** 2;
      sums.ca += step.error.ca ** 2;
      sums.count += 1;
    } else if (previous) {
      /* Nothing came back this update: the tracks hold their last estimate. */
      step.cv = previous.cv;
      step.ca = previous.ca;
      step.error = previous.error;
    }
    step.rmse = sums.count ? { raw: Math.sqrt(sums.raw / sums.count), cv: Math.sqrt(sums.cv / sums.count), ca: Math.sqrt(sums.ca / sums.count) } : null;
    if (step.cv) previous = step;
    return step;
  });

  return { manoeuvre, steps, duration: steps[steps.length - 1].time };
}
