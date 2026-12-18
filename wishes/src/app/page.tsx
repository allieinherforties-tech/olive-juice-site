import { ritualNight } from "@/lib/nights";

// Placeholder page — the full ritual experience (welcome, writing desk,
// windowsill burn, reveal, keepsake) is a later deliverable of the build spec.

const FIRST_BURN = new Date("2026-12-21T20:00:00Z");

export default function Home() {
  const night = ritualNight(new Date(), FIRST_BURN);

  return (
    <main>
      <h1>13 Wishes</h1>
      <p>
        A solstice ritual: write thirteen wishes, burn one each night, and
        reveal the thirteenth as your intention for the year.
      </p>
      <p>The first fire is lit at 8pm on December 21.</p>
      <span className="badge">
        {night < 1
          ? "The sky waits."
          : night < 13
            ? `Night ${night} of 13.`
            : "The thirteenth wish is revealed."}
      </span>
    </main>
  );
}
