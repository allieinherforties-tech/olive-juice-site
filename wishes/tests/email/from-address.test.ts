import { describe, expect, it } from "vitest";
import { EMAIL_FROM } from "@/lib/email/transport";

/**
 * Regression guard for the Dec 20 signup failure: Resend 403s any from
 * address on the apex domain because only the send.olivejuice.digital
 * subdomain is verified. The from-name (deck surface 14) must stay intact.
 */
describe("EMAIL_FROM sender domain", () => {
  it("sends from the Resend-verified subdomain, not the apex", () => {
    const address = EMAIL_FROM.match(/<([^>]+)>/)?.[1];
    expect(address).toBeDefined();
    expect(address).toBe("wishes@send.olivejuice.digital");
  });

  it("keeps the from-name Allie chose", () => {
    const name = EMAIL_FROM.slice(0, EMAIL_FROM.indexOf("<")).trim();
    expect(name).toBe("13 Wishes, a gift from Allie");
  });
});
