import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  scryptSync,
} from "node:crypto";

/**
 * App-level at-rest encryption for wish content (spec D2 decision).
 *
 * Why not pgcrypto: pgcrypto would carry the plaintext and the key through
 * SQL strings and server logs, and the key would live in the database
 * connection's reach. App-level AES-256-GCM keeps both on the Node side —
 * the database stores only opaque base64 ciphertext — and GCM's auth tag
 * makes tampering with a stored ciphertext detectable.
 *
 * The key comes from WISH_ENCRYPTION_KEY (any string of 32+ chars); it is
 * stretched to 32 bytes with scrypt per-process. Secrets arrive via the
 * environment (Obvious secrets) and are never committed.
 */

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;
const KEY_BYTES = 32;

let cachedKey: Buffer | null = null;

function encryptionKey(): Buffer {
  if (cachedKey) return cachedKey;
  const secret = process.env.WISH_ENCRYPTION_KEY;
  if (!secret || secret.length < 32) {
    throw new Error(
      "WISH_ENCRYPTION_KEY must be set to at least 32 characters (Obvious secret, never committed)",
    );
  }
  cachedKey = scryptSync(secret, "13-wishes-wish-content", KEY_BYTES);
  return cachedKey;
}

/** Encrypt plaintext to a single base64 blob: iv ‖ auth tag ‖ ciphertext. */
export function encryptWishContent(plaintext: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, encryptionKey(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString(
    "base64",
  );
}

/** Decrypt a blob produced by encryptWishContent. Throws on tamper. */
export function decryptWishContent(blob: string): string {
  const raw = Buffer.from(blob, "base64");
  const iv = raw.subarray(0, IV_BYTES);
  const authTag = raw.subarray(IV_BYTES, IV_BYTES + AUTH_TAG_BYTES);
  const ciphertext = raw.subarray(IV_BYTES + AUTH_TAG_BYTES);
  const decipher = createDecipheriv(ALGORITHM, encryptionKey(), iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]).toString("utf8");
}
