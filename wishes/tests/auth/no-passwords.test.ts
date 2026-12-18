import { execSync } from "node:child_process";
import { describe, expect, it } from "vitest";

/**
 * Zero-passwords sweep (spec D3): no credential fields anywhere in the
 * wishes app — no password inputs, no password/secret columns, no OAuth
 * surfaces. Email links are the only key.
 */

const SRC = "src";

// Field names that would indicate a credential path. Comment mentions are
// fine; code that renders or stores one is not.
const FORBIDDEN_PATTERNS: Array<[string, RegExp]> = [
  ['type="password"', /type=["'`]password["'`]/],
  ["name=password field", /name=["'`]password["'`]/],
  ["password column", /column\s+password|add\s+column\s+password/i],
  ["password_hash column", /password_hash/i],
  ["oauth provider wiring", /providers?\s*:\s*\[|signInWith(OAuth|Password|Otp)\b/],
  ["autocomplete=password", /autoComplete=["'`]current-password["'`]|autocomplete=["'`]current-password["'`]/i],
];

function tsFiles(): string[] {
  const out = execSync(`find ${SRC} -type f \\( -name '*.ts' -o -name '*.tsx' \\)`, {
    cwd: new URL("../..", import.meta.url).pathname,
    encoding: "utf8",
  });
  return out.trim().split("\n").filter(Boolean);
}

describe("zero credentials anywhere", () => {
  it("renders no password or OAuth fields in any surface", () => {
    const violations: string[] = [];
    for (const file of tsFiles()) {
      const content = execSync(`cat ${file}`, {
        cwd: new URL("../..", import.meta.url).pathname,
        encoding: "utf8",
      });
      for (const [label, pattern] of FORBIDDEN_PATTERNS) {
        if (pattern.test(content)) {
          violations.push(`${file}: ${label}`);
        }
      }
    }
    expect(violations, violations.join(" | ")).toEqual([]);
  });

  it("keeps the auth surface email-only (no credential columns in migrations)", () => {
    const migrations = execSync("cat supabase/migrations/*.sql", {
      cwd: new URL("../..", import.meta.url).pathname,
      encoding: "utf8",
    });
    // The auth shim creates Supabase-equivalent roles with `password null`
    // (no actual credential) — allowed. A stored password column is not.
    const withoutRolePassword = migrations.replace(
      /password\s+null/gi,
      "",
    );
    expect(withoutRolePassword).not.toMatch(/password/i);
    expect(withoutRolePassword).not.toMatch(/provider/i);
  });
});
