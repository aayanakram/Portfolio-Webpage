import {
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  Vector4,
} from "three";
import { random as seeded } from "../accelerator/random.ts";
import { BLOCK, type Box, COLUMNS, far, HILL, line, PAVEMENT, places, ROAD, ROWS } from "./map.ts";

/* A street lamp stands every so many metres, on alternate sides, and none in the middle of a block, where the objects are looked at from. */
const LAMPS = 30;
const LAMP_OUT = ROAD + 1;
const LAMP_HIGH = 6.4;
export const NIGHT = "#070b16";
export const FOG = 0.0052;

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
};

const SHARED = `
  uniform float uTime; uniform vec3 uWave[${places.length}]; uniform vec4 uCar; uniform float uGlow; uniform vec3 uNight;
  const vec3 LAMP = vec3(1.0, 0.70, 0.42);
  const vec3 MOON = vec3(0.50, 0.59, 0.86);
  /* Like smoothstep, but it may also run downwards, which GLSL leaves undefined. */
  float ramp(float from, float to, float x) { float t = clamp((x - from) / (to - from), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float power(vec2 p) {
    float v = 0.0;
    for (int i = 0; i < ${places.length}; i++) v = max(v, ramp(0.0, 16.0, uWave[i].z - distance(p, uWave[i].xy)));
    return v;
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
  vec3 haze(vec3 color, float far) {
    float f = 1.0 - exp(-pow(far * ${FOG.toFixed(4)}, 2.0));
    return mix(color, uNight + vec3(0.017, 0.017, 0.021) * uGlow, f);
  }`;
