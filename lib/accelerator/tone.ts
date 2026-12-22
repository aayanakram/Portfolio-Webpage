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
  /* The circle behind an object on the page, and the space around the object in the window. */
  disc: string;
  stand: string;
  /* Light adds to a dark ground. On a pale one it would vanish, so there it is drawn over the ground, and darker. */
  blending: Blending;
  ink(color: ColorRepresentation): Color;
  /* Extra white at the centre of glowing particles. */
  glare: number;
  /* The clear steam above the factory. */
  steam: string;
  /* Strength of the flash that a collision throws on the ring. */
  flash: number;
  /* Reflections on the ring, on the objects inside it, and on the object in the viewer. */
  reflection: { ring: number; scene: number; viewer: number };
  ring: { bending: string; focusing: string; coil: string; steel: string; girder: string; barrel: string; metalness: number; glow: number };
  /* The studio that the objects are lit in. */
  studio: { walls: string; above: Panel; left: Panel; right: Panel; front: Panel; behind: Panel; cool: Panel; warm: Panel; low: Panel };
  lights: { key: Panel; fill: Panel; cool: Panel; warm: Panel };
};

const inks: Record<string, string> = { [AMBER]: "#9c7443", [BEAM]: "#34508f", [VIOLET]: "#6b5296" };

export const TONES: Record<"dark" | "light", Tone> = {
  dark: {
    ground: "#000000",
    disc: "#0b0f1e",
    stand: "#0b0f1e",
    blending: AdditiveBlending,
    ink: (color) => new Color(color),
    glare: 0.6,
    steam: "#e2e8f4",
    flash: 420,
    reflection: { ring: 0.55, scene: 1.3, viewer: 1.7 },
    ring: { bending: "#34507f", focusing: "#75659a", coil: "#bd9771", steel: "#a9afbb", girder: "#2a2f3c", barrel: "#39425a", metalness: 1, glow: 0.9 },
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
    disc: "#f6f7fa",
    stand: "#f6f7fa",
    blending: NormalBlending,
    ink: (color) => new Color(typeof color === "string" ? (inks[color] ?? "#2a3a63") : color),
    glare: 0,
    steam: "#7b8aa5",
    flash: 60,
    reflection: { ring: 0.8, scene: 1, viewer: 1.15 },
    ring: { bending: "#47608f", focusing: "#8674ae", coil: "#c09a74", steel: "#b9c0cc", girder: "#b4bbc8", barrel: "#c6cddb", metalness: 0.4, glow: 0.4 },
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
