"use client";

import Image from "next/image";
import type { Entry } from "@/data/entries";
import { useOpenEntry } from "./Accelerator";

/* One stop on the ring: the text stays in place while its object forms beside it. */
export function Station({ entry }: { entry: Entry }) {
  const open = useOpenEntry();
  return (
    <article className={`station station-${entry.size}`} id={entry.id} data-station data-model={entry.model} aria-labelledby={`${entry.id}-title`}>
      <div className="station-view">
        <div className="station-text">
          <h3 id={`${entry.id}-title`}>{entry.title}</h3>
          <p className="entry-note">
            {entry.note}
            <span>{entry.date}</span>
          </p>
          <p className="station-line">{entry.line}</p>
          <button type="button" className="button button-main" onClick={() => open(entry.id)} aria-label={`Open ${entry.title}`}>
            Open
          </button>
        </div>
        {/* The object itself also opens the viewer. The button beside it does the same for keyboards and screen readers. */}
        <div className="station-object" onClick={() => open(entry.id)}>
          <Image src={`/stills/${entry.model}.webp`} alt={entry.object} width={1200} height={1200} unoptimized />
        </div>
      </div>
    </article>
  );
}
