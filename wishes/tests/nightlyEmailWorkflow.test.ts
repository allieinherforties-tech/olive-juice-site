import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { describe, expect, it } from "vitest";

/**
 * The hourly scheduler (spec D6): a GitHub Actions workflow pings
 * /api/cron/nightly every hour. Vercel Hobby strips hourly crons, so this
 * file is the only trigger — it must stay parseable and keep the exact
 * schedule, secret header, and least-privilege permissions.
 */

const WORKFLOW_PATH = fileURLToPath(
  new URL("../../.github/workflows/nightly-email.yml", import.meta.url),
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

describe("nightly email workflow", () => {
  it("parses as YAML", () => {
    expect(workflow).toBeTruthy();
  });

  it("runs hourly", () => {
    expect(workflow.on?.schedule).toEqual([{ cron: "0 * * * *" }]);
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
