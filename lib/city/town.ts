import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DataTexture,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  LinearFilter,
  LinearMipmapLinearFilter,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  QuadraticBezierCurve3,
  RedFormat,
  RepeatWrapping,
  ShaderMaterial,
  SphereGeometry,
  TubeGeometry,
  Vector3,
  Vector4,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { random as seeded } from "../accelerator/random.ts";
import { BLOCK, type Box, COLUMNS, far, HILL, line, PAVEMENT, places, ROAD, ROWS } from "./map.ts";

/* A street lamp stands every so many metres, on alternate sides, and none in the middle of a block, where the objects are looked at from. */
const LAMPS = 30;
const LAMP_OUT = ROAD + 1;
const LAMP_HIGH = 6.4;
export const NIGHT = "#070b16";
export const FOG = 0.0052;

/* Soft noise that repeats, for marks on walls and streets. From afar it blurs into one tone by itself. */
function cloudy() {
  const random = seeded(5);
  const made = new DataTexture(Uint8Array.from({ length: 256 * 256 }, () => random() * 255), 256, 256, RedFormat);
  made.wrapS = made.wrapT = RepeatWrapping;
  made.magFilter = LinearFilter;
  made.minFilter = LinearMipmapLinearFilter;
  made.generateMipmaps = true;
  made.needsUpdate = true;
  return made;
}

/* What all of the town's own materials share. */
export const light = {
  uTime: { value: 0 },
  /* Where power has come back: the middle of each circle, and how far it reaches by now. */
  uWave: { value: places.map(({ x, z }) => new Vector3(x, z, 0)) },
  /* The car's place, and the direction it faces. */
  uCar: { value: new Vector4() },
  /* How much of the city has power, 0 to 1, for the glow over it. */
  uGlow: { value: 0 },
  uNight: { value: new Color(NIGHT) },
  uNoise: { value: cloudy() },
  /* 1 with rooms behind the windows, marks on the walls and reflections, 0 without, for a device that is too slow for them. */
  uFine: { value: 1 },
};

export const SHARED = `
  uniform float uTime; uniform vec3 uWave[${places.length}]; uniform vec4 uCar; uniform float uGlow; uniform vec3 uNight; uniform sampler2D uNoise; uniform float uFine;
  const vec3 LAMP = vec3(1.0, 0.70, 0.42);
  const vec3 MOON = vec3(0.50, 0.59, 0.86);
  /* Like smoothstep, but it may also run downwards, which GLSL leaves undefined. */
  float ramp(float from, float to, float x) { float t = clamp((x - from) / (to - from), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float power(vec2 p) {
    float v = 0.0;
    for (int i = 0; i < ${places.length}; i++) v = max(v, uWave[i].z - distance(p, uWave[i].xy));
    return ramp(0.0, 16.0, v);
  }
  /* The headlights: two soft cones ahead of the car. */
  float beam(vec3 p) {
    vec2 d = p.xz - uCar.xy;
    float a = dot(d, uCar.zw);
    float s = dot(d, vec2(-uCar.w, uCar.z));
    float w = 0.55 + a * 0.2;
    float two = exp(-pow((s - 0.75) / w, 2.0)) + exp(-pow((s + 0.75) / w, 2.0));
    return two * ramp(1.8, 5.0, a) * exp(-a * 0.042) * ramp(3.0 + a * 0.12, 0.0, p.y);
  }
  float noise(vec2 p) { return uFine > 0.5 ? texture2D(uNoise, p / 256.0).r : 0.5; }
  /* What a surface reflects: the night sky, the moon, and the glow of the streets along the horizon. */
  vec3 around(vec3 way, float rough, float on) {
    float up = way.y;
    if (uFine < 0.5) return vec3(0.045, 0.052, 0.085) * ramp(-0.9, -0.05, up);
    vec3 color = mix(vec3(0.075, 0.090, 0.150), vec3(0.014, 0.019, 0.042), ramp(-0.05, 0.75, up));
    float band = (up - 0.06) / (0.13 + rough * 0.45); band = 1.0 / (1.0 + band * band); band *= band;
    color += LAMP * band * on * mix(0.30 + 0.35 * step(0.55, hash(floor(way.xz * 7.0))), 0.34, min(1.0, rough * 2.5));
    float moon = max(0.0, dot(way, vec3(-0.42, 0.74, 0.52)));
    color += MOON * pow(moon, mix(60.0, 3.0, sqrt(rough))) * mix(1.5, 0.28, sqrt(rough));
    return color * ramp(-0.9, -0.05, up);
  }
  float fresnel(float facing, float least) { return least + (1.0 - least) * pow(1.0 - facing, 5.0); }
  /* A room behind a window, worked out from the way one looks into it: p in metres from its lower left corner, way.z into the room. */
  vec3 room(vec2 p, vec3 way, vec3 size, vec3 tint, float n) {
    vec3 go = vec3(way.x < 0.0 ? min(way.x, -0.001) : max(way.x, 0.001), way.y < 0.0 ? min(way.y, -0.001) : max(way.y, 0.001), max(way.z, 0.001));
    vec3 to = (vec3(go.x > 0.0 ? size.x : 0.0, go.y > 0.0 ? size.y : 0.0, size.z) - vec3(p, 0.0)) / go;
    float t = min(to.x, min(to.y, to.z));
    vec3 at = vec3(p, 0.0) + go * t;
    float c;
    if (t == to.z) {
      float piece = floor(at.x * 0.9);
      c = 0.66 - 0.30 * step(at.y, size.y * (0.20 + 0.12 * hash(vec2(piece, n * 57.0)))) + 0.16 * at.y / size.y;
    } else if (t == to.y) c = go.y > 0.0 ? 0.50 + 1.5 * step(abs(fract(at.x / 1.8) - 0.5), 0.10) * step(0.5, at.z) : 0.24;
    else c = 0.40 + 0.16 * at.y / size.y;
    return tint * c * (1.0 - 0.42 * at.z / size.z);
  }
  vec3 haze(vec3 color, float far) {
    float f = 1.0 - exp(-pow(far * ${FOG.toFixed(4)}, 2.0));
    return mix(color, uNight + vec3(0.017, 0.017, 0.021) * uGlow, f);
  }`;
