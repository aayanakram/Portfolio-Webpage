import { answer, record, type Store } from "@/lib/focus/api";

/* The database comes with the choice of a host. Until then nothing is recorded: GET answers with the history alone and POST with 503. */
const store: Store | null = null;

export const GET = () => answer(store);
export const POST = (request: Request) => record(request, store, process.env.FOCUS_KEY);
