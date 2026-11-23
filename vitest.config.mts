import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL(".", import.meta.url)),
      // The real package throws outside a React Server Components build.
      "server-only": fileURLToPath(new URL("./tests/support/empty.ts", import.meta.url)),
    },
  },
  oxc: { jsx: { runtime: "automatic" } },
  test: {
    // Logic and server tests run in node; component tests opt into jsdom with a docblock.
    include: ["tests/**/*.test.{ts,tsx}"],
    environment: "node",
    setupFiles: ["tests/support/setup.ts"],
    // Integration tests start a real mongod in memory.
    testTimeout: 30_000,
    hookTimeout: 120_000,
    coverage: {
      provider: "v8",
      reporter: ["text-summary", "text", "html", "json-summary"],
      include: ["lib/**/*.ts", "components/**/*.tsx", "app/api/**/*.ts", "app/console/**/route.ts"],
      exclude: ["**/*.d.ts"],
      thresholds: {
        // Pure console logic and the server layer carry the rules, so they are held to a high bar.
        "lib/console/**": { lines: 95, statements: 95, functions: 90, branches: 85 },
        "lib/server/**": { lines: 90, statements: 90, functions: 90, branches: 70 },
        "lib/*.ts": { lines: 85, statements: 85, functions: 85, branches: 80 },
      },
    },
  },
});
