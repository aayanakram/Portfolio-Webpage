"use client";

import { briefEntries } from "@/data/entries";
import { useActions } from "./Accelerator";

/* The work that has no place of its own on the page, as names in one line. Each opens its window. */
export function Brief() {
  const { open } = useActions();
  return (
    <ul className="closing-brief" aria-label="Earlier work">
      <li aria-hidden="true">Earlier work</li>
      {briefEntries.map(({ id, kind, sub, title }) => (
        <li key={id} id={id}>
          <button type="button" onClick={() => open(id)} aria-haspopup="dialog" aria-label={kind === "project" ? `${title}, ${sub}` : `${sub}, ${title}`}>
            {kind === "project" ? title : sub.replace(/ Inc\.$/, "")}
          </button>
        </li>
      ))}
    </ul>
  );
}
