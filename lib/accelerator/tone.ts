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
  /* The space around the object in the window. */
  stand: string;
  /* The ring, and the dot that travels round it. */
  line: string;
  strong: string;
  /* Light adds to a dark ground. On a pale one it would vanish, so there it is drawn over the ground, and darker. */
  blending: Blending;
  ink(color: ColorRepresentation): Color;
  /* Extra white at the centre of glowing particles. */
  glare: number;
  /* The clear steam above the factory. */
  steam: string;
  /* Strength of the reflections on an object. */
  reflection: number;
  /* The studio that the objects are lit in. */
  studio: { walls: string; above: Panel; left: Panel; right: Panel; front: Panel; behind: Panel; cool: Panel; warm: Panel; low: Panel };
  lights: { key: Panel; fill: Panel; cool: Panel; warm: Panel };
};

const inks: Record<string, string> = { [AMBER]: "#9c7443", [BEAM]: "#34508f", [VIOLET]: "#6b5296" };

export const TONES: Record<"dark" | "light", Tone> = {
  dark: {
    ground: "#000000",
    stand: "#0b0f1e",
    line: "#666d7c",
    strong: "#ffffff",
    blending: AdditiveBlending,
    ink: (color) => new Color(color),
    glare: 0.6,
    steam: "#e2e8f4",
    reflection: 1.7,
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
    stand: "#f6f7fa",
    line: "#8891a6",
    strong: "#10182e",
    blending: NormalBlending,
    ink: (color) => new Color(typeof color === "string" ? (inks[color] ?? "#2a3a63") : color),
    glare: 0,
    steam: "#7b8aa5",
    reflection: 1.15,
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
