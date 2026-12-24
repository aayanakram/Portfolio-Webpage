import { BufferAttribute, CapsuleGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, PlaneGeometry, ShaderMaterial, SphereGeometry } from "three";
import { random as seeded } from "../accelerator/random.ts";
import { HILL } from "./map.ts";
import { Plot } from "./plot.ts";
import { FINISH, light, SHARED } from "./town.ts";
import { L, Yard } from "./yard.ts";

/* How high the hill is, so many metres from its middle. */
export const hillAt = (away: number) => HILL.height * (0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, away / HILL.radius)));

/* The hill itself: grass, with height lines from afar, as on a map, and a trodden path up to the top. */
function slope() {
  const geometry = new PlaneGeometry(HILL.radius * 2, HILL.radius * 2, 96, 96).rotateX(-Math.PI / 2);
  const points = geometry.attributes.position as BufferAttribute;
  for (let i = 0; i < points.count; i++) points.setY(i, hillAt(Math.hypot(points.getX(i), points.getZ(i))) - 0.05);
  geometry.computeVertexNormals();
  const material = new ShaderMaterial({
    uniforms: light,
    vertexShader: `varying vec3 vAt; varying vec3 vNormal; varying float vFar;
      void main() { vec4 at = modelMatrix * vec4(position, 1.0); vAt = at.xyz; vNormal = normal; vec4 seen = viewMatrix * at; vFar = -seen.z; gl_Position = projectionMatrix * seen; }`,
    fragmentShader: `varying vec3 vAt; varying vec3 vNormal; varying float vFar; ${SHARED}
      /* The grass keeps its marks on a slow device as well: there is little else in the picture then. */
      #define noise(p) texture2D(uNoise, (p) / 256.0).r
      void main() { float h = vAt.y / 1.5; float w = fwidth(h);
        vec2 p = vAt.xz; vec2 d = p - vec2(${HILL.x.toFixed(1)}, ${HILL.z.toFixed(1)});
        float near = ramp(75.0, 12.0, vFar);
        /* Tufts of grass, with drier and barer patches between them. */
        float patch_ = noise(p * 1.3) * 0.55 + noise(p * 4.1) * 0.45;
        float tuft = noise(p * vec2(5.3, 9.7)) * 0.4 + noise(p * vec2(14.1, 7.3)) * 0.35 + noise(p * 27.0) * 0.25;
        vec3 grass = mix(vec3(0.050, 0.078, 0.036), vec3(0.115, 0.112, 0.056), ramp(0.42, 0.72, patch_)) * mix(1.0, 0.05 + 1.9 * tuft, near) * (0.75 + 0.5 * noise(p * 0.35));
        float way = abs(d.x - 2.6 * sin(d.y * 0.16) + 1.2 * (noise(p * 0.9) - 0.5));
        float path = ramp(1.25, 0.55, way) * ramp(-1.5, 1.5, d.y);
        grass = mix(grass, vec3(0.135, 0.112, 0.086) * (0.7 + 0.6 * noise(p * 11.0)), path * 0.85);
        /* At its foot it is the same meadow as all round it. */
        grass = mix(MEADOW(p), grass, ramp(0.0, 4.0, vAt.y));
        vec3 n = normalize(vNormal);
        vec3 lit = MOON * (0.10 + 0.42 * max(0.0, dot(n, vec3(-0.42, 0.74, 0.52)))) + vec3(1.0, 0.96, 0.90) * beam(vAt) * 5.0;
        /* Whoever stands at the top throws a shadow. */
        vec3 color = grass * lit * (1.0 - 0.6 * ramp(0.62, 0.12, length(d)));
        float ring = ramp(w * 1.4, 0.0, abs(fract(h + 0.5) - 0.5)) * ramp(0.1, 0.5, vAt.y) * ramp(120.0, 180.0, vFar);
        color += vec3(0.10, 0.13, 0.20) * ring;
        gl_FragColor = vec4(haze(color, vFar), 1.0);
        ${FINISH}
      }`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.position.set(HILL.x, 0, HILL.z);
  return mesh;
}

/* Trees and stones on its slopes, clear of the path and of the top. */
function growth() {
  const yard = new Yard();
  const random = seeded(71);
  for (let i = 0; i < 26; i++) {
    const [turn, away] = [i * 2.4 + random(), 13 + 25 * random()];
    const [x, z] = [Math.sin(turn) * away, Math.cos(turn) * away];
    if (Math.abs(x) < 5.5 && z > 0) continue;
    yard.tree(x, z, 4.2 + 2.6 * random(), hillAt(away) - 0.15);
  }
  for (let i = 0; i < 22; i++) {
    const [turn, away, r] = [random() * 6.3, 3.4 + 26 * random(), 0.16 + 0.42 * random() ** 2];
    const [x, z] = [Math.sin(turn) * away, Math.cos(turn) * away];
    if (Math.abs(x) > 1.6 || z < 0) yard.ball(x, hillAt(away) + r * 0.1, z, r, L.concrete, r * 0.62);
  }
  return new Plot(yard, { ...HILL, out: { x: 0, z: 1 }, halt: HILL, along: 0 });
}

export type Hill = { group: Group; dispose(): void };
export function hill(): Hill {
  const group = new Group();
  const plot = growth();
  plot.group.position.set(HILL.x, 0, HILL.z);
  group.add(slope(), plot.group);
  return { group, dispose: () => plot.dispose() };
}

/* Whoever is missing: 1.8 metres tall, in an orange jacket with a rucksack, and waving with both arms. */
export const TALL = 1.8;
export function person() {
  const group = new Group();
  const look = (color: string, roughness = 0.85, emissive = 0) => new MeshStandardMaterial({ color, roughness, emissive: color, emissiveIntensity: emissive });
  const [jacket, trousers, skin, hair, boots, bag, strip] = [look("#d8602a"), look("#2b3345"), look("#c99b7c", 0.7), look("#2a1f1a"), look("#3a2a20"), look("#31506b"), look("#dfe6ee", 0.4, 0.25)];
  const put = (to: Group, geometry: CapsuleGeometry | SphereGeometry | CylinderGeometry, material: MeshStandardMaterial, x: number, y: number, z: number, [sx, sy, sz] = [1, 1, 1], lean = 0, tilt = 0) => {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.rotation.set(lean, 0, tilt);
    to.add(mesh);
  };
  /* Feet a little apart, weight on the left. */
  for (const side of [-1, 1]) {
    put(group, new CapsuleGeometry(0.085, 0.36, 6, 20), trousers, side * 0.115, 0.66, 0, [1, 1, 1.08], 0, side * 0.05);
    put(group, new CapsuleGeometry(0.068, 0.32, 6, 20), trousers, side * 0.135, 0.3, -0.01, [1, 1, 1.05], 0.04, side * 0.03);
    put(group, new CapsuleGeometry(0.06, 0.13, 6, 16), boots, side * 0.145, 0.065, 0.045, [1, 1, 1], Math.PI / 2);
  }
  put(group, new CapsuleGeometry(0.16, 0.12, 8, 24), trousers, 0, 0.9, 0, [1.08, 0.75, 0.82]);
  /* The jacket, wider at the shoulders, with its collar and two strips that shine back. */
  put(group, new CylinderGeometry(0.215, 0.185, 0.48, 28), jacket, 0, 1.18, 0, [1, 1, 0.68]);
  put(group, new SphereGeometry(0.215, 28, 14), jacket, 0, 1.42, 0, [1, 0.42, 0.68]);
  put(group, new SphereGeometry(0.185, 28, 14), jacket, 0, 0.94, 0, [1, 0.35, 0.68]);
  put(group, new CylinderGeometry(0.075, 0.1, 0.09, 20), jacket, 0, 1.52, 0);
  for (const y of [1.04, 1.2]) put(group, new CylinderGeometry(0.187 + (y - 0.94) * 0.0625 + 0.006, 0.187 + (y - 0.98) * 0.0625 + 0.004, 0.035, 28), strip, 0, y, 0, [1, 1, 0.69]);
  put(group, new CapsuleGeometry(0.13, 0.2, 6, 20), bag, 0, 1.24, -0.19, [1, 1, 0.62]);
  for (const side of [-1, 1]) put(group, new CapsuleGeometry(0.02, 0.3, 4, 10), bag, side * 0.105, 1.28, 0.135, [1, 1, 0.6], -0.08);
  put(group, new CylinderGeometry(0.05, 0.055, 0.1, 16), skin, 0, 1.56, 0.005);
  put(group, new SphereGeometry(0.105, 24, 18), skin, 0, 1.68, 0.012, [0.88, 1.12, 1]);
  put(group, new SphereGeometry(0.112, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.56), hair, 0, 1.695, -0.012, [0.92, 1.1, 1.02], -0.3);

  /* Each arm turns at its shoulder, and at its elbow. */
  const arms = [-1, 1].map((side) => {
    const [upper, lower] = [new Group(), new Group()];
    upper.position.set(side * 0.215, 1.41, 0);
    lower.position.y = 0.29;
    put(upper, new CapsuleGeometry(0.058, 0.25, 6, 18), jacket, 0, 0.14, 0);
    put(lower, new CapsuleGeometry(0.048, 0.22, 6, 18), jacket, 0, 0.12, 0);
    put(lower, new CylinderGeometry(0.051, 0.051, 0.03, 18), strip, 0, 0.17, 0);
    put(lower, new CapsuleGeometry(0.036, 0.07, 6, 14), skin, 0, 0.3, 0, [1.1, 1, 0.6]);
    upper.add(lower);
    group.add(upper);
    return { side, upper, lower };
  });
  group.position.set(HILL.x, HILL.height - 0.05, HILL.z);
  return {
    group,
    wave(time: number) {
      const swing = Math.sin(time * 5.2);
      for (const { side, upper, lower } of arms) {
        upper.rotation.z = -side * (0.62 + 0.16 * swing);
        lower.rotation.z = side * (0.5 - 0.42 * swing);
      }
    },
  };
}
