import { site } from "@/data/site";
import { OPENING_STEPS } from "@/lib/accelerator/opening";
import { EnterButton } from "./EnterButton";

/*
 * The ring from above and nothing else. Scrolling sends particles round it,
 * faster and more of them each time, until they collide and leave the first
 * entry inside the ring. The picture is drawn by lib/accelerator/stage.ts.
 */
export function Opening() {
  return (
    <section className="opening" data-opening style={{ "--steps": OPENING_STEPS } as React.CSSProperties}>
      <div className="opening-view">
        <h1 className="unseen">{site.name}</h1>
        <div className="bare-ring" />
        <EnterButton />
      </div>
    </section>
  );
}