const FINISH = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;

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
      void main() {
        vec2 p = vAt.xz;
        vec2 q = vec2(p.x, -p.y);
        vec2 near = q - floor(q / S + 0.5) * S;
        vec2 off = abs(near);
        vec2 past = max(-q, q - SIZE);
        /* Streets end at the last crossing. */
        float roadX = past.y < R ? off.x : 99.0;
        float roadZ = past.x < R ? off.y : 99.0;
        float inside = step(max(past.x, past.y), R + ${PAVEMENT.toFixed(1)});
        if (past.x > R + 1.0) roadX = 99.0;
        if (past.y > R + 1.0) roadZ = 99.0;
        float d = min(roadX, roadZ);
        float road = edge(R, d);
        float kerb = edge(R + 0.28, d) - road;
        float grain = 0.94 + 0.12 * hash(floor(p * 28.0)) * ramp(26.0, 6.0, vFar);
        vec3 color = mix(vec3(0.026, 0.034, 0.042), vec3(0.085, 0.092, 0.112), inside);
        /* Paving in slabs. */
        vec2 slab = abs(fract(p / 2.0) - 0.5) * 2.0;
        color *= 1.0 - 0.22 * edge(0.04, 1.0 - max(slab.x, slab.y)) * inside * ramp(70.0, 20.0, vFar);
        color = mix(color, vec3(0.040, 0.043, 0.052), road);
        color = mix(color, vec3(0.15, 0.16, 0.19), kerb * inside);
        float crossing = step(max(roadX, roadZ), R + 5.0);
        /* The middle of the street, and stripes for people to cross. */
        float across = roadX < roadZ ? near.x : near.y;
        float along = roadX < roadZ ? q.y : q.x;
        float other = max(roadX, roadZ);
        float dash = edge(0.09, abs(across)) * step(fract(along / 5.0), 0.5) * (1.0 - crossing);
        float stripes = edge(0.27, abs(fract(across / 1.2 + 0.5) - 0.5) * 1.2) * step(R + 1.2, other) * step(other, R + 4.2) * step(abs(across), R - 0.5);
        color = mix(color, vec3(0.30, 0.32, 0.36), (dash + stripes) * road);
        color *= grain;

        float on = power(p);
        float pools = 0.0;
        if (roadX < 24.0) pools += lamps(near.x, -q.y);
        if (roadZ < 24.0) pools += lamps(near.y * -1.0, q.x);
        vec3 lit = MOON * 0.55 + LAMP * pools * on * 3.6 + vec3(1.0, 0.95, 0.88) * beam(vec3(p.x, 0.0, p.y)) * 7.0;
        /* Light from each object that runs again. */
        for (int i = 0; i < ${places.length}; i++) {
          vec2 a = p - uWave[i].xy;
          lit += vec3(0.75, 0.85, 1.0) * min(1.0, uWave[i].z / 24.0) * 2.6 * exp(-dot(a, a) / 190.0);
        }
        /* The car stands on the ground. */
        vec2 c = p - uCar.xy;
        vec2 under = abs(vec2(dot(c, uCar.zw) / 2.5, dot(c, vec2(-uCar.w, uCar.z)) / 1.15));
        lit *= 1.0 - 0.85 * ramp(1.35, 0.72, length(pow(under, vec2(3.0))));
        gl_FragColor = vec4(haze(color * lit, vFar), 1.0);
        ${FINISH}
      }`,
  });
  const mesh = new Mesh(new PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2), material);
  mesh.position.set((COLUMNS * BLOCK) / 2, 0, (-ROWS * BLOCK) / 2);
  return mesh;
}

/* ---- Buildings ---- */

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
    blocks.push({ x: x + (random() - 0.5) * w * 0.3, z: z + (random() - 0.5) * d * 0.3, w: w * top * (0.2 + random() * 0.25), d: d * top * (0.2 + random() * 0.25), h: 1.2 + random() * 1.6, y: h, seed, plain: 1 });
  }
  const geometry = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const seeds = new Float32Array(blocks.length * 2);
  const material = new ShaderMaterial({
    uniforms: light,
    vertexShader: `attribute vec2 aSeed; varying vec3 vAt; varying vec3 vIn; flat varying vec3 vSize; flat varying vec3 vFace; flat varying vec2 vSeed; varying float vFar;
      void main() {
        vSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vIn = (position + vec3(0.5, 0.0, 0.5)) * vSize; vFace = normal; vSeed = aSeed;
        vec4 at = instanceMatrix * vec4(position, 1.0); vAt = at.xyz;
        vec4 seen = viewMatrix * at; vFar = -seen.z; gl_Position = projectionMatrix * seen;
      }`,
    fragmentShader: `varying vec3 vAt; varying vec3 vIn; flat varying vec3 vSize; flat varying vec3 vFace; flat varying vec2 vSeed; varying float vFar; ${SHARED}
      float inset(float at, float half_, float w) { return ramp(half_ + w, half_ - w, abs(at)); }
      void main() {
        float roof = step(0.5, vFace.y);
        float side = abs(vFace.x) > 0.5 ? 1.0 : 0.0;
        float u = side > 0.5 ? vIn.z : vIn.x;
        float wide = side > 0.5 ? vSize.z : vSize.x;
        float v = vAt.y;
        float on = power(vAt.xz);
        vec3 wall = mix(vec3(0.060, 0.070, 0.098), vec3(0.105, 0.108, 0.125), vSeed.x);
        float shade = mix(side > 0.5 ? 0.62 : 0.95, 1.25, roof);
        vec3 lit = MOON * 0.62 * shade;
        /* Lamps light the walls from below. */
        lit += LAMP * on * 1.5 * exp(-v * 0.24) * (1.0 - roof);
        lit += vec3(1.0, 0.95, 0.88) * beam(vAt) * 3.0 * (1.0 - roof);
        vec3 color = wall * lit;
        /* An edge along the top of each block catches the moon. */
        float rim = ramp(0.35, 0.1, vSize.y - vIn.y) * (1.0 - roof);
        color += MOON * 0.05 * rim;

        /* Windows: apart, in bands, or tall. */
        if (roof < 0.5 && vSeed.y < 0.5) {
          float kind = floor(fract(vSeed.x * 7.3) * 3.0);
          vec2 pitch = kind < 0.5 ? vec2(2.3, 3.2) : kind < 1.5 ? vec2(4.6, 3.4) : vec2(1.7, 3.6);
          vec2 pane = kind < 0.5 ? vec2(0.27, 0.27) : kind < 1.5 ? vec2(0.47, 0.2) : vec2(0.24, 0.4);
          float columns = max(1.0, floor((wide - 1.2) / pitch.x));
          float su = (u - (wide - columns * pitch.x) * 0.5) / pitch.x;
          float sv = (v - 1.0) / pitch.y;
          vec2 cell = floor(vec2(su, sv));
          vec2 f = fract(vec2(su, sv)) - 0.5;
          float valid = step(0.0, su) * step(su, columns) * step(0.0, sv) * step(vAt.y - vIn.y, v - 0.6) * step((cell.y + 0.9) * pitch.y + 1.0, vAt.y - vIn.y + vSize.y);
          vec2 w = max(fwidth(vec2(su, sv)), vec2(0.001));
          /* From afar the panes run into one even tone. */
          float fine = ramp(0.9, 0.35, max(w.x, w.y));
          float glass = mix(4.0 * pane.x * pane.y, inset(f.x, pane.x, w.x) * inset(f.y, pane.y, w.y), fine) * valid;
          float n = hash(cell + vec2(vSeed.x * 91.0 + side * 17.0, vSize.x));
          float home = step(n, 0.42) * ramp(n * 0.9, n * 0.9 + 0.1, on);
          vec3 tint = mix(vec3(1.0, 0.72, 0.43), vec3(0.72, 0.84, 1.0), step(0.72, fract(n * 37.0)));
          color = mix(color, MOON * 0.028, glass * 0.75);
          color += tint * glass * home * (0.42 + 0.75 * fract(n * 91.0));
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
  return mesh;
}

/* ---- Street lamps ---- */

function streetLamps() {
  const at: [x: number, z: number, turn: number][] = [];
  const side = (n: number) => (((n % 2) + 2) % 2) * 2 - 1;
  for (let i = 0; i <= COLUMNS; i++) for (let n = (-ROWS * BLOCK) / LAMPS; n < 0; n++) at.push([i * BLOCK + side(n) * LAMP_OUT, (n + 0.5) * LAMPS, side(n) > 0 ? Math.PI : 0]);
  for (let j = 0; j <= ROWS; j++) for (let n = 0; n < (COLUMNS * BLOCK) / LAMPS; n++) at.push([(n + 0.5) * LAMPS, -j * BLOCK + side(n) * LAMP_OUT, side(n) > 0 ? Math.PI / 2 : -Math.PI / 2]);

  const parts = [
    { box: new BoxGeometry(0.14, LAMP_HIGH, 0.14).translate(0, LAMP_HIGH / 2, 0), glow: 0 },
    { box: new BoxGeometry(2, 0.1, 0.12).translate(0.95, LAMP_HIGH, 0), glow: 0 },
    { box: new BoxGeometry(0.9, 0.09, 0.26).translate(1.55, LAMP_HIGH - 0.09, 0), glow: 1 },
  ];
  const group = new Group();
  const matrix = new Matrix4();
  for (const { box, glow } of parts) {
    const material = new ShaderMaterial({
      uniforms: light,
      vertexShader: `varying vec3 vAt; varying float vFar;
        void main() { vec4 at = instanceMatrix * vec4(position, 1.0); vAt = at.xyz; vec4 seen = viewMatrix * at; vFar = -seen.z; gl_Position = projectionMatrix * seen; }`,
      fragmentShader: `varying vec3 vAt; varying float vFar; ${SHARED}
        void main() { float on = power(vAt.xz);
          vec3 color = ${glow ? "mix(vec3(0.05), LAMP * 2.6, on)" : "vec3(0.07, 0.08, 0.10) * (MOON + LAMP * on * ramp(2.0, 7.0, vAt.y))"};
          gl_FragColor = vec4(haze(color, vFar), 1.0);
          ${FINISH}
        }`,
    });
    const mesh = new InstancedMesh(box, material, at.length);
    at.forEach(([x, z, turn], i) => mesh.setMatrixAt(i, matrix.makeRotationY(turn).setPosition(x, 0, z)));
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  return group;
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
    vertexShader: `varying vec3 vWay; void main() { vWay = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); }`,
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
  mesh.renderOrder = -1;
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
