import {
  Color,
  DoubleSide,
  MeshPhysicalMaterial,
  type MeshPhysicalMaterialParameters,
  type WebGLProgramParametersWithUniforms,
} from "three";

/* Sanzo Wada, combination 344, with each colour made quieter. */
export const AMBER = "#e9c69d";
export const VIOLET = "#8d72b9";
/* Lighter blue for light sources: the pure tone is too dark to read as glowing on black. */
export const BEAM = "#5b74ba";
/* What is not white in the collision, and the edge of an object that is taking shape. */
export const SPARK = "#9fb1dc";

type Pattern = "weave" | "cells" | "brushed" | "grain" | "pebble";
type Preset = MeshPhysicalMaterialParameters & { pattern?: Pattern; size?: number; black?: boolean };

/* The names match the material names in the exported models. `size` is the pattern's pitch in mm. `black` takes the colour out of the studio's reflections and all but the brightest of them, so that black stays black. */
const PRESETS: Record<string, Preset> = {
  carbon: { color: "#33363d", metalness: 0.35, roughness: 0.42, clearcoat: 0.7, clearcoatRoughness: 0.22, pattern: "weave", size: 2.4 },
  aluminium: { color: "#c3c8d0", metalness: 1, roughness: 0.32, pattern: "brushed", size: 0.5 },
  darkmetal: { color: "#555c6b", metalness: 0.95, roughness: 0.36 },
  steel: { color: "#c3c8d0", metalness: 1, roughness: 0.22 },
  copper: { color: "#c49576", metalness: 1, roughness: 0.3 },
  gold: { color: "#dec695", metalness: 1, roughness: 0.24 },
  brass: { color: "#cab589", metalness: 1, roughness: 0.3 },
  pcb: { color: "#16244a", metalness: 0.1, roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.3 },
  pcbblack: { color: "#20232c", metalness: 0.1, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.3 },
  pcbgreen: { color: "#1f3c2e", metalness: 0.1, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.3 },
  trace: { color: "#475f98", metalness: 0.45, roughness: 0.34, clearcoat: 0.5, clearcoatRoughness: 0.3 },
  glow: { color: "#0c1121", emissive: BEAM, emissiveIntensity: 2.4, roughness: 0.4 },
  black: { color: "#292b32", metalness: 0, roughness: 0.46, pattern: "grain", size: 0.35 },
  white: { color: "#b3b9c6", metalness: 0, roughness: 0.4, clearcoat: 0.3, clearcoatRoughness: 0.3 },
  dish: { color: "#8f98aa", metalness: 0.55, roughness: 0.46 },
  grey: { color: "#7d838f", metalness: 0, roughness: 0.5 },
  rubber: { color: "#222429", metalness: 0, roughness: 0.82 },
  chip: { color: "#25272d", metalness: 0, roughness: 0.55, pattern: "grain", size: 0.12 },
  ink: { color: "#dfe3ea", metalness: 0, roughness: 0.7 },
  glass: { color: "#0e1428", metalness: 0, roughness: 0.04, transparent: true, opacity: 0.1, envMapIntensity: 1.6, side: DoubleSide, depthWrite: false },
  darkglass: { color: "#0c1121", metalness: 0.2, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.04 },
  lens: { color: "#14132c", metalness: 0.4, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02, iridescence: 1, iridescenceIOR: 1.9 },
  blue: { color: "#253d77", metalness: 0.05, roughness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.25 },
  amber: { color: "#c09871", metalness: 0.02, roughness: 0.4, clearcoat: 0.4, clearcoatRoughness: 0.25 },
  violet: { color: "#604e8c", metalness: 0.05, roughness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.25 },
  red: { color: "#9c5851", metalness: 0, roughness: 0.45 },
  green: { color: "#6b9269", metalness: 0, roughness: 0.55, side: DoubleSide },
  leafvein: { color: "#adc398", metalness: 0, roughness: 0.55, side: DoubleSide },
  solar: { color: "#14214a", metalness: 0.2, roughness: 0.44, clearcoat: 0.35, clearcoatRoughness: 0.4, pattern: "cells", size: 60 },
  /* For solar cells that are modelled one by one. */
  cell: { color: "#14214a", metalness: 0.2, roughness: 0.44, clearcoat: 0.35, clearcoatRoughness: 0.4 },
  foil: { color: "#cfae7f", metalness: 0.65, roughness: 0.42 },
  screen: { color: "#05070f", metalness: 0, roughness: 0.12, clearcoat: 1 },
  paint: { color: "#2a4481", metalness: 0.55, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.06 },
  leather: { color: "#8b4a22", metalness: 0, roughness: 0.6, pattern: "pebble", size: 2.7 },
  seam: { color: "#101114", metalness: 0, roughness: 0.7 },
  solder: { color: "#b9bec7", metalness: 1, roughness: 0.36 },
  cream: { color: "#b5b0a4", metalness: 0, roughness: 0.6 },
  prop: { color: "#2b2d33", metalness: 0, roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.3 },
  pink: { color: "#a75878", metalness: 0, roughness: 0.42 },
  orange: { color: "#b1694c", metalness: 0, roughness: 0.55 },
  pcbolive: { color: "#343b2f", metalness: 0.1, roughness: 0.44, clearcoat: 0.5, clearcoatRoughness: 0.3 },
  traceolive: { color: "#4d5746", metalness: 0.35, roughness: 0.36, clearcoat: 0.5, clearcoatRoughness: 0.3 },
  connector: { color: "#c9c2a2", metalness: 0, roughness: 0.5 },
  ceramic: { color: "#55423a", metalness: 0, roughness: 0.4 },
  coilgrey: { color: "#62656c", metalness: 0.1, roughness: 0.55 },
  tape: { color: "#4a8565", metalness: 0, roughness: 0.6 },
  resistor: { color: "#b59b76", metalness: 0, roughness: 0.45, clearcoat: 0.3, clearcoatRoughness: 0.3 },
  cable: { color: "#2b4678", metalness: 0, roughness: 0.5 },
  sterling: { color: "#868c96", metalness: 0.72, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05 },
  gloss: { color: "#0c0d11", metalness: 0, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 },
  gunmetal: { color: "#3f4248", metalness: 0.9, roughness: 0.3, clearcoat: 0.4, clearcoatRoughness: 0.2 },
  spaceblack: { color: "#3a3c43", metalness: 0.9, roughness: 0.42 },
  keycap: { color: "#17181c", metalness: 0, roughness: 0.6 },
  obsidian: { color: "#050505", metalness: 0, roughness: 0.27, clearcoat: 1, clearcoatRoughness: 0.1, black: true },
  blackcarbon: { color: "#15161b", metalness: 0.3, roughness: 0.36, clearcoat: 1, clearcoatRoughness: 0.08, pattern: "weave", size: 3.4 },
  concrete: { color: "#6c717b", metalness: 0, roughness: 0.85, pattern: "grain", size: 1.2 },
  cladding: { color: "#a7aebb", metalness: 0.15, roughness: 0.5 },
  grass: { color: "#486650", metalness: 0, roughness: 0.9, pattern: "grain", size: 0.8 },
  roofing: { color: "#3b4252", metalness: 0.3, roughness: 0.5 },
  ledblue: { color: "#0e152c", emissive: BEAM, emissiveIntensity: 1.5, roughness: 0.3 },
  ledamber: { color: "#372917", emissive: AMBER, emissiveIntensity: 1.1, roughness: 0.3 },
  ledviolet: { color: "#1f1630", emissive: VIOLET, emissiveIntensity: 1.4, roughness: 0.3 },
  ledwhite: { color: "#ffffff", emissive: "#ffffff", emissiveIntensity: 1.2, roughness: 0.3 },
};

