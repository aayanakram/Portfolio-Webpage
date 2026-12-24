import type { Metadata } from "next";
import { Accelerator } from "@/components/Accelerator";
import { Closing } from "@/components/Closing";
import { Feature } from "@/components/Feature";
import { Footer } from "@/components/Footer";
import { Lens } from "@/components/Lens";
import { Navbar } from "@/components/Navbar";
import { Opening } from "@/components/Opening";
import { Others } from "@/components/Others";
import { Outside } from "@/components/Outside";
import { PersonData } from "@/components/PersonData";
import { mainEntries } from "@/data/entries";
import { site } from "@/data/site";

/* The one address for this page, also when it is reached under another name. */
export const metadata: Metadata = { alternates: { canonical: "/" } };

export default function Home() {
  return (
    <Accelerator>
      <Navbar />
      <main>
        <PersonData />
        <h1 className="unseen">{site.name}</h1>
        <Opening />
        <div className="work" id="main">
          <Lens />
          <div className="features">
            {mainEntries.map((entry) => (
              <Feature key={entry.id} entry={entry} />
            ))}
          </div>
          <Others />
          <Outside />
        </div>
        <Closing />
      </main>
      <Footer />
    </Accelerator>
  );
}
