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
    <button type="button" className="theme-toggle" onClick={toggle}>
      <span className="theme-light">Light mode</span>
      <span className="theme-dark">Dark mode</span>
    </button>
  );
}
