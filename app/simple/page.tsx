import type { Metadata } from "next";
import { Chevron } from "@/components/Chevron";
import { FocusWidget } from "@/components/FocusWidget";
import { RepoLink } from "@/components/RepoLink";
import { SimpleWindow } from "@/components/SimpleWindow";
import { ThemeToggle } from "@/components/ThemeToggle";
import { simpleEarlier, simpleEntries, year, type Entry } from "@/data/entries";
import { profile } from "@/data/focus";
import { site } from "@/data/site";
import { unbroken } from "@/lib/text";

export const metadata: Metadata = {
  title: "Aayan Akram | Simple view",
  description: "The portfolio of Aayan Akram on a single screen, without 3D or animation.",
  alternates: { canonical: "/simple" },
};

const groups: { title: string; kind: Entry["kind"] }[] = [
  { title: "Experience", kind: "experience" },
  { title: "Projects", kind: "project" },
];
/* Experience and projects side by side, or the only one of them in both columns. One row for each entry. A row opens a window with its text. */
function Lists({ of, earlier = false }: { of: Entry[]; earlier?: boolean }) {
  const [Group, Name] = earlier ? (["h3", "h4"] as const) : (["h2", "h3"] as const);
  return (
    <div className="simple-lists">
      {groups.map(({ title, kind }) => {
        const entries = of.filter((entry) => entry.kind === kind);
        if (!entries.length) return null;
        return (
          <section key={kind} aria-label={earlier ? `Earlier work: ${title}` : title}>
            <Group className="simple-group">{title}</Group>
            <ul>
              {entries.map((entry) => (
                <li key={entry.id}>
                  <Name className="simple-name">
                    <a href={`#${entry.id}`} aria-haspopup="dialog">
                      {unbroken(entry.title)}
                    </a>
                  </Name>
                  <p>{unbroken(entry.sub)}</p>
                  <p className="date">{year(entry)}</p>
                  {entry.repo && <RepoLink href={entry.repo} title={entry.title} />}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

/*
 * The portfolio on one screen: no 3D, no animation and, until "Earlier work" is
 * opened, nothing to scroll. The link to the 3D view is a full load, because
 * the router would go back to the slide that the visitor came from.
 */
export default function Simple() {
  return (
    <>
      <main className="simple">
        <header className="nav">
          <h1 className="brand">{site.name}</h1>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/">3D view</a>
          <ThemeToggle still />
        </header>

        <div className="simple-top">
          <p className="simple-lead">Computer Engineering student at McMaster University. {site.summary}</p>
          <FocusWidget profile={profile} />
        </div>

        <Lists of={simpleEntries} />

        <details className="drop simple-earlier">
          <summary>
            <h2>Earlier work</h2>
            <Chevron />
          </summary>
          <Lists of={simpleEarlier} earlier />
        </details>

        <footer className="simple-links">
          <a href={`mailto:${site.email}`}>{site.email}</a>
          <a href={site.linkedin} target="_blank" rel="noreferrer">
            LinkedIn
          </a>
          <a href={site.github} target="_blank" rel="noreferrer">
            GitHub
          </a>
          <a href="/resume.pdf" target="_blank" rel="noreferrer">
            Resume
          </a>
        </footer>

      </main>
      <SimpleWindow />
    </>
  );
}
