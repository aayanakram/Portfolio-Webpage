import type { NextConfig } from "next";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";

/* Changes whenever a model file does, see lib/models.ts. */
const hash = createHash("sha256");
for (const folder of ["public/models", "public/models/light"])
  for (const file of readdirSync(folder).filter((name) => name.endsWith(".gz")).sort()) hash.update(file).update(readFileSync(`${folder}/${file}`));

const nextConfig: NextConfig = {
  env: { MODELS_VERSION: hash.digest("hex").slice(0, 10) },
  headers: async () => [
    {
      source: "/models/:path*",
      has: [{ type: "query", key: "v" }],
      headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
    },
  ],
};

export default nextConfig;
