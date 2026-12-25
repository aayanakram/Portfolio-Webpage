import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import "./demos.css";
import { firstScript } from "@/lib/first";
import { mendScript } from "@/lib/mend";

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
  /* All three are app/icon.svg, see lib/icon.tsx. The ending makes browsers drop the icon they kept: change it with the drawing. */
  icons: {
    icon: [
      { url: "/favicon.ico?talos", sizes: "48x48", type: "image/x-icon" },
      { url: "/icon.svg?talos", sizes: "any", type: "image/svg+xml" },
    ],
    apple: { url: "/apple-icon.png?talos", sizes: "180x180", type: "image/png" },
  },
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

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={sans.variable} data-theme="dark" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: firstScript }} />
        <script dangerouslySetInnerHTML={{ __html: mendScript }} />
        {children}
      </body>
    </html>
  );
}
