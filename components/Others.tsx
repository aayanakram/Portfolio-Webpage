"use client";

import { Fragment, useState } from "react";
import { otherEntries, type Entry } from "@/data/entries";
import { unbroken } from "@/lib/text";
import { useActions } from "./Accelerator";
import { RepoLink } from "./RepoLink";
import { Still } from "./Still";

/* The window has the whole date. */
const year = (entry: Entry) => entry.date.match(/\d{4}/g)?.at(-1);

const groups: { title: string; kind: Entry["kind"] }[] = [
  { title: "More experience", kind: "experience" },
  { title: "Another project", kind: "project" },
];

/* What comes after the main entries, as two lists. The one that is pointed at, or has the keyboard, is inside the ring beside them. */
export function Others() {
  const { open, pick } = useActions();
  const [picked, setPicked] = useState(otherEntries[0]);
  const choose = (entry: Entry) => {
    setPicked(entry);
    pick(entry.id);
  };
  return (
    <section className="others" id="more" data-slide aria-label="More work">
      <Still key={picked.model} model={picked.model} alt="" />
      <div className="others-list">
        {groups.map(({ title, kind }) => (
          <Fragment key={kind}>
            <h2 id={`more-${kind}`}>{title}</h2>
            <ul aria-labelledby={`more-${kind}`}>
              {otherEntries
                .filter((entry) => entry.kind === kind)
                .map((entry) => (
                  <li
                    key={entry.id}
                    id={entry.id}
                    className={entry === picked ? "is-picked" : undefined}
                    data-part
                    onPointerEnter={(event) => event.pointerType === "mouse" && choose(entry)}
                  >
                    <button type="button" onClick={() => open(entry.id)} onFocus={() => choose(entry)} aria-haspopup="dialog">
                      {unbroken(entry.title)}
                    </button>
                    <span>{unbroken(entry.sub)}</span>
                    <span className="date">{year(entry)}</span>
                    {entry.repo && <RepoLink href={entry.repo} title={entry.title} />}
                  </li>
                ))}
            </ul>
          </Fragment>
        ))}
      </div>
    </section>
  );
}
