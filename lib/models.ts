/*
 * Where the model files are. Each address carries a version, set in
 * next.config.ts from what the files hold, so that browsers can keep a file for
 * as long as it stays the same.
 */
export const modelUrl = (model: string, light: boolean) => `/models/${light ? "light/" : ""}${model}.glb.gz${process.env.MODELS_VERSION ? `?v=${process.env.MODELS_VERSION}` : ""}`;

/* Phones and other small devices get models with about a third of the triangles, and fewer pixels. */
const small = "(pointer: coarse) or (max-device-width: 599px) or (max-device-height: 599px)";
export const LIGHT = small.replaceAll(" or ", ", ");
export const FULL = `not (${small})`;
