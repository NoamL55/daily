import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@": path.join(root, "src"),
      "server-only": path.join(root, "tests", "stubs", "server-only.ts"),
    },
  },
  test: {
    // Le Postgres embarqué met parfois plus de 10 s à démarrer quand toutes les suites tournent ensemble.
    hookTimeout: 40_000,
    environment: "node",
    include: ["tests/unit/**/*.test.ts"],
    testTimeout: 20_000,
  },
});
