import { AdditiveBlending, Color, NormalBlending, type Blending, type ColorRepresentation } from "three";
import { AMBER, BEAM, VIOLET } from "./materials.ts";

type Panel = [color: string, strength: number];

/*
 * Everything about the scene that differs between dark and light mode. The
 * objects themselves are the same in both.
 */
export type Tone = {
  /* What lies behind everything, and what the distance fades into. The page has the same colour in globals.css. */
  ground: string;
  /* Light adds to a dark ground. On a pale one it would vanish, so there it is drawn over the ground, and darker. */
  blending: Blending;
  ink(color: ColorRepresentation): Color;
  /* Extra white at the centre of glowing particles. */
  glare: number;
  /* Strength of the flash that a collision throws on the ring. */
  flash: number;
  /* Reflections on the ring, on the objects inside it, and on the object in the viewer. */
  reflection: { ring: number; scene: number; viewer: number };
  ring: { yoke: string; coil: string; copper: string; steel: string; cover: string; metalness: number; glow: number; tint: [number, number, number] };
  /* The studio that the objects are lit in. */
  studio: { walls: string; above: Panel; left: Panel; right: Panel; front: Panel; behind: Panel; cool: Panel; warm: Panel; low: Panel };
  lights: { key: Panel; fill: Panel; cool: Panel; warm: Panel };
};

const inks: Record<string, string> = { [AMBER]: "#9c7443", [BEAM]: "#34508f", [VIOLET]: "#6b5296" };

export const TONES: Record<"dark" | "light", Tone> = {
  dark: {
    ground: "#000000",
    blending: AdditiveBlending,
    ink: (color) => new Color(color),
    glare: 0.6,
    flash: 420,
    reflection: { ring: 0.38, scene: 1.3, viewer: 1.7 },
    ring: { yoke: "#393b43", coil: "#b09f98", copper: "#a0918a", steel: "#91959d", cover: "#262c3a", metalness: 1, glow: 0.8, tint: [0.78, 0.87, 1.12] },
    studio: {
      walls: "#07080d",
      above: ["#ffffff", 9],
      left: ["#eaf0ff", 7],
      right: ["#ffffff", 5],
      front: ["#dfe6ff", 1.6],
      behind: ["#c9d3ea", 1.5],
      cool: ["#67779d", 12],
      warm: ["#dec9b1", 6],
      low: ["#887aa2", 4],
    },
    lights: { key: ["#ffffff", 2.6], fill: ["#dfe8ff", 0.9], cool: ["#67779d", 3.4], warm: ["#dec9b1", 2.2] },
  },
  light: {
    ground: "#e9ecf1",
    blending: NormalBlending,
    ink: (color) => new Color(typeof color === "string" ? (inks[color] ?? "#2a3a63") : color),
    glare: 0,
    flash: 60,
    reflection: { ring: 0.8, scene: 1, viewer: 1.15 },
    ring: { yoke: "#c3c8d1", coil: "#b7a598", copper: "#b39a8a", steel: "#c9ced6", cover: "#93a0bb", metalness: 0.45, glow: 0.35, tint: [0.97, 0.99, 1.03] },
    studio: {
      walls: "#a9b0be",
      above: ["#ffffff", 7],
      left: ["#f3f6ff", 5],
      right: ["#ffffff", 4],
      front: ["#eef2ff", 1.5],
      behind: ["#dde3f0", 1.6],
      cool: ["#8fa0c8", 3],
      warm: ["#e6d5c1", 3],
      low: ["#cfd4e0", 1.2],
    },
    lights: { key: ["#ffffff", 2.4], fill: ["#eef2ff", 1.2], cool: ["#b9c5e2", 1.2], warm: ["#f0e2d0", 1.2] },
  },
};
