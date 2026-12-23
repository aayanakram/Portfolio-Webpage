"use client";

import type { Entry } from "@/data/entries";
import { unbroken } from "@/lib/text";
import { useActions } from "./Accelerator";
import { DemoLink } from "./DemoLink";
import { NextButton } from "./NextButton";
import { RepoLink } from "./RepoLink";
import { Still } from "./Still";

/* One main entry on a slide of its own. Its object is inside the ring beside these words. */
export function Feature({ entry }: { entry: Entry }) {
  const { open } = useActions();
  return (
    <section className="feature" id={entry.id} data-slide aria-labelledby={`${entry.id}-title`}>
      <Still model={entry.model} alt="" />
      <div className="feature-text" data-words>
        <h2 id={`${entry.id}-title`}>{unbroken(entry.title)}</h2>
        <div className="facts">
          <div>
            <p>{unbroken(entry.sub)}</p>
            <p className="date">{entry.date}</p>
          </div>
          {entry.repo && <RepoLink href={entry.repo} title={entry.title} />}
        </div>
        <div className="actions">
          <button type="button" className="button" onClick={() => open(entry.id)} aria-haspopup="dialog" aria-label={`View details of ${entry.title}`}>
            View details
          </button>
          {entry.demoName && <DemoLink entry={entry} />}
        </div>
      </div>
      <NextButton />
    </section>
  );
}
