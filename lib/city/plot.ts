import { Color, DataTexture, DoubleSide, Group, LinearFilter, Mesh, ShaderMaterial, type Texture, Vector3, Vector4 } from "three";
import type { Place } from "./map.ts";
import { FINISH, light, powerAt, SHARED } from "./town.ts";
import { KINDS, type Yard } from "./yard.ts";

/* So many lamps light one plot. */
export const LAMPS = 8;
/* The map of what stands on the plot: its corner, its size in metres, and dots to a metre. */
const MAP = { x: -22, z: -27, size: 44, fine: 2 };

const is = (kind: keyof typeof KINDS) => `kind == ${KINDS[kind]}`;

const VERTEX = `attribute vec4 aLook; attribute vec3 aGlow; attribute vec2 aRoom;
  varying vec3 vAt; varying vec3 vNormal; varying vec2 vUv; varying vec3 vColor; varying float vFar;
  flat varying int vKind; flat varying vec3 vGlow; flat varying vec3 vRoom; varying float vOn;
  ${SHARED}
  void main() { vUv = uv; vColor = aLook.rgb; vKind = int(floor(aLook.a)); vRoom = vec3(aRoom, fract(aLook.a) / 0.98); vGlow = aGlow;
    vec4 at = modelMatrix * vec4(position, 1.0); vAt = at.xyz; vOn = power(vAt.xz); vNormal = mat3(modelMatrix) * normal;
    vec4 seen = viewMatrix * at; vFar = -seen.z; gl_Position = projectionMatrix * seen; }`;