export const FINISH = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;

/* How much power there is at a place, 0 to 1, as the shaders work it out. */
export function powerAt(x: number, z: number) {
  const most = Math.max(...light.uWave.value.map((wave) => wave.z - Math.hypot(x - wave.x, z - wave.y)));
  return MathUtils.smoothstep(most, 0, 16);
}

/* ---- The ground: streets, pavements, markings, and the light that falls on them ---- */

function ground() {
  const material = new ShaderMaterial({
    uniforms: light,
    vertexShader: `varying vec3 vAt; varying float vFar;
      void main() { vec4 at = modelMatrix * vec4(position, 1.0); vAt = at.xyz; vec4 seen = viewMatrix * at; vFar = -seen.z; gl_Position = projectionMatrix * seen; }`,
    fragmentShader: `varying vec3 vAt; varying float vFar; ${SHARED}
      const float S = ${BLOCK.toFixed(1)}; const float R = ${ROAD.toFixed(1)};
      const vec2 SIZE = vec2(${(COLUMNS * BLOCK).toFixed(1)}, ${(ROWS * BLOCK).toFixed(1)});
      float edge(float at, float d) { float w = fwidth(d) + 0.0001; return ramp(at + w, at - w, d); }
      /* The lamps along one street: d across it, t along it. */
      float lamps(float d, float t) {
        float v = 0.0; float k = floor(t / ${LAMPS.toFixed(1)});
        for (float i = -1.0; i < 1.5; i++) {
          float n = k + i; float side = mod(n, 2.0) * 2.0 - 1.0;
          vec2 q = vec2(d - side * ${LAMP_OUT.toFixed(1)}, t - (n + 0.5) * ${LAMPS.toFixed(1)});
          v += exp(-dot(q, q) / 62.0);
        }
        return v;
      }
      /* How much of the lamps along one street a ray from the ground meets: at and way are across the street and along it. */
      float mirrored(vec2 at, vec2 way, float up) {
        float t = ${LAMP_HIGH.toFixed(1)} / max(up, 0.02);
        vec2 to = at + way * t;
        float n = floor(to.y / ${LAMPS.toFixed(1)}); float side = mod(n, 2.0) * 2.0 - 1.0;
        vec2 off = to - vec2(side * ${(LAMP_OUT - 1.5).toFixed(1)}, (n + 0.5) * ${LAMPS.toFixed(1)});
        vec2 dir = normalize(way + 0.0001);
        float wide = dot(off, vec2(-dir.y, dir.x)); float long_ = dot(off, dir);
        float soft = 0.5 + t * 0.05;
        return exp(-wide * wide / (soft * soft)) * exp(-long_ * long_ / (30.0 + t * t * 0.12)) * ramp(120.0, 30.0, t);
      }
      void main() {
        vec2 p = vAt.xz;
        vec2 q = vec2(p.x, -p.y);
        vec2 near = q - floor(q / S + 0.5) * S;
        vec2 off = abs(near);
        vec2 past = max(-q, q - SIZE);
        /* Streets end at the last crossing. */
        float roadX = past.y < R ? off.x : 99.0;
        float roadZ = past.x < R ? off.y : 99.0;
        /* The outer blocks are paved as well, but not the open country in the north. */
        float inside = step(max(past.x, -q.y), R + 48.0) * step(q.y - SIZE.y, R + ${PAVEMENT.toFixed(1)});
        if (past.x > R + 1.0) roadX = 99.0;
        if (past.y > R + 1.0) roadZ = 99.0;
        float d = min(roadX, roadZ);
        float road = edge(R, d);
        float kerb = edge(R + 0.28, d) - road;
        float near_ = ramp(60.0, 12.0, vFar);
        float worn = noise(p * 0.23) * 0.6 + noise(p * 0.9) * 0.4;
        float grain = mix(1.0, 0.86 + 0.28 * noise(p * 21.0), near_) * (0.86 + 0.28 * worn);
        vec3 color = mix(vec3(0.026, 0.034, 0.042), vec3(0.085, 0.092, 0.112), inside);
        /* Paving in slabs. */
        vec2 slab = abs(fract(p / 2.0) - 0.5) * 2.0;
        color *= (1.0 - 0.34 * edge(0.02, 1.0 - max(slab.x, slab.y)) * ramp(70.0, 20.0, vFar)  - 0.10 + 0.2 * hash(floor(p / 2.0))) * inside + 1.0 - inside;
        color = mix(color, vec3(0.040, 0.043, 0.052), road);
        color = mix(color, vec3(0.15, 0.16, 0.19), kerb * inside);
        float crossing = step(max(roadX, roadZ), R + 5.0);
        /* The middle of the street, and stripes for people to cross. */
        float across = roadX < roadZ ? near.x : near.y;
        float along = roadX < roadZ ? q.y : q.x;
        float other = max(roadX, roadZ);
        float dash = edge(0.09, abs(across)) * step(fract(along / 5.0), 0.5) * (1.0 - crossing);
        float stripes = edge(0.27, abs(fract(across / 1.2 + 0.5) - 0.5) * 1.2) * step(R + 1.2, other) * step(other, R + 4.2) * step(abs(across), R - 0.5);
        /* Paint wears off, and tyres leave two darker tracks in each lane. */
        color *= 1.0 - 0.16 * road * (1.0 - crossing) * exp(-pow((abs(abs(across) - 3.2) - 0.85) / 0.35, 2.0));
        color = mix(color, vec3(0.30, 0.32, 0.36), (dash + stripes) * road * (0.72 + 0.28 * ramp(0.25, 0.5, noise(p * 3.1))));
        /* A gutter by the kerb. */
        color *= 1.0 - 0.35 * road * edge(0.4, abs(d - R + 0.3));
        color *= grain;
        float wet = (road * (0.35 + 0.65 * ramp(0.42, 0.62, worn)) + 0.22 * inside * (1.0 - road)) * ramp(170.0, 40.0, vFar);

        float on = power(p);
        float pools = 0.0;
        if (roadX < 24.0) pools += lamps(near.x, -q.y);
        if (roadZ < 24.0) pools += lamps(near.y * -1.0, q.x);
        vec3 lit = MOON * 0.55 + LAMP * (pools * 3.6 + 0.35 * inside * (1.0 - road)) * on + vec3(1.0, 0.95, 0.88) * beam(vec3(p.x, 0.0, p.y)) * 7.0;
        /* Light from each object that runs again. */
        for (int i = 0; i < ${places.length}; i++) {
          vec2 a = p - uWave[i].xy;
          float close = max(0.0, 1.0 - dot(a, a) / 900.0);
          lit += vec3(0.75, 0.85, 1.0) * min(1.0, uWave[i].z / 24.0) * 1.1 * close * close * close;
        }
        /* The car stands on the ground. */
        vec2 c = p - uCar.xy;
        vec2 under = abs(vec2(dot(c, uCar.zw) / 2.5, dot(c, vec2(-uCar.w, uCar.z)) / 1.15));
        lit *= 1.0 - 0.85 * ramp(1.35, 0.72, length(pow(under, vec2(3.0))));
        vec3 shown = color * lit;
        /* The street is damp: lamps and sky lie on it as long soft streaks. */
        vec3 way = normalize(vAt - cameraPosition);
        float bump = (noise(p * 5.0) - 0.5) * 0.10 * near_;
        vec3 back = normalize(vec3(way.x + bump, -way.y, way.z + bump));
        float shine = fresnel(back.y, 0.04) * wet;
        float streaks = 0.0;
        if (uFine > 0.5 && roadX < 16.0) streaks += mirrored(vec2(near.x, -q.y), vec2(back.x, back.z), back.y);
        if (uFine > 0.5 && roadZ < 16.0) streaks += mirrored(vec2(near.y * -1.0, q.x), vec2(back.z, back.x), back.y);
        shown += shine * (around(back, 0.35, on) + LAMP * streaks * on * 5.0);
        gl_FragColor = vec4(haze(shown, vFar), 1.0);
        ${FINISH}
      }`,
  });
  const mesh = new Mesh(new PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2), material);
  mesh.position.set((COLUMNS * BLOCK) / 2, 0, (-ROWS * BLOCK) / 2);
  /* After what stands on it, and the sky after that, so that nothing is worked out that cannot be seen. */
  mesh.renderOrder = 1;
  return mesh;
}

