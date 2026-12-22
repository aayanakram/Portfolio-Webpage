import type { Metadata } from "next";
import { RepoLink } from "@/components/RepoLink";
import { ThemeToggle } from "@/components/ThemeToggle";
import { briefEntries, entries, year, type Entry } from "@/data/entries";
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
const brief = briefEntries.map(({ kind, title, sub }) => (kind === "project" ? title : sub.replace(/ Inc\.$/, "")));

/*
 * The portfolio on one screen: no 3D, no animation and nothing to scroll. The
 * links to the 3D view are full loads, because the router would go back to the
 * slide that the visitor came from.
 */
export default function Simple() {
  return (
    <main className="simple">
      <header className="nav">
        <h1 className="brand">{site.name}</h1>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/">3D view</a>
        <ThemeToggle still />
      </header>

      <p className="simple-lead">Computer Engineering student at McMaster University. {site.summary}</p>

      <div className="simple-lists">
        {groups.map(({ title, kind }) => (
          <section key={kind} aria-labelledby={`simple-${kind}`}>
            <h2 id={`simple-${kind}`}>{title}</h2>
            <ul>
              {entries
                .filter((entry) => entry.kind === kind && !entry.brief)
                .map((entry) => (
                  <li key={entry.id}>
                    <h3>
                      <a href={`/#${entry.id}`}>{unbroken(entry.title)}</a>
                    </h3>
                    <p>{unbroken(entry.sub)}</p>
                    <p className="date">{year(entry)}</p>
                    {entry.repo && <RepoLink href={entry.repo} title={entry.title} />}
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </div>

      <footer>
        <p>Earlier work: {brief.join(", ")}</p>
        <p className="simple-links">
          <a href={`mailto:${site.email}`}>{site.email}</a>
          <a href={site.linkedin}>LinkedIn</a>
          <a href={site.github}>GitHub</a>
          <a href="/resume.pdf">Resume</a>
        </p>
      </footer>
    </main>
  );
}
