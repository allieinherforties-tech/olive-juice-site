import { describe, expect, it } from "vitest";
import { decryptWishContent, encryptWishContent } from "@/lib/db/encryption";

describe("wish content encryption", () => {
  it("round-trips plaintext", () => {
    const wish = "For once, the snow to stay past New Year's.";
    expect(decryptWishContent(encryptWishContent(wish))).toBe(wish);
  });

  it("never produces the same ciphertext twice (random IV)", () => {
    expect(encryptWishContent("same text")).not.toBe(
      encryptWishContent("same text"),
    );
  });

  it("detects tampering via the GCM auth tag", () => {
    const blob = Buffer.from(encryptWishContent("do not alter me"), "base64");
    blob[blob.length - 1] ^= 0xff; // flip one bit in the ciphertext tail
    const tampered = blob.toString("base64");
    expect(() => decryptWishContent(tampered)).toThrow();
  });
});