const FRAGMENT = `varying vec3 vAt; varying vec3 vNormal; varying vec2 vUv; varying vec3 vColor; varying float vFar;
  flat varying int vKind; flat varying vec3 vGlow; flat varying vec3 vRoom; varying float vOn;
  uniform vec4 uHome; uniform vec4 uLamps[${LAMPS}]; uniform vec3 uTints[${LAMPS}]; uniform sampler2D uMap;
  /* Seconds since the object was started, or -1. How far the plot has woken up by now. How bright the strip in the pavement is. */
  uniform float uLife; uniform float uAwake; uniform float uEdge;
  ${SHARED}
  /* A line wherever v passes a whole number. It fades out before it gets finer than the screen. */
  float joint(float v, float half_) { float w = fwidth(v) + 0.0001; return ramp(half_ + w, half_, abs(fract(v + 0.5) - 0.5)) * ramp(0.6, 0.2, w); }
  void main() {
    int kind = vKind;
    float rough = vRoom.z;
    vec3 look = normalize(vAt - cameraPosition);
    vec3 n = normalize(vNormal);
    n *= gl_FrontFacing ? 1.0 : -1.0;
    vec3 aside = abs(n.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : normalize(cross(vec3(0.0, 1.0, 0.0), n));
    float close = ramp(80.0, 15.0, vFar);
    /* Metal sheet stands in ribs. */
    if (kind == ${KINDS.ribs}) n = normalize(n + aside * cos(vUv.x * 14.0) * 0.55 * ramp(0.4, 0.1, fwidth(vUv.x)));
    vec2 d = vAt.xz - uHome.xy;
    vec3 at = vec3(uHome.z * d.x - uHome.w * d.y, vAt.y, uHome.w * d.x + uHome.z * d.y);
    vec3 way = vec3(uHome.z * n.x - uHome.w * n.z, n.y, uHome.w * n.x + uHome.z * n.z);
    vec3 color = vColor;
    float on = vOn;
    float glow = vGlow.x * step(vGlow.y, uLife) * step(uLife, vGlow.z);
    float flat_ = step(0.9, n.y) * step(vAt.y, 0.3);

    float stain = 0.0;
    if (${is("ribs")}) color *= 0.92 + 0.12 * sin(vUv.x * 14.0) * ramp(0.5, 0.12, fwidth(vUv.x)) - 0.10 * joint(vUv.y / 3.0, 0.01);
    else if (${is("panels")}) { color *= (1.0 - 0.34 * max(joint(vUv.x / 2.4, 0.006), joint(vUv.y / 1.5, 0.009))) * (0.94 + 0.12 * hash(floor(vUv / vec2(2.4, 1.5)))); stain = 1.0; }
    else if (${is("hazard")}) color = mix(color, vec3(0.012), step(0.5, fract((vUv.x + vUv.y) * 1.2)));
    else if (${is("grass")}) { float blade = noise(vAt.xz * vec2(9.0, 26.0) + vAt.y * 7.0) * noise(vAt.xz * vec2(31.0, 13.0)); color *= 0.62 + 1.1 * blade * close + 0.3 * (1.0 - close) + 0.25 * (noise(vAt.xz * 0.7) - 0.5); }
    else if (${is("paving")}) { vec2 slab = vAt.xz / vec2(1.6, 0.8); slab.x += 0.5 * mod(floor(slab.y), 2.0);
      color *= (1.0 - 0.38 * max(joint(slab.x, 0.006), joint(slab.y, 0.011)) * close) * mix(1.0, 0.88 + 0.24 * hash(floor(slab)), close) * (0.90 + 0.2 * noise(vAt.xz * 14.0) * close); stain = 0.7; }
    else if (${is("plain")}) stain = rough * 0.8;
    /* Nothing outdoors is quite clean: broad marks, and a fine grain up close. */
    float marks = noise(vUv * 0.55 + vAt.y * 0.1) * 0.6 + noise(vUv * vec2(3.1, 1.3)) * 0.4;
    color *= 1.0 + stain * (0.30 * (marks - 0.5) + 0.12 * (noise(vUv * 23.0) - 0.5) * ramp(0.7, 0.2, 23.0 * max(fwidth(vUv.x), fwidth(vUv.y))));
    rough = clamp(rough + stain * 0.35 * (marks - 0.5), 0.03, 1.0);

    vec4 map = texture2D(uMap, (at.xz + way.xz * 0.6 - vec2(${MAP.x.toFixed(1)}, ${MAP.z.toFixed(1)})) / ${MAP.size.toFixed(1)});
    /* What stands close by takes light away near the ground, and a roof takes the moon. */
    float open = 1.0 - map.r * mix(0.55 * exp(-vAt.y * 0.7), 0.85, flat_);
    float roofed = map.g * ramp(map.b * 40.0 + 0.1, map.b * 40.0 - 0.4, vAt.y);
    vec3 lit = MOON * (0.13 + 0.24 * max(0.0, dot(way, vec3(-0.42, 0.74, 0.52)))) * (1.0 - 0.72 * roofed);
    lit += vec3(1.0, 0.95, 0.88) * beam(vAt) * (0.5 + 1.6 * flat_);
    float level = on * mix(0.3, 1.0, uAwake);
    vec3 glint = vec3(0.0);
    vec3 from = vec3(0.0);
    vec3 eye = -vec3(uHome.z * look.x - uHome.w * look.z, look.y, uHome.w * look.x + uHome.z * look.z);
    float sharp = mix(260.0, 5.0, sqrt(rough));
    if (level > 0.0) for (int i = 0; i < ${LAMPS}; i++) {
      vec3 to = uLamps[i].xyz - at;
      float far = dot(to, to);
      float turned = dot(way, to) * inversesqrt(far + 0.01);
      float strength = uLamps[i].w * level * 40.0 / (far + 22.0);
      lit += uTints[i] * (strength * max(0.0, turned * 0.82 + 0.18));
      /* One highlight, from where most of the light comes. */
      float share = strength * max(0.0, turned);
      from += to * inversesqrt(far + 0.01) * share * share;
      glint += uTints[i] * share;
    }
    if (rough < 0.7 && uFine > 0.5) glint *= pow(max(0.0, dot(way, normalize(normalize(from + 0.0001) + eye))), sharp);
    else glint = vec3(0.0);
    /* The street's own light reaches the front of the plot. */
    lit += LAMP * on * 0.9 * exp(-max(0.0, 17.0 - at.z) * 0.2) * (0.35 + 0.65 * max(flat_, way.z)) + vec3(0.10, 0.09, 0.085) * level;
    float facing = max(0.0, -dot(look, n));
    vec3 mirror = around(reflect(look, n), rough, max(on * 0.6, level)) * (1.0 - 0.75 * roofed);
    bool metal = ${is("metal")};
    vec3 tint = metal ? color * 1.5 : vec3(fresnel(facing, 0.045));
    float gloss = (1.0 - rough) * (1.0 - rough);
    vec3 shown = color * lit * open * (metal ? 0.45 : 1.0);
    shown += (mirror * mix(0.25, 1.0, gloss) + glint * mix(0.25, 1.6, gloss)) * tint * (metal ? 1.5 : 1.0) * mix(open, 1.0, 0.3);

    if (${is("glass")}) {
      vec3 into = vec3(dot(look, aside), look.y, max(0.02, facing));
      vec2 cell = floor(vUv / vRoom.xy);
      float n_ = hash(cell + floor(uHome.xy) + vGlow.x * 13.0);
      vec3 inside = uFine > 0.5 ? room(vUv - cell * vRoom.xy, into, vec3(vRoom.xy, 5.0), color, n_) : color * 0.52;
      shown = MOON * 0.02 + inside * glow * on * mix(0.45, 1.0, uAwake) * (0.7 + 0.5 * n_) * 1.35 + around(reflect(look, n), 0.04, on) * fresnel(facing, 0.07) * 1.3;
    } else if (${is("water")}) {
      float ripple = 0.5 + 0.5 * sin(vAt.x * 0.7 + 1.9 * sin(vAt.z * 0.55 + uTime * 0.5) + 1.3 * sin(vAt.x * 0.31 - vAt.z * 0.9 + uTime * 0.3));
      vec3 wave = normalize(vec3(0.05 * (noise(vAt.xz * 1.7 + uTime * 0.4) - 0.5), 1.0, 0.05 * (noise(vAt.zx * 1.7 - uTime * 0.35) - 0.5)));
      shown = shown * 0.25 + around(reflect(look, wave), 0.4, on) * fresnel(max(0.0, -dot(look, wave)), 0.05) * 1.5 + MOON * 0.02 * ripple * ripple + vec3(0.35, 0.42, 0.55) * level * 0.10 * ripple * ripple;
    } else if (${is("leds")}) {
      vec2 cell = floor(vUv);
      vec2 f = abs(fract(vUv) - 0.5);
      float busy = step(0.45, hash(cell + floor(uTime * (1.0 + 5.0 * hash(cell)) + hash(cell) * 9.0)));
      shown = shown * 0.4 + color * glow * on * busy * step(f.x, 0.3) * step(f.y, 0.22) * mix(0.35, 1.0, uAwake);
    } else if (${is("edge")}) shown = vec3(uEdge);
    else if (${is("pulse")}) shown += color * glow * on * (0.25 + 0.75 * ramp(0.2, 1.0, sin(uTime * 2.4 + at.x * 0.4 - at.z * 0.4)));
    else shown += color * glow * on;
    gl_FragColor = vec4(haze(shown, vFar), 1.0);
    ${FINISH}
  }`;