/* ---- Buildings ---- */

const GROUND_FLOOR = 4.4;

function houses(boxes: Box[]) {
  const random = seeded(67);
  /* Tall ones get a narrower top, and every one something on its roof. */
  const blocks: (Box & { y: number; seed: number; plain: number })[] = [];
  for (const { x, z, w, d, h } of boxes) {
    const seed = random();
    const step = h > 20 && Math.min(w, d) > 9 ? 0.55 + random() * 0.25 : 1;
    blocks.push({ x, z, w, d, h: h * step, y: 0, seed, plain: 0 });
    if (step < 1) blocks.push({ x, z, w: w * 0.72, d: d * 0.72, h: h * (1 - step), y: h * step, seed, plain: 0 });
    const top = step < 1 ? 0.72 : 1;
    /* A ledge over the ground floor, one round each top, and what stands on the roof. */
    const ledge = (y: number, share: number, out: number, high: number) => blocks.push({ x, z, w: w * share + out * 2, d: d * share + out * 2, h: high, y, seed, plain: 1 });
    ledge(GROUND_FLOOR - 0.35, 1, 0.22, 0.35);
    ledge(h * step - 0.12, 1, 0.28, 0.5);
    if (step < 1) ledge(h - 0.12, 0.72, 0.24, 0.5);
    const above = h + 0.38;
    blocks.push({ x: x + (random() - 0.5) * w * 0.3, z: z + (random() - 0.5) * d * 0.3, w: w * top * (0.2 + random() * 0.25), d: d * top * (0.2 + random() * 0.25), h: 1.2 + random() * 1.6, y: above, seed, plain: 1 });
  }
  const geometry = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const seeds = new Float32Array(blocks.length * 2);
  const material = new ShaderMaterial({
    uniforms: light,
    vertexShader: `invariant gl_Position; attribute vec2 aSeed; varying vec3 vAt; varying vec3 vIn; flat varying vec3 vSize; flat varying vec3 vFace; flat varying vec2 vSeed; varying float vFar; varying float vOn; ${SHARED}
      void main() {
        vSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vIn = (position + vec3(0.5, 0.0, 0.5)) * vSize; vFace = normal; vSeed = aSeed;
        vec4 at = instanceMatrix * vec4(position, 1.0); vAt = at.xyz; vOn = power(vAt.xz);
        vec4 seen = viewMatrix * at; vFar = -seen.z; gl_Position = projectionMatrix * seen;
      }`,
    fragmentShader: `varying vec3 vAt; varying vec3 vIn; flat varying vec3 vSize; flat varying vec3 vFace; flat varying vec2 vSeed; varying float vFar; varying float vOn; ${SHARED}
      void main() {
        float roof = step(0.5, vFace.y);
        bool side = abs(vFace.x) > 0.5;
        float u = side ? vIn.z : vIn.x;
        float wide = side ? vSize.z : vSize.x;
        float v = vAt.y;
        float foot = vAt.y - vIn.y;
        float on = vOn;
        float close = ramp(75.0, 25.0, vFar);
        vec3 look = normalize(vAt - cameraPosition);
        /* The way one looks at the wall: along it, up, and into it. */
        vec3 way = vec3(side ? look.z : look.x, look.y, max(0.02, -dot(look, vFace)));
        vec3 wall = mix(vec3(0.060, 0.070, 0.098), vec3(0.118, 0.110, 0.115), vSeed.x);
        vec2 face = vec2(u, v);
        /* Rain has marked the walls, and some are of brick, some of large panels. */
        float marks = 0.80 + 0.26 * noise(vec2(u * 1.3 + vSeed.x * 40.0, v * 0.16)) + 0.12 * (noise(face * 6.0) - 0.5) * close;
        if (roof < 0.5 && vSeed.y < 0.5) {
          bool brick = fract(vSeed.x * 13.7) < 0.5;
          vec2 unit = brick ? vec2(0.46, 0.15) : vec2(2.3, 1.6);
          vec2 g = face / unit; if (brick) g.x += 0.5 * mod(floor(g.y), 2.0);
          vec2 fw = fwidth(face / unit);
          float fade = ramp(0.7, 0.2, max(fw.x, fw.y));
          vec2 e = abs(fract(g) - 0.5);
          float seam = max(ramp(0.5 - (brick ? 0.05 : 0.012) - fw.x, 0.5, e.x), ramp(0.5 - (brick ? 0.1 : 0.016) - fw.y, 0.5, e.y));
          marks *= 1.0 + fade * ((hash(floor(g)) - 0.5) * (brick ? 0.34 : 0.10) - 0.34 * seam);
        }
        wall *= marks;
        float shade = mix(side ? 0.62 : 0.95, 1.25, roof);
        vec3 lit = MOON * 0.62 * shade;
        /* Lamps light the walls from below, and dirt and shade gather at the foot and under each ledge. */
        lit += LAMP * on * 1.7 * exp(-v * 0.22) * (1.0 - roof);
        lit += vec3(1.0, 0.95, 0.88) * beam(vAt) * 3.0 * (1.0 - roof);
        float under = 1.0;
        if (vSeed.y < 0.5 && roof < 0.5) {
          under = 1.0 - 0.5 * ramp(0.9, 0.0, vSize.y - vIn.y);
          if (foot < 0.1 && v < ${GROUND_FLOOR.toFixed(1)}) under *= (1.0 - 0.45 * ramp(1.0, 0.3, ${GROUND_FLOOR.toFixed(1)} - v)) * (0.6 + 0.4 * ramp(0.0, 0.8, v));
        }
        vec3 color = wall * lit * under;
        color += around(reflect(look, vFace), 0.7, on) * fresnel(way.z, 0.03) * 0.35;

        /* Windows: apart, in bands, or tall, and shops along the street. They lie back in the wall. */
        if (roof < 0.5 && vSeed.y < 0.5) {
          float kind = floor(fract(vSeed.x * 7.3) * 3.0);
          bool shop = foot < 0.1 && v < ${GROUND_FLOOR.toFixed(1)};
          vec2 pitch = kind < 0.5 ? vec2(2.3, 3.2) : kind < 1.5 ? vec2(4.6, 3.4) : vec2(1.7, 3.6);
          vec2 pane = kind < 0.5 ? vec2(0.27, 0.29) : kind < 1.5 ? vec2(0.46, 0.24) : vec2(0.27, 0.41);
          float from = foot < 0.1 ? ${GROUND_FLOOR.toFixed(1)} : foot + 0.6;
          float columns = max(1.0, floor((wide - 1.2) / pitch.x));
          if (shop) {
            columns = max(1.0, floor((wide - 0.8) / 4.4));
            pitch = vec2((wide - 0.8) / columns, 4.0); pane = vec2(0.45, 0.42); from = 0.0;
          }
          float su = (u - (wide - columns * pitch.x) * 0.5) / pitch.x;
          float sv = (v - from) / pitch.y;
          vec2 cell = floor(vec2(su, sv));
          vec2 f = (fract(vec2(su, sv)) - 0.5) * pitch;
          vec2 open = pane * pitch;
          float valid = step(0.0, su) * step(su, columns) * step(0.0, sv) * step(from + (cell.y + 1.0) * pitch.y, foot + vSize.y + 0.1);
          vec2 w = max(fwidth(vec2(u, v)), vec2(0.001));
          float fine = ramp(0.75, 0.25, max(w.x / pitch.x, w.y / pitch.y));
          float hole = mix(4.0 * pane.x * pane.y, ramp(open.x + w.x, open.x - w.x, abs(f.x)) * ramp(open.y + w.y, open.y - w.y, abs(f.y)), fine) * valid;
          if (hole > 0.0) {
            float n = hash(cell + vec2(vSeed.x * 91.0 + (side ? 17.0 : 0.0), vSize.x + foot));
            float home = step(n, shop ? 0.72 : 0.40) * ramp(n * 0.9, n * 0.9 + 0.1, on);
            vec3 tint = mix(vec3(1.0, 0.74, 0.47), vec3(0.74, 0.85, 1.0), step(0.72, fract(n * 37.0)));
            float bright = 0.55 + 0.75 * fract(n * 91.0);
            /* Through the depth of the wall to the glass. */
            vec2 q = f + way.xy / way.z * (shop ? 0.35 : 0.24) * fine;
            vec2 in_ = open - abs(q);
            vec3 seen;
            if (min(in_.x, in_.y) < 0.0 && fine > 0.5) seen = wall * lit * (in_.y < 0.0 ? (q.y < 0.0 ? 1.15 : 0.25) : 0.55) + tint * home * 0.05;
            else {
              float bar = shop ? abs(abs(q.x) - open.x * 0.34) : kind > 0.5 && kind < 1.5 ? abs(fract(q.x / 1.4) - 0.5) * 1.4 : abs(q.x);
              float frame = max(ramp(0.035 + w.x, 0.035, bar), ramp(0.07 + w.x, 0.07, min(in_.x, in_.y))) * fine;
              vec3 inside = home > 0.0 && close * uFine > 0.0 && way.z > 0.05 ? mix(tint * 0.52, room(q + pitch * 0.5, way, vec3(pitch, shop ? 6.0 : 4.0), tint, n), close) : tint * 0.52;
              /* A blind, half down in some. */
              float blind = shop ? 0.0 : step(0.55, fract(n * 13.0)) * step(open.y * (1.0 - 1.4 * fract(n * 53.0)), q.y);
              inside = mix(inside, tint * 0.62, blind * 0.8);
              vec3 mirror = around(reflect(look, vFace), 0.05, on) * fresnel(way.z, 0.07) * 1.4;
              seen = mix(MOON * 0.016 * (0.6 + 0.8 * noise(q * 0.8 + n * 9.0)) + inside * max(home * bright, 0.03 * on) + mirror, wall * lit * 0.45, frame * 0.9);
              seen *= mix(1.0, 0.72 + 0.28 * ramp(0.0, 0.5, open.y - q.y), fine);
            }
            color = mix(color, seen, hole);
          }
        }
        gl_FragColor = vec4(haze(color, vFar), 1.0);
        ${FINISH}
      }`,
  });
  const mesh = new InstancedMesh(geometry, material, blocks.length);
  const matrix = new Matrix4();
  blocks.forEach(({ x, y, z, w, d, h, seed, plain }, i) => {
    mesh.setMatrixAt(i, matrix.makeScale(w, h, d).setPosition(x, y, z));
    seeds.set([seed, plain], i * 2);
  });
  geometry.setAttribute("aSeed", new InstancedBufferAttribute(seeds, 2));
  mesh.frustumCulled = false;
  /* Only how far away they are first, so that no wall is worked out that another one hides. */
  const first = new InstancedMesh(geometry, new ShaderMaterial({ colorWrite: false, vertexShader: "invariant gl_Position; void main() { gl_Position = projectionMatrix * (viewMatrix * (instanceMatrix * vec4(position, 1.0))); }", fragmentShader: "void main() {}" }), blocks.length);
  first.instanceMatrix = mesh.instanceMatrix;
  first.frustumCulled = false;
  first.renderOrder = -2;
  mesh.renderOrder = -1;
  return new Group().add(first, mesh);
}

