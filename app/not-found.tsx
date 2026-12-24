import type { Metadata } from "next";
import { ThemeToggle } from "@/components/ThemeToggle";
import { site } from "@/data/site";
import "./hours.css";

export const metadata: Metadata = { title: "Aayan Akram | Page not found" };

/* Any address that the site does not have. It looks like the other plain page, the one for the hours. The links are full loads: the 3D view starts from the top. */
export default function NotFound() {
  return (
    <main className="hours">
      <header className="nav">
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a className="brand" href="/">
          {site.name}
        </a>
        <ThemeToggle still />
      </header>
      <h1>This page does not exist</h1>
      <p>The address may be mistyped, or the page may have moved.</p>
      <p className="actions">
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a className="button button-main" href="/">
          Open the portfolio
        </a>
        <a className="button" href="/simple">
          Simple view
        </a>
      </p>
    </main>
  );
}
