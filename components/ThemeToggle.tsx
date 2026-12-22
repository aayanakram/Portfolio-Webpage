"use client";

/* The page's colour in each mode, for the browser's own bars. The same as --ground in globals.css. */
const GROUND = { dark: "#000000", light: "#e9ecf1" };

/*
 * Switch between dark and light mode, shown as the mode that a press leads to. The mode lives on <html data-theme>, set
 * before the first paint by the small script in app/layout.tsx, so this button
 * only has to change it and remember the choice.
 */
export function ThemeToggle({ still = false }: { still?: boolean }) {
  const toggle = () => {
    const root = document.documentElement;
    const next = root.dataset.theme === "light" ? "dark" : "light";
    const apply = () => {
      root.dataset.theme = next;
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content", GROUND[next]);
      window.dispatchEvent(new Event("themechange"));
    };
    try {
      localStorage.setItem("theme", next);
    } catch {}

    /* Fade the whole page over where the browser can, except on a page without animation. */
    const calm = still || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!calm && "startViewTransition" in document) document.startViewTransition(apply);
    else apply();
  };

  return (
    <button type="button" className="round-button theme-toggle" onClick={toggle}>
      <svg className="theme-light" viewBox="0 0 24 24" role="img" aria-label="Light mode">
        <circle cx="12" cy="12" r="4.25" />
        <path d="M12 2.5v2.25M12 19.25v2.25M2.5 12h2.25M19.25 12h2.25M5.28 5.28l1.6 1.6M17.12 17.12l1.6 1.6M5.28 18.72l1.6-1.6M17.12 6.88l1.6-1.6" />
      </svg>
      <svg className="theme-dark" viewBox="0 0 24 24" role="img" aria-label="Dark mode">
        <path d="M20.25 14.2A8.5 8.5 0 0 1 9.8 3.75a8.5 8.5 0 1 0 10.45 10.45Z" />
      </svg>
    </button>
  );
}
