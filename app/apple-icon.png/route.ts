import { icon } from "@/lib/icon";

export const dynamic = "force-static";

export async function GET() {
  return new Response(await icon(180), { headers: { "Content-Type": "image/png" } });
}
