import { readFileSync } from "node:fs";
import { ImageResponse } from "next/og";

/* Browsers and phones that cannot use app/icon.svg get pictures of it, drawn while the site is built. So the drawing is in one file. */
export async function icon(size: number) {
  const src = `data:image/svg+xml;base64,${readFileSync("app/icon.svg").toString("base64")}`;
  // eslint-disable-next-line @next/next/no-img-element -- this is drawn into a picture, not shown on a page
  const image = new ImageResponse(<img src={src} width={size} height={size} alt="" />, { width: size, height: size });
  return Buffer.from(await image.arrayBuffer());
}

/* An .ico file: a list of the pictures, then the pictures themselves, as PNG. */
export function ico(pictures: { size: number; png: Buffer }[]) {
  const list = Buffer.alloc(6 + 16 * pictures.length);
  list.writeUInt16LE(1, 2);
  list.writeUInt16LE(pictures.length, 4);
  let from = list.length;
  pictures.forEach(({ size, png }, i) => {
    const at = 6 + 16 * i;
    list.writeUInt8(size, at);
    list.writeUInt8(size, at + 1);
    list.writeUInt16LE(1, at + 4);
    list.writeUInt16LE(32, at + 6);
    list.writeUInt32LE(png.length, at + 8);
    list.writeUInt32LE(from, at + 12);
    from += png.length;
  });
  return Buffer.concat([list, ...pictures.map(({ png }) => png)]);
}
