import { site } from "@/data/site";

/* Who the site is about, in the form that search engines read. Nothing here is drawn. */
const person = {
  "@context": "https://schema.org",
  "@type": "Person",
  name: site.name,
  url: "https://aayan.ca",
  description: `Computer Engineering student at McMaster University. ${site.summary}`,
  affiliation: { "@type": "CollegeOrUniversity", name: "McMaster University" },
  sameAs: [site.linkedin, site.github],
};

export function PersonData() {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(person).replace(/</g, "\\u003c") }} />;
}
