export { Stage } from "@/lib/accelerator/stage";

/*
 * Draws nothing by itself. The page holds this component, loaded with
 * next/dynamic, so that its HTML already names the files with the code for 3D:
 * the browser then fetches them along with the page's own scripts, and not only
 * after those have run.
 */
export default function Engine() {
  return null;
}
