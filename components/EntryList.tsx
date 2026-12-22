"use client";

import { useEffect, useRef, useState } from "react";
import { entries } from "@/data/entries";

const groups = [
  { title: "Projects", kind: "project" },
  { title: "Experience", kind: "experience" },
] as const;

/* A small ring with a mark for each entry, lit at the one on screen. It opens the full list. */
export function EntryList() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [active, setActive] = useState(-1);

  useEffect(() => {
    const watch = new IntersectionObserver(
      (seen) => {
        for (const { isIntersecting, target } of seen) {
          const index = entries.findIndex((entry) => entry.id === target.id);
          if (isIntersecting) setActive(index);
          else setActive((now) => (now === index ? -1 : now));
        }
      },
      { rootMargin: "-50% 0px -50% 0px" }
    );
    for (const entry of entries) {
      const section = document.getElementById(entry.id);
      if (section) watch.observe(section);
    }
    return () => watch.disconnect();
  }, []);

  const close = () => dialog.current?.close();

  return (
    <>
      <button type="button" className="ring-button" onClick={() => dialog.current?.showModal()} aria-haspopup="dialog">
        <svg viewBox="-24 -24 48 48" aria-hidden="true">
          {entries.map((entry, i) => (
            <line
              key={entry.id}
              className={i === active ? "is-here" : undefined}
              y1={i === active ? -11 : -15.5}
              y2="-20.5"
              transform={`rotate(${(i * 360) / entries.length})`}
            />
          ))}
        </svg>
        All entries
      </button>

      <dialog
        ref={dialog}
        className="entry-list"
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
          {groups.map((group) => (
            <section key={group.kind}>
              <h3>{group.title}</h3>
              <ol>
                {entries.map((entry, i) =>
                  entry.kind === group.kind ? (
                    <li key={entry.id}>
                      <a href={`#${entry.id}`} onClick={close} aria-current={i === active ? "location" : undefined}>
                        {entry.title}
                        {entry.kind === "experience" && <span>{entry.note}</span>}
                      </a>
                    </li>
                  ) : null
                )}
              </ol>
            </section>
          ))}
        </div>
      </dialog>
    </>
  );
}
