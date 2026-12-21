import WalkthroughChrome from "@/components/walkthrough/WalkthroughChrome";
import chromeStyles from "@/components/walkthrough/WalkthroughChrome.module.css";

/**
 * The stage-change gap (Iris A3, punch item 8): on navigation the router
 * kept the previous stage's screen on screen until the next one rendered,
 * so a quick tour read the wrong caption against the wrong scene. The
 * loading state swaps the stale screen for a blank stage under the same
 * fixed chrome — the acceptance criteria's "blank under the walkthrough
 * footer". The chrome is claim-free (no staging banner, Allie Dec 21).
 */
export default function WalkthroughLoading() {
  return (
    <div className={chromeStyles.page}>
      <div className={chromeStyles.loading} aria-hidden="true" />
      <WalkthroughChrome />
    </div>
  );
}
