import { site } from "@/data/site";
import { Year } from "./Year";

export function Footer() {
  return (
    <footer className="footer">
      <p>
        © <Year /> {site.name}
      </p>
      <a href="#top">Back to top</a>
    </footer>
  );
}
