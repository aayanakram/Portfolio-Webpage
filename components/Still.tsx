import Image from "next/image";

/*
 * The picture of an object that stands in for its 3D model. There is one for
 * each mode. The page's style hides the other, and because both are lazy the
 * browser never fetches the hidden one.
 */
export function Still({ model, alt, className = "" }: { model: string; alt: string; className?: string }) {
  return (["dark", "light"] as const).map((mode) => (
    <Image
      key={mode}
      className={`still-${mode} ${className}`}
      src={`/stills/${mode === "light" ? "light/" : ""}${model}.webp`}
      alt={alt}
      width={1200}
      height={1200}
      loading="lazy"
      unoptimized
    />
  ));
}
