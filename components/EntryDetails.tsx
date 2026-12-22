import type { ReactNode } from "react";
import type { Entry } from "@/data/entries";
import { unbroken } from "@/lib/text";
import { RepoLink } from "./RepoLink";

/* Everything there is to read about one entry, the same in both views. Buttons that only one of them has come as children. */
export function EntryDetails({ entry, children }: { entry: Entry; children?: ReactNode }) {
  return (
    <>
      <h2 id="window-title">{unbroken(entry.title)}</h2>
      <div className="facts">
        <div>
          <p>{entry.sub}</p>
          <p className="date">{entry.date}</p>
          {entry.place && <p className="window-place">{entry.place}</p>}
        </div>
        {entry.repo && <RepoLink href={entry.repo} title={entry.title} />}
      </div>
      {entry.summary.length > 1 ? (
        <ul className="window-text">
          {entry.summary.map((line) => (
            <li key={line}>{unbroken(line)}</li>
          ))}
        </ul>
      ) : (
        <p className="window-text">{unbroken(entry.summary[0])}</p>
      )}
      {entry.specs && (
        <dl className="window-specs">
          {entry.specs.map(([name, value]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      <p className="tags">{entry.tags.join(", ")}</p>
      {(children || entry.website) && (
        <div className="actions">
          {children}
          {entry.website && (
            <a className="button" href={entry.website} target="_blank" rel="noreferrer">
              Visit website
            </a>
          )}
        </div>
      )}
    </>
  );
}
