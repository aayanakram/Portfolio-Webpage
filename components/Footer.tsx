import { site } from "@/data/site";

export function Footer() {
  return (
    <footer className="footer">
      <p>© 2026 {site.name}. Built from scratch.</p>
      <a href="#top">Back to top</a>
    </footer>
  );
}
