/*
 * Where the model files are. Each address carries a version, set in
 * next.config.ts from what the files hold, so that browsers can keep a file for
 * as long as it stays the same.
 */
export const modelUrl = (model: string, light: boolean) => `/models/${light ? "light/" : ""}${model}.glb.gz${process.env.MODELS_VERSION ? `?v=${process.env.MODELS_VERSION}` : ""}`;

/* A phone, held either way. A narrow window on a computer is not one. focus.css and globals.css have the same words. */
export const PHONE = "(max-device-width: 599px), (max-device-height: 599px)";

/* Phones and other small devices get models with about a third of the triangles, and fewer pixels. */
export const LIGHT = `(pointer: coarse), ${PHONE}`;
