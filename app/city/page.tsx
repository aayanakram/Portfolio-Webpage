import type { Metadata } from "next";
import { City } from "@/components/City";
import "../city.css";

const title = "Aayan Akram’s city";
const description = "Drive the EcoCAR through a dark city and restart every project and job in it.";

export const metadata: Metadata = {
  metadataBase: new URL("https://city.aayan.ca"),
  title,
  description,
  alternates: { canonical: "/" },
  openGraph: { title, description, url: "/", siteName: "Aayan Akram", type: "website" },
};

export default function CityPage() {
  return <City />;
}
