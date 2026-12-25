import { ico, icon } from "@/lib/icon";

export const dynamic = "force-static";

export async function GET() {
  const pictures = await Promise.all([16, 32, 48].map(async (size) => ({ size, png: await icon(size) })));
  return new Response(ico(pictures), { headers: { "Content-Type": "image/x-icon" } });
}
