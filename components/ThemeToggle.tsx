"use client";

/* The page's colour in each mode, for the browser's own bars. The same as --ground in globals.css. */
const GROUND = { dark: "#000000", light: "#e9ecf1" };

/*
 * Switch between dark and light mode. The mode lives on <html data-theme>, set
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
    <button type="button" className="theme-toggle" aria-label="Switch between dark and light mode" onClick={toggle}>
      <svg className="theme-moon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
      </svg>
      <svg className="theme-sun" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8" />
      </svg>
    </button>
  );
}
