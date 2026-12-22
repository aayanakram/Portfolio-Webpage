import Image from "next/image";
import { entries, opening } from "@/data/entries";
import { site } from "@/data/site";
import { SocialLinks } from "./SocialLinks";

/* The first screen: who this is, and five of the objects floating inside the ring. */
export function Opening() {
  return (
    <section className="opening" id="home">
      <div className="opening-text">
        <h1>
          Hi, I&apos;m <span>{site.name}</span>
        </h1>
        <p>{site.summary}</p>
        <div className="actions">
          <a href="#projects" className="button button-main">
            Explore my projects
          </a>
          <SocialLinks />
        </div>
      </div>
      <div className="opening-stills">
        {opening.map((index) => (
          <a key={index} href={`#${entries[index].id}`} tabIndex={-1} aria-hidden="true">
            <Image src={`/stills/${entries[index].model}.webp`} alt="" width={600} height={600} unoptimized loading="eager" />
          </a>
        ))}
      </div>
      <nav className="opening-objects" aria-label="Floating objects">
        {opening.map((index) => (
          <a key={index} href={`#${entries[index].id}`} data-opening>
            <span>{entries[index].title}</span>
          </a>
        ))}
      </nav>
    </section>
  );
}