/* ---- Street lamps ---- */

function streetLamps() {
  const at: [x: number, z: number, turn: number][] = [];
  const side = (n: number) => (((n % 2) + 2) % 2) * 2 - 1;
  for (let i = 0; i <= COLUMNS; i++) for (let n = (-ROWS * BLOCK) / LAMPS; n < 0; n++) at.push([i * BLOCK + side(n) * LAMP_OUT, (n + 0.5) * LAMPS, side(n) > 0 ? Math.PI : 0]);
  for (let j = 0; j <= ROWS; j++) for (let n = 0; n < (COLUMNS * BLOCK) / LAMPS; n++) at.push([(n + 0.5) * LAMPS, -j * BLOCK + side(n) * LAMP_OUT, side(n) > 0 ? Math.PI / 2 : -Math.PI / 2]);

  /* A tapered post on a foot, an arm that bends out over the street, and a flat head. */
  const bend = new QuadraticBezierCurve3(new Vector3(0, LAMP_HIGH - 1.1, 0), new Vector3(0, LAMP_HIGH + 0.1, 0), new Vector3(1.25, LAMP_HIGH, 0));
  const dark = mergeGeometries([
    new CylinderGeometry(0.055, 0.1, LAMP_HIGH - 1.1, 12).translate(0, (LAMP_HIGH - 1.1) / 2, 0),
    new CylinderGeometry(0.12, 0.17, 0.75, 16).translate(0, 0.375, 0),
    new TubeGeometry(bend, 12, 0.05, 8),
    new SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.55, 0.13, 0.17).translate(1.6, LAMP_HIGH - 0.06, 0),
  ]);
  const parts = [
    { shape: dark, glow: false },
    { shape: new SphereGeometry(1, 16, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(0.48, 0.05, 0.14).translate(1.6, LAMP_HIGH - 0.06, 0), glow: true },
  ];
  const group = new Group();
  const matrix = new Matrix4();
  for (const { shape, glow } of parts) {
    const material = new ShaderMaterial({
      uniforms: light,
      vertexShader: `varying vec3 vAt; varying vec3 vNormal; varying float vFar;
        void main() { vec4 at = instanceMatrix * vec4(position, 1.0); vAt = at.xyz; vNormal = mat3(instanceMatrix) * normal; vec4 seen = viewMatrix * at; vFar = -seen.z; gl_Position = projectionMatrix * seen; }`,
      fragmentShader: `varying vec3 vAt; varying vec3 vNormal; varying float vFar; ${SHARED}
        void main() { float on = power(vAt.xz);
          ${
            glow
              ? "vec3 color = mix(vec3(0.05), LAMP * 2.8, on);"
              : `vec3 n = normalize(vNormal); vec3 look = normalize(vAt - cameraPosition);
          vec3 color = vec3(0.07, 0.08, 0.10) * (MOON * (0.4 + 0.6 * max(0.0, dot(n, vec3(-0.42, 0.74, 0.52)))) + LAMP * on * ramp(2.0, 7.0, vAt.y) * 0.6) + around(reflect(look, n), 0.3, on) * fresnel(max(0.0, -dot(look, n)), 0.12);`
          }
          gl_FragColor = vec4(haze(color, vFar), 1.0);
          ${FINISH}
        }`,
    });
    const mesh = new InstancedMesh(shape, material, at.length);
    at.forEach(([x, z, turn], i) => mesh.setMatrixAt(i, matrix.makeRotationY(turn).setPosition(x, 0, z)));
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  group.add(halos(at.map(([x, z, turn]) => ({ x: x + Math.cos(turn) * 1.6, y: LAMP_HIGH - 0.12, z: z - Math.sin(turn) * 1.6, size: 2.6 }))));
  return group;
}

/* The glow in the damp air round each lamp. It always faces the camera. */
export function halos(at: { x: number; y: number; z: number; size: number }[]) {
  const material = new ShaderMaterial({
    uniforms: light,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: `varying vec2 vIn; varying float vOn; varying float vFar; ${SHARED}
      void main() { vec3 at = instanceMatrix[3].xyz; vOn = power(at.xz); vIn = position.xy * 2.0;
        vec4 seen = viewMatrix * vec4(at, 1.0); vFar = -seen.z; seen.xy += position.xy * instanceMatrix[0].x; seen.z += 0.3; gl_Position = projectionMatrix * seen; if (vOn < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
    fragmentShader: `varying vec2 vIn; varying float vOn; varying float vFar; ${SHARED}
      void main() { float d = length(vIn); float a = max(0.0, 1.0 - d); 
        gl_FragColor = vec4(LAMP * (0.16 * a * a + 0.5 * pow(a, 8.0)) * vOn * exp(-pow(vFar * ${FOG.toFixed(4)}, 2.0)), 1.0);
        ${FINISH}
      }`,
  });
  const mesh = new InstancedMesh(new PlaneGeometry(1, 1), material, at.length);
  const matrix = new Matrix4();
  at.forEach(({ x, y, z, size }, i) => mesh.setMatrixAt(i, matrix.makeScale(size, size, size).setPosition(x, y, z)));
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return mesh;
}

/* ---- The hill, and the sky ---- */

export const hillAt = (away: number) => HILL.height * (0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, away / HILL.radius)));

function hill() {
  const geometry = new PlaneGeometry(HILL.radius * 2, HILL.radius * 2, 56, 56).rotateX(-Math.PI / 2);
  const points = geometry.attributes.position as BufferAttribute;
  for (let i = 0; i < points.count; i++) points.setY(i, hillAt(Math.hypot(points.getX(i), points.getZ(i))) - 0.05);
  const material = new ShaderMaterial({
    uniforms: light,
    vertexShader: `varying vec3 vAt; varying float vFar;
      void main() { vec4 at = modelMatrix * vec4(position, 1.0); vAt = at.xyz; vec4 seen = viewMatrix * at; vFar = -seen.z; gl_Position = projectionMatrix * seen; }`,
    /* Height lines, as on a map. */
    fragmentShader: `varying vec3 vAt; varying float vFar; ${SHARED}
      void main() { float h = vAt.y / 1.5; float w = fwidth(h);
        float ring = ramp(w * 1.4, 0.0, abs(fract(h + 0.5) - 0.5)) * ramp(0.1, 0.5, vAt.y);
        vec3 color = vec3(0.026, 0.034, 0.042) * MOON * (0.55 + vAt.y * 0.03) + vec3(0.10, 0.13, 0.20) * ring;
        gl_FragColor = vec4(haze(color, vFar), 1.0);
        ${FINISH}
      }`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.position.set(HILL.x, 0, HILL.z);
  return mesh;
}

function sky() {
  const material = new ShaderMaterial({
    uniforms: light,
    side: BackSide,
    depthWrite: false,
    vertexShader: `varying vec3 vWay; void main() { vWay = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position.z = gl_Position.w * 0.999999; }`,
    fragmentShader: `varying vec3 vWay; ${SHARED}
      void main() { vec3 way = normalize(vWay); float up = max(0.0, way.y);
        vec3 low = uNight + vec3(0.017, 0.017, 0.021) * uGlow;
        vec3 color = mix(low, vec3(0.0016, 0.0024, 0.0060), ramp(0.0, 0.5, up));
        vec3 q = way * 170.0; vec3 id = floor(q);
        float n = hash(id.xy + id.z * 31.7);
        float star = step(0.9965, n) * ramp(0.42, 0.1, length(fract(q) - 0.5)) * ramp(0.03, 0.25, up);
        color += vec3(0.75, 0.83, 1.0) * star * (1.0 - 0.6 * uGlow) * (0.3 + 0.7 * fract(n * 7919.0));
        gl_FragColor = vec4(color, 1.0);
        ${FINISH}
      }`,
  });
  const mesh = new Mesh(new SphereGeometry(10, 32, 16), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return mesh;
}

/* ---- The line on the road ---- */

/* Shown from the first stop up to `shown` metres, and brightest from `from` on, where the car still has to go. */
export class Trail {
  readonly mesh: Mesh;
  readonly uniforms = { ...light, uShown: { value: 0 }, uFrom: { value: 0 } };

  constructor() {
    const half = 0.17;
    const at = new Float32Array(line.length * 6);
    const along = new Float32Array(line.length * 4);
    const index: number[] = [];
    line.forEach(({ x, z }, i) => {
      const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]];
      const long = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const [nx, nz] = [(-(b.z - a.z) / long) * half, ((b.x - a.x) / long) * half];
      at.set([x + nx, 0.05, z + nz, x - nx, 0.05, z - nz], i * 6);
      along.set([far[i], 1, far[i], -1], i * 4);
      if (i) index.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2 - 1, i * 2, i * 2 + 1);
    });
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(at, 3));
    geometry.setAttribute("aAlong", new BufferAttribute(along, 2));
    geometry.setIndex(index);
    const material = new ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      vertexShader: `attribute vec2 aAlong; varying float vAlong; varying float vFar;
        void main() { vAlong = aAlong.x; vec4 seen = viewMatrix * vec4(position, 1.0); vFar = -seen.z; gl_Position = projectionMatrix * seen; }`,
      fragmentShader: `varying float vAlong; varying float vFar; uniform float uShown; uniform float uFrom; ${SHARED}
        void main() { if (vAlong > uShown) discard;
          float next = ramp(uFrom - 3.0, uFrom + 3.0, vAlong);
          /* Light runs along it in the direction to go. */
          float run = pow(1.0 - fract((vAlong - uTime * 14.0) / -34.0), 6.0);
          float strength = mix(0.16, 0.62 + 0.9 * run, next);
          gl_FragColor = vec4(vec3(1.0) * strength * 1.4, exp(-pow(vFar * ${(FOG * 0.8).toFixed(4)}, 2.0)) * min(1.0, strength + 0.15));
          ${FINISH}
        }`,
    });
    this.mesh = new Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }
}

/* A small figure on top of the hill, who waves. */
export function person() {
  const group = new Group();
  const coat = new MeshBasicMaterial({ color: "#c08a5c" });
  const skin = new MeshBasicMaterial({ color: "#d8c0ab" });
  const dark = new MeshBasicMaterial({ color: "#26304c" });
  const add = (mesh: Mesh, x: number, y: number) => {
    mesh.position.set(x, y, 0);
    group.add(mesh);
    return mesh;
  };
  add(new Mesh(new CylinderGeometry(0.2, 0.26, 0.75, 14), coat), 0, 1.15);
  add(new Mesh(new SphereGeometry(0.17, 16, 12), skin), 0, 1.72);
  for (const x of [-0.11, 0.11]) add(new Mesh(new CylinderGeometry(0.09, 0.08, 0.8, 10), dark), x, 0.4);
  const arm = (x: number) => add(new Mesh(new CylinderGeometry(0.065, 0.06, 0.66, 10).translate(0, 0.33, 0), coat), x, 1.42);
  arm(-0.24).rotation.z = 2.9;
  const wave = arm(0.24);
  group.position.set(HILL.x, HILL.height, HILL.z);
  return { group, wave: (time: number) => (wave.rotation.z = -0.35 + 0.35 * Math.sin(time * 7)) };
}

export function town(boxes: Box[]) {
  const group = new Group();
  group.add(sky(), ground(), houses(boxes), streetLamps(), hill());
  return group;
}