/* Leaves: much simpler, because there are many. Each is lit as the crown is that it belongs to. */
const LEAVES = `varying vec3 vAt; varying vec3 vNormal; varying vec2 vUv; varying vec3 vColor; varying float vFar;
  flat varying int vKind; flat varying vec3 vGlow; flat varying vec3 vRoom; varying float vOn;
  uniform vec4 uHome; uniform vec4 uLamps[${LAMPS}]; uniform vec3 uTints[${LAMPS}]; uniform float uAwake;
  ${SHARED}
  void main() {
    vec2 f = fract(vUv) - 0.5; float which = hash(vec2(floor(vUv.x), 7.0));
    if (length(f) * (1.0 + 0.32 * sin(atan(f.y, f.x) * 5.0 + which * 6.0)) > 0.42) discard;
    vec3 color = vColor * (0.62 + 0.75 * which) * mix(vec3(1.0), vec3(1.25, 1.08, 0.7), 0.6 * fract(which * 17.0));
    vec3 n = normalize(vNormal);
    vec2 d = vAt.xz - uHome.xy;
    vec3 at = vec3(uHome.z * d.x - uHome.w * d.y, vAt.y, uHome.w * d.x + uHome.z * d.y);
    vec3 way = vec3(uHome.z * n.x - uHome.w * n.z, n.y, uHome.w * n.x + uHome.z * n.z);
    vec3 lit = MOON * (0.13 + 0.24 * max(0.0, dot(way, vec3(-0.42, 0.74, 0.52)))) + vec3(1.0, 0.95, 0.88) * beam(vAt) * 0.7;
    float level = vOn * mix(0.3, 1.0, uAwake);
    if (level > 0.0) for (int i = 0; i < ${LAMPS}; i++) {
      vec3 to = uLamps[i].xyz - at;
      float far = dot(to, to);
      lit += uTints[i] * (uLamps[i].w * level * max(0.0, dot(way, to) * inversesqrt(far + 0.01) * 0.75 + 0.25) * 40.0 / (far + 22.0));
    }
    lit += LAMP * vOn * 0.5 * exp(-max(0.0, 17.0 - at.z) * 0.2) + vec3(0.10, 0.09, 0.085) * level;
    gl_FragColor = vec4(haze(color * lit * (0.55 + 0.45 * n.y * 0.5 + 0.225), vFar), 1.0);
    ${FINISH}
  }`;

