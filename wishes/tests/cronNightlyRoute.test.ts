import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET } from "@/app/api/cron/nightly/route";

/**
 * The sweep endpoint's auth guard, at the route seam. Production's
 * CRON_SECRET shipped empty, which made the old check
 * `if (secret && authorization !== ...)` short-circuit: the route accepted
 * anonymous traffic and burned Resend quota. The guard must fail closed —
 * an unset secret disables the endpoint rather than opening it — and the
 * SENDING_ENABLED gate must sit behind it, not in front.
 */

let saved: Record<string, string | undefined>;

beforeEach(() => {
  saved = {
    CRON_SECRET: process.env.CRON_SECRET,
    SENDING_ENABLED: process.env.SENDING_ENABLED,
    DATABASE_URL: process.env.DATABASE_URL,
  };
});

afterEach(() => {
  for (const [key, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

function sweepRequest(authorization?: string): Request {
  return new Request("https://wishes.olivejuice.digital/api/cron/nightly", {
    headers: authorization ? { authorization } : {},
  });
}

describe("the nightly sweep's auth guard", () => {
  it("503s when CRON_SECRET is unset: fail closed, not open", async () => {
    delete process.env.CRON_SECRET;
    const response = await GET(sweepRequest());
    expect(response.status).toBe(503);
    const body = (await response.json()) as { error?: string };
    expect(body.error).toContain("CRON_SECRET is not set");
  });

  it("503s when CRON_SECRET is empty, same as unset", async () => {
    process.env.CRON_SECRET = "";
    const response = await GET(sweepRequest());
    expect(response.status).toBe(503);
  });

  it("401s anonymous callers when CRON_SECRET is set", async () => {
    process.env.CRON_SECRET = "test-cron-secret";
    const response = await GET(sweepRequest());
    expect(response.status).toBe(401);
  });

  it("401s a wrong bearer token", async () => {
    process.env.CRON_SECRET = "test-cron-secret";
    const response = await GET(
      sweepRequest("Bearer not-the-secret"),
    );
    expect(response.status).toBe(401);
  });

  it("lets a correctly-authenticated caller reach the sending gate", async () => {
    process.env.CRON_SECRET = "test-cron-secret";
    process.env.SENDING_ENABLED = "false";
    const response = await GET(sweepRequest("Bearer test-cron-secret"));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      sendingEnabled: false,
      message: "sending is disabled; nothing was sent",
    });
  });

  it("sits in front of the SENDING_ENABLED gate: an open flag without a secret still 503s", async () => {
    delete process.env.CRON_SECRET;
    process.env.SENDING_ENABLED = "true";
    const response = await GET(sweepRequest());
    expect(response.status).toBe(503);
  });
});
