import type { ObjectModel } from "../model.ts";
import type { Dress } from "./index.ts";
import { Screen, X } from "./kit.ts";

const ADDRESS = "glxy-news.vercel.app";
/* Heights of the menu bar beside the notch and of the browser's own bar, in millimetres. */
const MENU = 7.4;
const BAR = 10.4;

/* GLXY News open in a browser at its featured stories. */
export function macbook(model: ObjectModel, size: "small" | "large"): Dress {
  const [display] = model.tagged("lid");
  const screen = new Screen(model, display, [345.7, 225.5], size === "small" ? 2.4 : 5, (mesh) => {
    mesh.rotateOnAxis(X, Math.PI / 2);
    mesh.position.set(0, -0.1, 132.35);
  });

  const paint = (page: HTMLImageElement | null) =>
    screen.draw((c, w, h) => {
      c.fillStyle = "#0b0c10";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#25272e";
      c.fillRect(0, MENU, w, BAR);
      const middle = MENU + BAR / 2;
      ["#c4675f", "#cfa765", "#6fa273"].forEach((color, i) => {
        c.fillStyle = color;
        c.beginPath();
        c.arc(6.4 + i * 4.2, middle, 1.35, 0, 7);
        c.fill();
      });
      c.fillStyle = "#15161b";
      c.beginPath();
      c.roundRect(w / 2 - 58, middle - 3.1, 116, 6.2, 1.8);
      c.fill();
      c.fillStyle = "#d5d9e3";
      c.font = "500 3.3px Inter, system-ui, sans-serif";
      c.textAlign = "center";
      c.fillText(ADDRESS, w / 2, middle + 1.15);
      const top = MENU + BAR;
      if (!page) return;
      c.save();
      c.beginPath();
      c.rect(0, top, w, h - top);
      c.clip();
      c.imageSmoothingQuality = "high";
      c.drawImage(page, 0, top, w, (w * page.naturalHeight) / page.naturalWidth);
      c.restore();
    });

  paint(null);
  const page = new Image();
  page.onload = () => paint(page);
  page.src = "/screens/glxy-news.webp";
  model.owned.push({ dispose: () => (page.onload = null) });

  return { tick: (_time, _dt, { reveal }) => screen.fade(reveal) };
}
