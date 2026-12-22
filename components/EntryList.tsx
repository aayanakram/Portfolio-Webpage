"use client";

import { useEffect, useRef, useState } from "react";
import { entries, mainEntries, otherEntries } from "@/data/entries";
import { useOpenEntry } from "./Accelerator";

const groups = [
  { title: "Main work", list: mainEntries },
  { title: "More work", list: otherEntries },
];

/* A small ring with a mark for each entry, lit for those on screen. It opens the full list. */
export function EntryList() {
  const dialog = useRef<HTMLDialogElement>(null);
  const open = useOpenEntry();
  const [shown, setShown] = useState<string[]>([]);

  useEffect(() => {
    const watch = new IntersectionObserver(
      (seen) =>
        setShown((now) => {
          const next = new Set(now);
          for (const { isIntersecting, target } of seen) {
            if (isIntersecting) next.add(target.id);
            else next.delete(target.id);
          }
          return [...next];
        }),
      { threshold: 0.6 }
    );
    for (const port of document.querySelectorAll(".port")) watch.observe(port);
    return () => watch.disconnect();
  }, []);

  const close = () => dialog.current?.close();

  return (
    <>
      <button type="button" className="pill ring-button" onClick={() => dialog.current?.showModal()} aria-haspopup="dialog">
        <svg viewBox="-24 -24 48 48" aria-hidden="true">
          {entries.map(({ id }, i) => {
            const lit = shown.includes(id);
            return <line key={id} className={lit ? "is-here" : undefined} y1={lit ? -11 : -15.5} y2="-20.5" transform={`rotate(${(i * 360) / entries.length})`} />;
          })}
        </svg>
        All entries
      </button>

      <dialog
        ref={dialog}
        className="entry-list"
        id="all-entries"
        aria-labelledby="entry-list-title"
        onClick={(event) => {
          if (event.target === event.currentTarget) close();
        }}
      >
        <div className="entry-list-head">
          <h2 id="entry-list-title">All entries</h2>
          <button type="button" className="round-button" onClick={close} aria-label="Close">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
        <div className="entry-list-groups">
          {groups.map(({ title, list }) => (
            <section key={title}>
              <h3>{title}</h3>
              <ol>
                {list.map((entry) => (
                  <li key={entry.id}>
                    <a
                      href={`#${entry.id}`}
                      onClick={(event) => {
                        event.preventDefault();
                        close();
                        open(entry.id);
                      }}
                    >
                      {entry.title}
                      <span>{entry.sub}</span>
                    </a>
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      </dialog>
    </>
  );
}