/* Seen from above: what stands on the ground, where there is a roof, and how high that is. */
function mapped(yard: Yard) {
  const wide = MAP.size * MAP.fine;
  const [stands, roofs, heights] = [0, 1, 2].map(() => new Float32Array(wide * wide));
  for (const { corners, low, high } of yard.shades) {
    const flat = high < 0.12;
    if (flat || (low > 1.2 && low < 2.4)) continue;
    const [xs, zs] = [corners.map(({ x }) => x), corners.map(({ y }) => y)];
    const from = (least: number, start: number) => Math.max(0, Math.floor((least - start) * MAP.fine));
    const to = (most: number, start: number) => Math.min(wide - 1, Math.ceil((most - start) * MAP.fine));
    for (let j = from(Math.min(...zs), MAP.z); j <= to(Math.max(...zs), MAP.z); j++)
      for (let i = from(Math.min(...xs), MAP.x); i <= to(Math.max(...xs), MAP.x); i++) {
        const [x, z] = [MAP.x + (i + 0.5) / MAP.fine, MAP.z + (j + 0.5) / MAP.fine];
        const signs = corners.map((a, k) => {
          const b = corners[(k + 1) % 4];
          return Math.sign((b.x - a.x) * (z - a.y) - (b.y - a.y) * (x - a.x));
        });
        if (signs.includes(1) && signs.includes(-1)) continue;
        const k = j * wide + i;
        if (low <= 1.2) stands[k] = Math.max(stands[k], Math.min(1, high / 1.6));
        else if (Math.max(...xs) - Math.min(...xs) > 2.5) {
          roofs[k] = 1;
          heights[k] = heights[k] ? Math.max(heights[k], low) : low;
        }
      }
  }
  const blur = (list: Float32Array, r: number, most = false) => {
    let now = list;
    for (const [dx, dz] of [[1, 0], [0, 1]]) {
      const next = new Float32Array(now.length);
      for (let j = 0; j < wide; j++)
        for (let i = 0; i < wide; i++) {
          let v = 0;
          for (let s = -r; s <= r; s++) {
            const [x, z] = [i + s * dx, j + s * dz];
            const one = x < 0 || z < 0 || x >= wide || z >= wide ? 0 : now[z * wide + x];
            v = most ? Math.max(v, one) : v + one / (2 * r + 1);
          }
          next[j * wide + i] = v;
        }
      now = next;
    }
    return now;
  };
  const [near, soft, cover, high] = [blur(stands, 1), blur(stands, 4), blur(roofs, 2), blur(heights, 3, true)];
  const data = new Uint8Array(wide * wide * 4);
  for (let k = 0; k < wide * wide; k++) data.set([255 * Math.min(1, near[k] * 0.55 + soft[k] * 0.6), 255 * cover[k], Math.min(255, (high[k] / 40) * 255), 255], k * 4);
  const map = new DataTexture(data, wide, wide);
  map.magFilter = map.minFilter = LinearFilter;
  map.needsUpdate = true;
  return map;
}

/* One plot as it is drawn, in the place of its object. */
export class Plot {
  readonly group = new Group();
  private readonly uniforms;
  private readonly movers: { node: Mesh; tick(time: number): void }[];
  private readonly map: Texture;
  /* Seconds that its machines have run. */
  private time = 0;
  /* How much light there is on it, 0 to 1. */
  level = 0;

  constructor(yard: Yard, private readonly place: Place) {
    const lamps = Array.from({ length: LAMPS }, (_, i) => yard.lights[i]);
    const turn = Math.atan2(place.out.x, place.out.z);
    this.map = mapped(yard);
    this.uniforms = {
      ...light,
      uHome: { value: new Vector4(place.x, place.z, Math.cos(turn), Math.sin(turn)) },
      uLamps: { value: lamps.map((one) => (one ? new Vector4(one.x, one.y, one.z, one.strength) : new Vector4())) },
      uTints: { value: lamps.map((one) => (one ? new Vector3(...new Color(one.color).toArray()) : new Vector3())) },
      uMap: { value: this.map },
      uLife: { value: -1 },
      uAwake: { value: 0 },
      uEdge: { value: 0 },
    };
    const material = [FRAGMENT, LEAVES].map((fragmentShader) => new ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader, side: DoubleSide }));
    this.group.add(new Mesh(yard.geometry(), material));
    this.movers = yard.movers.map(({ yard: part, at, tick }) => {
      const node = new Mesh(part.geometry(), material);
      node.position.set(...at);
      this.group.add(node);
      return { node, tick: (time) => tick(node, time) };
    });
    for (const { tick } of this.movers) tick(0);
  }

  /* `life` is the seconds since the object was started, or -1, and `dt` how much further its machines run. */
  tick(life: number, dt: number, edge: number, calm: boolean) {
    const { uLife, uAwake, uEdge } = this.uniforms;
    uLife.value = life < 0 ? -1 : calm ? 1e3 : life;
    uAwake.value = life < 0 ? 0 : calm ? 1 : Math.min(1, life / 2);
    uEdge.value = edge;
    this.level = powerAt(this.place.x, this.place.z) * (0.4 + 0.6 * uAwake.value);
    if (!calm) this.time += dt;
    if (life >= 0 && !calm) for (const { tick } of this.movers) tick(this.time);
  }

  dispose() {
    this.map.dispose();
  }
}
