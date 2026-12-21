import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/calendar/route";
import { createCalendarToken, createDeepLinkToken } from "@/lib/email/tokens";
import { MAGIC_LINK } from "@/lib/copy";

/**
 * Calendar-route tests: token auth (invalid → 404, same screen the deep
 * links fall back to), the session-cookie path the jar screens' link
 * rides, the wrong-namespace rejection (a deep-link token is not a
 * calendar token), and the attachment headers. Auth branches that
 * reject before the store opens need no database.
 */

// The signing secret (the deletionRoute test's pattern): the token mint
// below at module load needs it, and CI's wishes-ci.yml provides one.
process.env.WISH_ENCRYPTION_KEY ??= "test-secret-key-at-least-32-characters!!";

const VALID_TOKEN = createCalendarToken("0f7d2c5e-1111-4222-8333-444455556666");

function requestWith(
  url: string,
  headers: Record<string, string> = {},
): Request {
  return new Request(url, { headers });
}

let originalAppUrl: string | undefined;
let originalVercelUrl: string | undefined;

beforeEach(() => {
  originalAppUrl = process.env.NEXT_PUBLIC_APP_URL;
  originalVercelUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  process.env.NEXT_PUBLIC_APP_URL = "https://wishes.olivejuice.digital";
  delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
});

