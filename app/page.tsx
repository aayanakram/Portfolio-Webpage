import { preload } from "react-dom";
import { Accelerator } from "@/components/Accelerator";
import { Closing } from "@/components/Closing";
import { Feature } from "@/components/Feature";
import { Footer } from "@/components/Footer";
import { Lens } from "@/components/Lens";
import { Navbar } from "@/components/Navbar";
import { Opening } from "@/components/Opening";
import { Others } from "@/components/Others";
import { mainEntries } from "@/data/entries";
import { site } from "@/data/site";
import { FULL, LIGHT, modelUrl } from "@/lib/models";

export default function Home() {
  /* The first object is on its way before the script that asks for it, but behind the page's own. */
  for (const light of [true, false])
    preload(modelUrl(mainEntries[0].model, light), { as: "fetch", crossOrigin: "anonymous", fetchPriority: "low", media: light ? LIGHT : FULL });

  return (
    <Accelerator>
      <Navbar />
      <main>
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
        </div>
        <Closing />
      </main>
      <Footer />
    </Accelerator>
  );
}
