import { notFound } from "next/navigation";
import WalkthroughChrome from "@/components/walkthrough/WalkthroughChrome";
import WalkthroughScreen from "@/components/walkthrough/WalkthroughScreen";
import chromeStyles from "@/components/walkthrough/WalkthroughChrome.module.css";
import {
  findWalkthroughStage,
  parseWalkthroughNight,
  parseWalkthroughSequence,
  walkthroughEnabled,
} from "@/lib/walkthrough";

// Same per-request staging gate as the index and the burn preview.
export const dynamic = "force-dynamic";

/**
 * One walkthrough stage. Fail closed like the burn preview: without
 * BURN_PREVIEW=1 on the staging project this route 404s for every id,
 * available or not.
 *
 * The night-sensitive pins accept ?night=N (0–13, staging walkthrough
 * only): the same screen dressed for any night of the ritual, so a
 * tester can walk every night from the index without signing up. An
 * absent or malformed param falls back to the pin's own default.
 */
export default async function WalkthroughStagePage({
  params,
  searchParams,
}: {
  params: Promise<{ stage: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!walkthroughEnabled(process.env.BURN_PREVIEW)) notFound();

  const { stage: stageId } = await params;
  const stage = findWalkthroughStage(stageId);
  // The available check is also a type guard: an UnavailableStage has no
  // screen behind it, so it must 404 before WalkthroughScreen mounts.
  if (!stage || !stage.available) notFound();

  const { night: nightParam, nights: nightsParam } = await searchParams;
  const night = parseWalkthroughNight(nightParam);
  // The catch-up pins accept ?nights=K: how many missed wishes the
  // condensed sequence walks — a tester can see the mechanic at any k.
  const sequenceCount = parseWalkthroughSequence(nightsParam);

  return (
    <div className={chromeStyles.page}>
      <WalkthroughScreen stage={stage} night={night} sequenceCount={sequenceCount} />
      <WalkthroughChrome
        stageTitle={
          night === null ? stage.title : `${stage.title} · night ${night}`
        }
      />
    </div>
  );
}
