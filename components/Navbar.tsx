import Link from "next/link";
import { site } from "@/data/site";
import { ThemeToggle } from "./ThemeToggle";

export function Navbar() {
  return (
    <header className="nav-shell">
      <nav className="nav" aria-label="Main navigation">
        <a href="#top" className="brand">
          {site.name}
        </a>
        <Link href="/simple">Simple view</Link>
        <ThemeToggle />
      </nav>
    </header>
  );
}
