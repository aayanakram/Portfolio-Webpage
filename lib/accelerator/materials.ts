import {
  Color,
  DoubleSide,
  MeshPhysicalMaterial,
  type MeshPhysicalMaterialParameters,
  type WebGLProgramParametersWithUniforms,
} from "three";

/* Sanzo Wada, combination 344. */
export const BLUE = "#0024cc";
export const AMBER = "#ffbf6e";
export const VIOLET = "#9c52f2";
/* Lighter blue for light sources: the pure tone is too dark to read as glowing on black. */
export const BEAM = "#3d63ff";

type Pattern = "weave" | "cells" | "brushed" | "grain";
type Preset = MeshPhysicalMaterialParameters & { pattern?: Pattern; size?: number };

/* The names match the material names in the exported models. `size` is the pattern's pitch in mm. */
const PRESETS: Record<string, Preset> = {
  carbon: { color: "#33363d", metalness: 0.35, roughness: 0.42, clearcoat: 0.7, clearcoatRoughness: 0.22, pattern: "weave", size: 2.4 },
  aluminium: { color: "#c3c8d0", metalness: 1, roughness: 0.32, pattern: "brushed", size: 0.5 },
  darkmetal: { color: "#555c6b", metalness: 0.95, roughness: 0.36 },
  steel: { color: "#c3c8d0", metalness: 1, roughness: 0.22 },
  copper: { color: "#e08748", metalness: 1, roughness: 0.3 },
  gold: { color: "#f0c25c", metalness: 1, roughness: 0.24 },
  brass: { color: "#d9b25a", metalness: 1, roughness: 0.3 },
  pcb: { color: "#081a68", metalness: 0.1, roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.3 },
  pcbblack: { color: "#20232c", metalness: 0.1, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.3 },
  pcbgreen: { color: "#0d3f2a", metalness: 0.1, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.3 },
  trace: { color: "#2c52cf", metalness: 0.45, roughness: 0.34, clearcoat: 0.5, clearcoatRoughness: 0.3 },
  glow: { color: "#0b1024", emissive: BEAM, emissiveIntensity: 2.4, roughness: 0.4 },
  black: { color: "#292b32", metalness: 0, roughness: 0.46, pattern: "grain", size: 0.35 },
  white: { color: "#b3b9c6", metalness: 0, roughness: 0.4, clearcoat: 0.3, clearcoatRoughness: 0.3 },
  dish: { color: "#8f98aa", metalness: 0.55, roughness: 0.46 },
  grey: { color: "#7d838f", metalness: 0, roughness: 0.5 },
  rubber: { color: "#222429", metalness: 0, roughness: 0.82 },
  chip: { color: "#25272d", metalness: 0, roughness: 0.55, pattern: "grain", size: 0.12 },
  ink: { color: "#dfe3ea", metalness: 0, roughness: 0.7 },
  glass: { color: "#0b1330", metalness: 0, roughness: 0.04, transparent: true, opacity: 0.1, envMapIntensity: 1.6, side: DoubleSide, depthWrite: false },
  darkglass: { color: "#0b1024", metalness: 0.2, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.04 },
  lens: { color: "#140f38", metalness: 0.4, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02, iridescence: 1, iridescenceIOR: 1.9 },
  blue: { color: "#0726ae", metalness: 0.05, roughness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.25 },
  amber: { color: "#d98e36", metalness: 0.02, roughness: 0.4, clearcoat: 0.4, clearcoatRoughness: 0.25 },
  violet: { color: "#6a30bd", metalness: 0.05, roughness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.25 },
  red: { color: "#c22f2c", metalness: 0, roughness: 0.45 },
  green: { color: "#4c9b4a", metalness: 0, roughness: 0.55, side: DoubleSide },
  leafvein: { color: "#a3c97a", metalness: 0, roughness: 0.55, side: DoubleSide },
  solar: { color: "#0a1650", metalness: 0.55, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08, pattern: "cells", size: 60 },
  foil: { color: "#e5a94a", metalness: 1, roughness: 0.34 },
  screen: { color: "#05070f", metalness: 0, roughness: 0.12, clearcoat: 1 },
  paint: { color: "#0b2bbd", metalness: 0.55, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.06 },
  solder: { color: "#b9bec7", metalness: 1, roughness: 0.36 },
  cream: { color: "#b5b0a4", metalness: 0, roughness: 0.6 },
  ledblue: { color: "#0a1238", emissive: BEAM, emissiveIntensity: 1.5, roughness: 0.3 },
  ledamber: { color: "#3a2810", emissive: AMBER, emissiveIntensity: 1.1, roughness: 0.3 },
  ledviolet: { color: "#22103c", emissive: VIOLET, emissiveIntensity: 1.4, roughness: 0.3 },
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
  grain: `patternRough = (hash(vec3(floor(p), 3.0)) - 0.5) * 0.2 * fine;`,
};

export type Shared = {
  /* 0 hidden, 1 solid. In between, the object is still condensing out of the collision. */
  reveal: { value: number };
  /* Object radius in mm, so noise and patterns keep their real size. */
  radius: { value: number };
};

function build(name: string, shared: Shared, hot: boolean) {
  const { pattern, size = 1, ...options } = PRESETS[name] ?? PRESETS.grey;
  const material = new MeshPhysicalMaterial(options);
  material.name = name;
  if (hot) {
    material.emissive = new Color(AMBER);
    material.emissiveIntensity = Math.max(0.2, options.emissiveIntensity ?? 0);
  }
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms.uReveal = shared.reveal;
    shader.uniforms.uRadius = shared.radius;
    shader.uniforms.uPitch = { value: 1 / size };
    shader.uniforms.uEdge = { value: new Color(VIOLET) };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vMm; varying vec3 vFace;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvMm = position; vFace = abs(normal);");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vMm; varying vec3 vFace;
        uniform float uReveal; uniform float uRadius; uniform float uPitch; uniform vec3 uEdge;
        float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float noise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
        float patternRough = 0.0; float condense = 0.0;`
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
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += uEdge * condense * 3.0;" +
          /* The part under the pointer glows most along its edges, so its surface can still be read. */
          (hot ? "\ntotalEmissiveRadiance += vec3(1.0, 0.52, 0.16) * pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.0) * 1.5;" : ""));
  };
  material.customProgramCacheKey = () => `accelerator-${pattern ?? "plain"}${hot ? "-hot" : ""}`;
  return material;
}

/* One set of materials per object, so each object condenses on its own. */
export class MaterialSet {
  readonly shared: Shared;
  private readonly made = new Map<string, MeshPhysicalMaterial>();

  constructor(radius: number) {
    this.shared = { reveal: { value: 1 }, radius: { value: radius } };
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