afterEach(() => {
  if (originalAppUrl === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
  else process.env.NEXT_PUBLIC_APP_URL = originalAppUrl;
  if (originalVercelUrl === undefined)
    delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
  else process.env.VERCEL_PROJECT_PRODUCTION_URL = originalVercelUrl;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("GET /api/calendar", () => {
  it("404s a missing token", async () => {
    const response = await GET(
      requestWith("https://wishes.olivejuice.digital/api/calendar"),
    );
    expect(response.status).toBe(404);
  });

  it("renders the friendly fallback (not JSON) for a missing token", async () => {
    // OD-9: the same screen the deep links fall back to — surface 11,
    // rendered server-side — never a raw JSON error a webview shows bare.
    const response = await GET(
      requestWith("https://wishes.olivejuice.digital/api/calendar"),
    );
    expect(response.status).toBe(404);
    expect(response.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    const body = await response.text();
    expect(body).toContain("<!DOCTYPE html>");
    expect(body).toContain(MAGIC_LINK.prompt);
    expect(body).not.toContain('"error"');
  });

  it("renders the friendly fallback for an invalid (tampered) token — no oracle", async () => {
    const response = await GET(
      requestWith(
        `https://wishes.olivejuice.digital/api/calendar?token=${encodeURIComponent(
          VALID_TOKEN.slice(0, -2) + "xx",
        )}`,
      ),
    );
    expect(response.status).toBe(404);
    expect(response.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    const body = await response.text();
    // Identical screen whether the token is missing, tampered, or wrong-
    // namespace: the body carries the fallback's prompt and no hint about
    // which part failed.
    expect(body).toContain(MAGIC_LINK.prompt);
    expect(body).not.toContain('"error"');
  });

  it("404s an invalid (tampered) token", async () => {
    const response = await GET(
      requestWith(
        `https://wishes.olivejuice.digital/api/calendar?token=${encodeURIComponent(
          VALID_TOKEN.slice(0, -2) + "xx",
        )}`,
      ),
    );
    expect(response.status).toBe(404);
  });

  it("404s a deep-link token — wrong namespace never opens the calendar", async () => {
    const deepLink = createDeepLinkToken(
      { participantId: "0f7d2c5e-1111-4222-8333-444455556666", night: 0 },
      new Date(),
    );
    const response = await GET(
      requestWith(
        `https://wishes.olivejuice.digital/api/calendar?token=${encodeURIComponent(deepLink)}`,
      ),
    );
    expect(response.status).toBe(404);
  });

  it("downloads the .ics with NO session cookie when a valid calendar token rides the URL", async () => {
    // OD-9's regression guard: the in-app webview that broke the session-
    // cookie link has no cookie at all — the token alone must answer.
    const getParticipant = vi.fn(async () => ({ id: "p-1" }));
    vi.resetModules();
    vi.doMock("@/lib/db/postgres-store", () => ({
      PostgresWishStore: class {
        getParticipant = getParticipant;
        close = vi.fn(async () => {});
      },
    }));
    const originalDb = process.env.DATABASE_URL;
    process.env.DATABASE_URL = "postgresql://test:test@localhost:5432/test";
    try {
      const { GET: stubbed } = await import("@/app/api/calendar/route");
      const response = await stubbed(
        requestWith(
          `https://wishes.olivejuice.digital/api/calendar?token=${encodeURIComponent(VALID_TOKEN)}`,
        ),
      );
      expect(response.status).toBe(200);
      expect(response.headers.get("Content-Type")).toBe(
        "text/calendar; charset=utf-8",
      );
      expect(response.headers.get("Content-Disposition")).toBe(
        'attachment; filename="13-wishes.ics"',
      );
      const body = await response.text();
      expect(body).toContain("BEGIN:VCALENDAR");
      expect(getParticipant).toHaveBeenCalledWith(
        "0f7d2c5e-1111-4222-8333-444455556666",
      );
    } finally {
      if (originalDb === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = originalDb;
    }
  });

  it("500s when DATABASE_URL is missing (the shared guard, before any store)", async () => {
    const original = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;
    try {
      const response = await GET(
        requestWith(
          `https://wishes.olivejuice.digital/api/calendar?token=${encodeURIComponent(VALID_TOKEN)}`,
        ),
      );
      expect(response.status).toBe(500);
    } finally {
      if (original !== undefined) process.env.DATABASE_URL = original;
    }
  });

  it("serves a text/calendar attachment named 13-wishes.ics (store stubbed)", async () => {
    // Stub the store so the route's liveness check passes without a
    // database: the auth + headers contract is what's under test here.
    // DATABASE_URL is set explicitly — CI provides one, local shells don't.
    const originalDb = process.env.DATABASE_URL;
    process.env.DATABASE_URL = "postgresql://test:test@localhost:5432/test";
    const getParticipant = vi.fn(async () => ({ id: "p-1" }));
    vi.resetModules();
    vi.doMock("@/lib/db/postgres-store", () => ({
      PostgresWishStore: class {
        getParticipant = getParticipant;
        close = vi.fn(async () => {});
      },
    }));
    try {
      const { GET: stubbed } = await import("@/app/api/calendar/route");
      const response = await stubbed(
        requestWith(
          `https://wishes.olivejuice.digital/api/calendar?token=${encodeURIComponent(VALID_TOKEN)}`,
        ),
      );
      expect(response.status).toBe(200);
      expect(response.headers.get("Content-Type")).toBe(
        "text/calendar; charset=utf-8",
      );
      expect(response.headers.get("Content-Disposition")).toBe(
        'attachment; filename="13-wishes.ics"',
      );
      const body = await response.text();
      expect(body).toContain("BEGIN:VCALENDAR");
      expect(getParticipant).toHaveBeenCalledWith(
        "0f7d2c5e-1111-4222-8333-444455556666",
      );
    } finally {
      if (originalDb === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = originalDb;
    }
  });

  it("accepts the session cookie in place of a token", async () => {
    // The jar screens' link carries no token; the route falls back to the
    // device's session cookie. A live participant on that session proves
    // the claim carried: the download answers with the same headers.
    const getParticipant = vi.fn(async () => ({ id: "p-session" }));
    vi.resetModules();
    vi.doMock("@/lib/auth/session", async (importOriginal) => {
      const actual = await importOriginal<{
        verifySessionToken: (token: string | undefined | null) => unknown;
        SESSION_COOKIE: string;
      }>();
      return {
        ...actual,
        verifySessionToken: (token: string | undefined | null) =>
          token === "cookie-value" ? { participantId: "p-session" } : null,
      };
    });
    vi.doMock("@/lib/db/postgres-store", () => ({
      PostgresWishStore: class {
        getParticipant = getParticipant;
        close = vi.fn(async () => {});
      },
    }));
    const originalDb = process.env.DATABASE_URL;
    process.env.DATABASE_URL = "postgresql://test:test@localhost:5432/test";
    try {
      const { GET: stubbed } = await import("@/app/api/calendar/route");
      const response = await stubbed(
        requestWith("https://wishes.olivejuice.digital/api/calendar", {
          cookie: "wishes13_session=cookie-value",
        }),
      );
      expect(response.status).toBe(200);
      expect(getParticipant).toHaveBeenCalledWith("p-session");
      expect(await response.text()).toContain("BEGIN:VCALENDAR");
    } finally {
      if (originalDb === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = originalDb;
    }
  });
});