const PATTERNS: Record<Pattern, string> = {
  /* 2x2 twill: each tow catches the light differently. */
  weave: `vec2 cell = floor(p); float over = step(1.0, mod(cell.x + cell.y, 4.0) * 0.5);
    vec2 f = fract(p) - 0.5; float bow = over > 0.5 ? f.x : f.y;
    diffuseColor.rgb *= mix(1.0, (over > 0.5 ? 1.55 : 0.62) * (1.0 - bow * bow * 1.6), fine);
    patternRough = mix(0.0, over > 0.5 ? -0.1 : 0.08, fine);`,
  cells: `vec2 g = abs(fract(p) - 0.5); float line = smoothstep(0.485, 0.495, max(g.x, g.y));
    vec2 b = abs(fract(p * vec2(1.0, 8.0)) - 0.5); float bus = smoothstep(0.47, 0.49, b.y) * 0.5;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.68, 0.8), max(line, bus) * fine);`,
  brushed: `patternRough = (hash(vec3(floor(p.x * 6.0), 1.0, 1.0)) - 0.5) * 0.07 * fine;`,
  /* The grain of a ball's leather: small domes all over, each round a point of its own, with dark gaps between them. The grid that they come from is turned askew, or it would show in the middle of a panel. */
  pebble: `mat3 askew = mat3(0.36, 0.48, -0.8, -0.8, 0.6, 0.0, 0.48, 0.64, 0.6); vec3 at = askew * vMm * uPitch, home = floor(at), toward = vec3(0.0); float first = 9.0, second = 9.0;
    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) for (int k = -1; k <= 1; k++) {
      vec3 cell = home + vec3(i, j, k), away = at - cell - 0.18 - 0.64 * vec3(hash(cell + 0.5), hash(cell + 19.7), hash(cell + 47.3));
      float far = dot(away, away);
      if (far < first) { second = first; first = far; toward = away; } else second = min(second, far);
    }
    vec3 wide = fwidth(at); float near = 1.0 - smoothstep(0.3, 1.0, max(wide.x, max(wide.y, wide.z)));
    float dome = smoothstep(0.0, 0.32, sqrt(second) - sqrt(first)), worn = noise(vMm * 0.035);
    diffuseColor.rgb *= mix(0.86, mix(0.58, 1.05, dome), near) * (0.88 + 0.24 * worn);
    patternRough = mix(0.0, 0.2 - 0.3 * dome, near) - 0.08 * worn;
    patternBump = toward * askew * (0.95 - 0.4 * dome) * near;`,
  grain: `patternRough = (hash(vec3(floor(p), 3.0)) - 0.5) * 0.2 * fine;`,
};

