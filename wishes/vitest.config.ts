import { fileURLToPath } from "url";
import { defineConfig } from "vitest/config";

// Mirrors the `@/*` path alias in tsconfig.json.
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
    environment: "node",
    // The db test files share one local/CI Postgres and each resets it in
    // beforeEach — parallel workers delete each other's rows mid-test (FK
    // violations on timing). Run files sequentially; the suite is seconds.
    fileParallelism: false,
  },
});
