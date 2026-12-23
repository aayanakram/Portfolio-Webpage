import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import "./demos.css";

/* Sent with the site, so that it looks the same on every computer. Its licence is beside it. */
const sans = localFont({ src: "./fonts/instrument-sans.woff2", weight: "400 700", variable: "--font-sans" });

export const metadata: Metadata = {
  /* Lets the link preview image resolve to a full address. Change this if the site moves. */
  metadataBase: new URL("https://aayan.ca"),
  openGraph: {
    title: "Aayan Akram | Engineering Portfolio",
    description: "I build systems where software meets hardware.",
    url: "/",
    siteName: "Aayan Akram",
    type: "website",
  },
  twitter: { card: "summary_large_image" },
  title: "Aayan Akram | Engineering Portfolio",
  description:
    "Engineering portfolio for Aayan Akram, a Computer Engineering student focused on embedded systems, drones, autonomous platforms, and signal processing.",
  keywords: [
    "Aayan Akram",
    "Computer Engineering",
    "embedded systems",
    "UAV",
    "drones",
    "signal processing",
    "engineering portfolio",
  ],
};

export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark light" };

/*
 * Runs before the first paint, so that the page never shows the wrong mode or
 * the words that wait for the opening. Dark is the default; light is used once
 * the visitor has picked it. The opening is for those who come to the front of
 * the site and have not been anywhere on it for twelve hours.
 */
const firstScript = `{const r=document.documentElement,now=Date.now();let away=true;r.dataset.stage="wait";try{away=now-localStorage.getItem("visited")>=432e5;localStorage.setItem("visited",now);if(localStorage.getItem("theme")==="light"){r.dataset.theme="light";document.querySelector('meta[name="theme-color"]').content="#e9ecf1"}}catch{}if(away&&location.pathname==="/"&&!location.host.startsWith("city.")&&!location.hash)r.dataset.view="ring"}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={sans.variable} data-theme="dark" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: firstScript }} />
        {children}
      </body>
    </html>
  );
}
