import { About } from "@/components/About";
import { Accelerator } from "@/components/Accelerator";
import { Contact } from "@/components/Contact";
import { EntryList } from "@/components/EntryList";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { Opening } from "@/components/Opening";
import { Others } from "@/components/Others";
import { Skills } from "@/components/Skills";

export default function Home() {
  return (
    <Accelerator>
      <Navbar />
      <main>
        <Opening />
        <Others />
        <section className="closing" id="about" aria-label="About, skills and contact">
          <About />
          <Skills />
          <Contact />
        </section>
      </main>
      <Footer />
      <EntryList />
    </Accelerator>
  );
}
