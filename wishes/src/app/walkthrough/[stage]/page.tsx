import { notFound } from "next/navigation";
import WalkthroughChrome from "@/components/walkthrough/WalkthroughChrome";
import WalkthroughScreen from "@/components/walkthrough/WalkthroughScreen";
import chromeStyles from "@/components/walkthrough/WalkthroughChrome.module.css";
import {
  findWalkthroughStage,
  walkthroughEnabled,
} from "@/lib/walkthrough";

// Same per-request staging gate as the index and the burn preview.
export const dynamic = "force-dynamic";

/**
 * One walkthrough stage. Fail closed like the burn preview: without
 * BURN_PREVIEW=1 on the staging project this route 404s for every id,
 * available or not.
 */
export default async function WalkthroughStagePage({
  params,
}: {
  params: Promise<{ stage: string }>;
}) {
  if (!walkthroughEnabled(process.env.BURN_PREVIEW)) notFound();

  const { stage: stageId } = await params;
  const stage = findWalkthroughStage(stageId);
  // The available check is also a type guard: an UnavailableStage has no
  // screen behind it, so it must 404 before WalkthroughScreen mounts.
  if (!stage || !stage.available) notFound();

  return (
    <div className={chromeStyles.page}>
      <WalkthroughScreen stage={stage} />
      <WalkthroughChrome stageTitle={stage.title} />
    </div>
  );
}
