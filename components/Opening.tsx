import { mainEntries } from "@/data/entries";
import { site } from "@/data/site";
import { OPENING_STEPS } from "@/lib/accelerator/opening";
import { EnterButton } from "./EnterButton";
import { Port } from "./Port";
import { Still } from "./Still";

/*
 * The ring from above and nothing else. Scrolling speeds up the particles in it
 * until they collide, and leaves the five main entries joined by the ring, with
 * the name in the middle. The picture is drawn by lib/accelerator/stage.ts.
 */
export function Opening() {
  return (
    <section className="opening" id="main" data-opening style={{ "--steps": OPENING_STEPS } as React.CSSProperties}>
      <div className="opening-view">
        <div className="bare-ring" data-bare>
          <Still model="ring" alt="" />
        </div>
        <EnterButton />
        <div className="orbit" data-orbit />
        <div className="opening-words">
          <h1>{site.name}</h1>
          <p>{site.summary}</p>
        </div>
        {mainEntries.map((entry, i) => (
          <Port key={entry.id} entry={entry} place={i} />
        ))}
      </div>
    </section>
  );
}
