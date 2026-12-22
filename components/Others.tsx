"use client";

import { useState } from "react";
import { otherEntries, type Entry } from "@/data/entries";
import { unbroken } from "@/lib/text";
import { useActions } from "./Accelerator";
import { RepoLink } from "./RepoLink";
import { Still } from "./Still";

/* The window has the whole date. */
const year = (entry: Entry) => entry.date.match(/\d{4}/g)?.at(-1);

/* Everything after the main entries as a list. The one that is pointed at, or has the keyboard, is inside the ring beside it. */
export function Others() {
  const { open, pick } = useActions();
  const [picked, setPicked] = useState(otherEntries[0]);
  const choose = (entry: Entry) => {
    setPicked(entry);
    pick(entry.id);
  };
  return (
    <section className="others" id="more" data-slide aria-labelledby="more-title">
      <Still key={picked.model} model={picked.model} alt="" />
      <div className="others-list">
        <h2 id="more-title">More work</h2>
        <ul>
          {otherEntries.map((entry) => (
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
              <span className="date">
                {year(entry)}
                {entry.repo && <RepoLink href={entry.repo} title={entry.title} />}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
