import { site } from "@/data/site";
import { ThemeToggle } from "./ThemeToggle";

export function Footer() {
  return (
    <footer className="footer">
      <p>© 2026 {site.name}</p>
      <ThemeToggle />
      <a href="#top">Back to top</a>
    </footer>
  );
}
