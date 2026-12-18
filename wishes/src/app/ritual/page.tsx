import { redirect } from "next/navigation";
import FallbackScreen from "@/components/FallbackScreen";
import { newStore, getSessionUser } from "@/lib/auth/service";

/**
 * The ritual landing (spec D3). Every email link opens this page with its
 * token; the server decides the screen:
 *
 *   token present          → hand it to /api/auth/consume, which consumes
 *                            it (single-use, 48h) and sets the 30-day
 *                            session cookie, or bounces back here with
 *                            ?auth=stale-key and the fallback shows.
 *   valid session cookie   → the ritual journey at /.
 *   neither                → the magic-link fallback: one email field.
 */

export const dynamic = "force-dynamic";

export default async function RitualPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; auth?: string }>;
}) {
  const params = await searchParams;

  if (params.token) {
    // Relative: the browser keeps whatever host it arrived at, so the
    // redirect is correct on staging, preview, and production alike.
    const consume = new URL("/api/auth/consume", "http://relative");
    consume.searchParams.set("token", params.token);
    redirect(consume.pathname + consume.search);
  }

  const store = newStore();
  try {
    const session = await getSessionUser(store);
    if (session) {
      redirect("/");
    }
  } finally {
    await store.close();
  }

  return <FallbackScreen staleKey={params.auth === "stale-key"} />;
}
