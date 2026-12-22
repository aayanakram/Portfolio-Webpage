import type { Metadata } from "next";
import { RepoLink } from "@/components/RepoLink";
import { ThemeToggle } from "@/components/ThemeToggle";
import { entries, type Entry } from "@/data/entries";
import { site } from "@/data/site";
import { skillGroups } from "@/data/skills";

export const metadata: Metadata = {
  title: "Aayan Akram | Simple view",
  description: "The whole portfolio of Aayan Akram as one plain page of text.",
  alternates: { canonical: "/simple" },
};

const groups: { title: string; kind: Entry["kind"] }[] = [
  { title: "Experience", kind: "experience" },
  { title: "Projects", kind: "project" },
];

/* The portfolio as plain text: no 3D, no slides and no animation. */
export default function Simple() {
  return (
    <main className="simple">
      <div className="simple-tools">
        {/* A full load, because the router would go back to the slide that the visitor came from instead of the ring. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/" className="pill">
          <svg viewBox="-24 -24 48 48" aria-hidden="true">
            {entries.map(({ id }, i) => (
              <line key={id} y1="-15.5" y2="-20.5" transform={`rotate(${(i * 360) / entries.length})`} />
            ))}
          </svg>
          3D view
        </a>
        <ThemeToggle still />
      </div>

      <h1>{site.name}</h1>
      <p>
        I’m a second year Computer Engineering student at McMaster University focused on projects that connect code and electronics, within
        real-world constraints. {site.summary}
      </p>

      {groups.map(({ title, kind }) => (
        <section key={kind} aria-labelledby={`simple-${kind}`}>
          <h2 id={`simple-${kind}`}>{title}</h2>
          <ul>
            {entries
              .filter((entry) => entry.kind === kind)
              .map((entry) => (
                <li key={entry.id}>
                  <div>
                    <h3>{entry.website ? <a href={entry.website}>{entry.title}</a> : entry.title}</h3>
                    <p className="port-date">
                      {entry.date}
                      {entry.repo && <RepoLink href={entry.repo} title={entry.title} />}
                    </p>
                  </div>
                  <p className="simple-sub">{entry.sub}</p>
                  <p>{entry.line}</p>
                </li>
              ))}
          </ul>
        </section>
      ))}

      <section aria-labelledby="simple-skills">
        <h2 id="simple-skills">Skills</h2>
        <dl>
          {skillGroups.map((group) => (
            <div key={group.title}>
              <dt>{group.title}</dt>
              <dd>{group.skills.join(", ")}</dd>
            </div>
          ))}
        </dl>
      </section>

      <p className="simple-links">
        <a href={`mailto:${site.email}`}>{site.email}</a>
        <a href={site.linkedin}>LinkedIn</a>
        <a href={site.github}>GitHub</a>
        <a href="/resume.pdf">Resume</a>
      </p>
    </main>
  );
}
