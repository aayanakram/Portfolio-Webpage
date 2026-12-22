import { About } from "@/components/About";
import { Accelerator } from "@/components/Accelerator";
import { Contact } from "@/components/Contact";
import { EntryList } from "@/components/EntryList";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { Opening } from "@/components/Opening";
import { Skills } from "@/components/Skills";
import { Station } from "@/components/Station";
import { entries } from "@/data/entries";

export default function Home() {
  return (
    <Accelerator>
      <Navbar />
      <main>
        <Opening />
        <About />
        <section id="projects" aria-labelledby="projects-title">
          <div className="chapter">
            <h2 id="projects-title">Projects</h2>
          </div>
          {entries.map((entry) => entry.kind === "project" && <Station key={entry.id} entry={entry} />)}
        </section>
        <section id="experience" aria-labelledby="experience-title">
          <div className="chapter">
            <h2 id="experience-title">Experience</h2>
          </div>
          {entries.map((entry) => entry.kind === "experience" && <Station key={entry.id} entry={entry} />)}
        </section>
        <Skills />
        <Contact />
      </main>
      <Footer />
      <EntryList />
    </Accelerator>
  );
}
