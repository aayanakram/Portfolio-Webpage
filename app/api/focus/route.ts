import { answer } from "@/lib/focus/api";

/* For `npm run dev` only, with the history alone. Online, worker/index.ts answers this address and records. */
export const dynamic = "force-static";
export const GET = () => answer(null);
