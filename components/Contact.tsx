import { site } from "@/data/site";
import { CopyEmail } from "./CopyEmail";

export function Contact() {
  return (
    <section className="band contact" id="contact">
      <h2>Contact</h2>
      <div className="contact-ways" data-part>
        <p>Open to coop/internship, research, and other engineering opportunities.</p>
        <CopyEmail className="contact-email">{site.email}</CopyEmail>
        <div className="actions">
          <a href="/resume.pdf" className="button button-main" target="_blank" rel="noreferrer">
            Resume
          </a>
          <a href={site.linkedin} className="button" target="_blank" rel="noreferrer">
            LinkedIn
          </a>
          <a href={site.github} className="button" target="_blank" rel="noreferrer">
            GitHub
          </a>
        </div>
      </div>
    </section>
  );
}
