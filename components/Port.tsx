"use client";

import type { Entry } from "@/data/entries";
import { unbroken } from "@/lib/text";
import { useOpenEntry } from "./Accelerator";
import { RepoLink } from "./RepoLink";
import { Still } from "./Still";

/* One entry on the ring or on the line after it: its object in a circle, and what it is. */
export function Port({ entry, place }: { entry: Entry; place: number }) {
  const open = useOpenEntry();
  /* The five come right after the name. The others have a heading of their own above them. */
  const Title = entry.main ? "h2" : "h3";
  return (
    <article className="port" id={entry.id} data-place={place} aria-labelledby={`${entry.id}-title`}>
      {/* The circle also opens the entry. The title's button does the same for keyboards and screen readers. */}
      <div className="port-disc" data-port={entry.model} data-main={entry.main || undefined} onClick={() => open(entry.id)}>
        <Still model={entry.model} alt="" />
      </div>
      <div className="port-text">
        <Title className="port-title" id={`${entry.id}-title`}>
          <button type="button" onClick={() => open(entry.id)} aria-haspopup="dialog">
            {unbroken(entry.title)}
          </button>
        </Title>
        <p>{unbroken(entry.sub)}</p>
        <p className="port-date">
          {entry.date}
          {entry.repo && <RepoLink href={entry.repo} title={entry.title} />}
        </p>
      </div>
    </article>
  );
}
