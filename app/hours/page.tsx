import type { Metadata } from "next";
import { HoursForm } from "@/components/HoursForm";
import { ThemeToggle } from "@/components/ThemeToggle";
import { history, profile } from "@/data/focus";
import { site } from "@/data/site";

export const metadata: Metadata = {
  title: "Aayan Akram | Correct a day",
  description: "For the owner: corrects the focus hours of a day.",
  robots: { index: false, follow: false },
};

/* For the owner alone, and linked from nowhere. Without the password it changes nothing. */
export default function HoursPage() {
  return (
    <main className="hours">
      <header className="nav">
        <a className="brand" href="/simple">
          {site.name}
        </a>
        <ThemeToggle still />
      </header>
      <h1>Correct a day</h1>
      <p>Set the time that Latent shows for a day. Sessions after that are added on top.</p>
      <HoursForm handle={profile.handle} first={history.firstDay} />
    </main>
  );
}