export type Shared = {
  /* 0 hidden, 1 solid. In between, the object is still condensing out of the collision. */
  reveal: { value: number };
  /* Object radius in mm, so noise and patterns keep their real size. */
  radius: { value: number };
  /* How much of its light the object gets, for a place that has no power yet. */
  power: { value: number };
};

/* Only bright reflections stay, without their colour. Sides that face away get a little light, or they would vanish against a black page. */
const BLACK = `
  float shine = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722));
  float aside = 1.0 - abs(dot(normalize(vViewPosition), normal));
  outgoingLight = vec3(shine * shine / (shine + 0.5) + 0.11 * aside * aside);`;

function build(name: string, shared: Shared, hot: boolean) {
  const { pattern, size = 1, black = false, ...options } = PRESETS[name] ?? PRESETS.grey;
  const material = new MeshPhysicalMaterial(options);
  material.name = name;
  if (hot) {
    material.emissive = new Color(AMBER);
    material.emissiveIntensity = Math.max(0.2, options.emissiveIntensity ?? 0);
  }
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms.uReveal = shared.reveal;
    shader.uniforms.uRadius = shared.radius;
    shader.uniforms.uPower = shared.power;
    shader.uniforms.uPitch = { value: 1 / size };
    shader.uniforms.uEdge = { value: new Color(SPARK) };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vMm; varying vec3 vFace;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvMm = position; vFace = abs(normal);");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vMm; varying vec3 vFace;
        uniform float uReveal; uniform float uRadius; uniform float uPower; uniform float uPitch; uniform vec3 uEdge;
        float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float noise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
        float patternRough = 0.0; float condense = 0.0;
        ${pattern === "pebble" ? "uniform mat3 normalMatrix; vec3 patternBump = vec3(0.0);" : ""}`
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        if (uReveal < 1.0) {
          float n = noise(vMm / uRadius * 9.0) * 0.7 + noise(vMm / uRadius * 31.0) * 0.3;
          float gap = uReveal * 1.12 - n;
          if (gap < 0.0) discard;
          condense = 1.0 - smoothstep(0.0, 0.12, gap);
        }
        ${
          pattern
            ? `{ vec2 p = (vFace.z > vFace.x && vFace.z > vFace.y ? vMm.xy : vFace.x > vFace.y ? vMm.yz : vMm.xz) * uPitch;
          float fine = 1.0 - smoothstep(0.35, 1.1, max(fwidth(p.x), fwidth(p.y)));
          ${PATTERNS[pattern]} }`
            : ""
        }`
      )
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + patternRough, 0.03, 1.0);")
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        ${pattern === "pebble" ? "if (dot(patternBump, patternBump) > 1e-6) normal = normalize(normal + normalize(normalMatrix * patternBump) * length(patternBump));" : ""}`
      )
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += uEdge * condense * 3.0;" +
          /* The part under the pointer glows most along its edges, so its surface can still be read. */
          (hot ? "\ntotalEmissiveRadiance += vec3(1.0, 0.52, 0.16) * pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.0) * 1.5;" : ""))
      .replace("#include <opaque_fragment>", `${black ? BLACK : ""}\noutgoingLight *= uPower;\n#include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => `accelerator-${pattern ?? "plain"}${black ? "-black" : ""}${hot ? "-hot" : ""}`;
  return material;
}

/* One set of materials per object, so each object condenses on its own. */
export class MaterialSet {
  readonly shared: Shared;
  private readonly made = new Map<string, MeshPhysicalMaterial>();

  constructor(radius: number) {
    this.shared = { reveal: { value: 1 }, radius: { value: radius }, power: { value: 1 } };
  }

  get(name: string, hot = false) {
    const key = hot ? `${name}+` : name;
    let material = this.made.get(key);
    if (!material) this.made.set(key, (material = build(name, this.shared, hot)));
    return material;
  }

  /* A separate copy, for a light that blinks on its own. `get` finds it, and its highlighted form, by its name. */
  own(name: string) {
    const material = build(name, this.shared, false);
    const hot = build(name, this.shared, true);
    material.name = hot.name = `${name} ${this.made.size}`;
    this.made.set(material.name, material);
    this.made.set(`${material.name}+`, hot);
    return material;
  }

  dispose() {
    for (const material of this.made.values()) material.dispose();
    this.made.clear();
  }
}
