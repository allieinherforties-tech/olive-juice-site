import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { describe, expect, it } from "vitest";

/**
 * The hourly scheduler (spec D6): a GitHub Actions workflow pings
 * /api/cron/nightly every hour. Vercel Hobby strips hourly crons, so this
 * file is the only trigger — it must stay parseable and keep the exact
 * schedule, secret header, and least-privilege permissions.
 *
 * Night One (Dec 21) lost the scheduled 8pm ET run to GitHub's scheduler,
 * so the sweep fires at :00 and :30, and a companion watchdog
 * (nightly-email-watchdog.yml) dispatches a retry when no run completes.
 */

const WORKFLOW_PATH = fileURLToPath(
  new URL("../../.github/workflows/nightly-email.yml", import.meta.url),
);
const WATCHDOG_PATH = fileURLToPath(
  new URL("../../.github/workflows/nightly-email-watchdog.yml", import.meta.url),
);

const workflow = parse(readFileSync(WORKFLOW_PATH, "utf8")) as {
  on?: {
    schedule?: Array<{ cron?: string }>;
    workflow_dispatch?: unknown;
  };
  permissions?: Record<string, unknown>;
  jobs?: Record<
    string,
    { steps?: Array<{ run?: string }> }
  >;
};

const watchdog = parse(readFileSync(WATCHDOG_PATH, "utf8")) as {
  on?: {
    schedule?: Array<{ cron?: string }>;
    workflow_dispatch?: unknown;
  };
  permissions?: Record<string, unknown>;
  jobs?: Record<
    string,
    { steps?: Array<{ run?: string }> }
  >;
};

describe("nightly email workflow", () => {
  it("parses as YAML", () => {
    expect(workflow).toBeTruthy();
  });

  it("runs at :00 and :30 every hour", () => {
    expect(workflow.on?.schedule).toEqual([{ cron: "0,30 * * * *" }]);
  });

  it("can be triggered manually", () => {
    expect(workflow.on?.workflow_dispatch).toBeDefined();
  });

  it("requests only contents: read", () => {
    expect(workflow.permissions).toEqual({ contents: "read" });
  });

  it("calls the production endpoint with the CRON_SECRET bearer token", () => {
    const run = workflow.jobs?.sweep?.steps?.map((s) => s.run ?? "").join("\n");
    expect(run).toContain("/api/cron/nightly");
    expect(run).toContain("Bearer ${{ secrets.CRON_SECRET }}");
  });
});

describe("nightly email watchdog", () => {
  it("parses as YAML", () => {
    expect(watchdog).toBeTruthy();
  });

  it("runs between the sweep's two pings", () => {
    expect(watchdog.on?.schedule).toEqual([{ cron: "20,50 * * * *" }]);
  });

  it("can dispatch the sweep, so it needs actions: write", () => {
    expect(watchdog.permissions).toEqual({ actions: "write" });
    const run = watchdog.jobs?.watchdog?.steps
      ?.map((s) => s.run ?? "")
      .join("\n");
    expect(run).toContain("gh workflow run nightly-email.yml");
  });

  it("only dispatches when no sweep run completed recently", () => {
    const run = watchdog.jobs?.watchdog?.steps
      ?.map((s) => s.run ?? "")
      .join("\n");
    expect(run).toMatch(/completed.*-eq 0/);
  });
});
