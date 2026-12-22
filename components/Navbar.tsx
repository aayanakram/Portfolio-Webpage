"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { navLinks, site } from "@/data/site";
import { ThemeToggle } from "./ThemeToggle";

export function Navbar() {
  const [active, setActive] = useState("");
  const [open, setOpen] = useState(false);

  /* Underline the link for whichever section is in the middle of the screen. */
  useEffect(() => {
    const sections = document.querySelectorAll<HTMLElement>("main > section[id]");
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) if (entry.isIntersecting) setActive(entry.target.id);
      },
      { rootMargin: "-45% 0px -50% 0px" }
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className="nav-shell">
      <nav className="nav" aria-label="Main navigation">
        <a href="#main" className="brand">
          {site.name}
        </a>

        <div className={`nav-links${open ? " is-open" : ""}`} id="nav-links">
          {navLinks.map(({ href, label }) => {
            const file = href.endsWith(".pdf");
            return (
              <a
                key={href}
                href={href}
                target={file ? "_blank" : undefined}
                rel={file ? "noreferrer" : undefined}
                className={active === href.slice(1) ? "is-active" : undefined}
                aria-current={active === href.slice(1) ? "location" : undefined}
                onClick={() => setOpen(false)}
              >
                {label}
              </a>
            );
          })}
          {/* Takes the place of the button in the corner where the screen has no room for that. */}
          <button
            type="button"
            className="nav-all"
            aria-haspopup="dialog"
            onClick={() => {
              setOpen(false);
              document.querySelector<HTMLDialogElement>("#all-entries")?.showModal();
            }}
          >
            All entries
          </button>
        </div>

        <Link href="/simple" className="pill nav-simple">
          <svg viewBox="-24 -24 48 48" aria-hidden="true">
            {[-13, -4.5, 4.5, 13].map((y, i) => (
              <line key={y} x1="-15" x2={i % 2 ? 6 : 15} y1={y} y2={y} />
            ))}
          </svg>
          Simple view
        </Link>
        <ThemeToggle />
        <button
          className={`nav-menu-button${open ? " is-open" : ""}`}
          type="button"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          aria-controls="nav-links"
          onClick={() => setOpen((value) => !value)}
        >
          <span />
          <span />
        </button>
      </nav>
    </header>
  );
}
