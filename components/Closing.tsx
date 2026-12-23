import { site } from "@/data/site";
import { skillGroups } from "@/data/skills";
import { Brief } from "./Brief";
import { CopyEmail } from "./CopyEmail";

/* About, skills and contact on the last slide. */
export function Closing() {
  return (
    <section className="closing" id="about" data-slide aria-labelledby="about-title">
      <div className="closing-about" data-part>
        <h2 id="about-title">{site.summary.replace(/\.$/, "")}</h2>
        <p>
          I’m a second year Computer Engineering student at McMaster University focused on projects that connect code and electronics, within
          real-world constraints.
        </p>
        <Brief />
      </div>
      <div className="closing-contact" id="contact" data-part>
        <p>Open to coop/internship, research, and other engineering opportunities.</p>
        <CopyEmail className="email">{site.email}</CopyEmail>
        <p className="closing-links">
          <a href="/resume.pdf" target="_blank" rel="noreferrer">
            Resume
          </a>
          <a href={site.linkedin} target="_blank" rel="noreferrer">
            LinkedIn
          </a>
          <a href={site.github} target="_blank" rel="noreferrer">
            GitHub
          </a>
        </p>
      </div>
      <dl className="closing-skills" id="skills" aria-label="Skills">
        {skillGroups.map((group) => (
          <div key={group.title} data-part>
            <dt>{group.title}</dt>
            <dd>{group.skills.join(", ")}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
