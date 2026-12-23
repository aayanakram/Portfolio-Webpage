import { EnterButton } from "./EnterButton";

/*
 * The ring from above and nothing else, over the page. By itself it sends
 * particles round, faster and more of them, until they collide and leave the
 * first entry inside the ring. The picture is drawn by lib/accelerator/stage.ts,
 * and globals.css takes this away when the words come in.
 */
export function Opening() {
  return (
    <div className="opening">
      <div className="bare-ring" />
      <EnterButton />
    </div>
  );
}
