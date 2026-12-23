import type { NextConfig } from "next";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";

/* Changes whenever a model file does, see lib/models.ts. */
const hash = createHash("sha256");
for (const folder of ["public/models", "public/models/light"])
  for (const file of readdirSync(folder).filter((name) => name.endsWith(".gz")).sort()) hash.update(file).update(readFileSync(`${folder}/${file}`));

/* Every page is a plain file in out/. worker/index.ts and public/_headers are the rest of the site. */
const nextConfig: NextConfig = {
  output: "export",
  env: { MODELS_VERSION: hash.digest("hex").slice(0, 10) },
};

export default nextConfig;
