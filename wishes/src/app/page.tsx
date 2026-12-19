import RitualApp from "@/components/RitualApp";

// Per-request evaluation: BURN_PREVIEW is read from the runtime environment
// on every render, never baked at build time. force-dynamic guarantees a
// static prerender cannot freeze the staging value into production HTML.
export const dynamic = "force-dynamic";

/**
 * The ritual journey, gated behind the staging-only burn preview flag.
 *
 * BURN_PREVIEW=1 is set on the staging project (13-wishes.vercel.app) and
 * MUST stay absent from every production config. Fail-closed: when the
 * variable is missing or holds anything but "1", `previewEnabled` is false,
 * the ?night clock override is never read, and the preview bar never mounts
 * — the page behaves exactly as production did before the preview existed.
 */
export default function Page() {
  return <RitualApp previewEnabled={process.env.BURN_PREVIEW === "1"} />;
}
