import { randomBytes, scryptSync } from "node:crypto";
import path from "node:path";
import { defineConfig } from "@playwright/test";

/**
 * Notifications de bout en bout : vraie boucle durable, base Postgres embarquée et temporaire, aucune donnée réelle.
 * npx playwright test -c playwright.notifications.config.ts (après npx next build)
 */
const PORT = 3219;
const password = process.env.E2E_PASSWORD || randomBytes(12).toString("base64url");
process.env.E2E_PASSWORD = password;
const salt = randomBytes(16);
const run = (process.env.E2E_RUN ??= randomBytes(4).toString("hex"));
const DATA = path.join(__dirname, "tests", "e2e", ".data");

export default defineConfig({
  testDir: "tests/e2e-notifications",
  outputDir: "test-results/notifications",
  timeout: 200_000,
  workers: 1,
  reporter: [["list"]],
  globalSetup: "./tests/e2e/global-setup.ts",
  use: { baseURL: `http://localhost:${PORT}`, headless: true, locale: "fr-FR", timezoneId: "Europe/Paris", trace: "retain-on-failure" },
  webServer: {
    command: `npx next start -p ${PORT} -H localhost`,
    url: `http://localhost:${PORT}/api/v1/health`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      DAILY_PASSWORD_HASH: `scrypt.16384.${salt.toString("base64url")}.${scryptSync(password.normalize("NFKC"), salt, 64, { N: 16384, r: 8, p: 1 }).toString("base64url")}`,
      DAILY_SESSION_SECRET: randomBytes(48).toString("base64url"),
      DAILY_ENCRYPTION_KEY: randomBytes(32).toString("base64"),
      DAILY_DATA_DIR: DATA,
      DAILY_DISABLE_LIVE: "1",
      DAILY_GITHUB_REPO: "",
      DAILY_GITHUB_TOKEN: "",
      DATABASE_URL: "",
      POSTGRES_URL: "",
      DAILY_E2E: "1",
      DAILY_LOCAL_DB: path.join(DATA, `db-${run}`),
      DAILY_LOCAL_SCHEDULER: "1",
      WORKFLOW_TARGET_WORLD: "local",
      WORKFLOW_LOCAL_DATA_DIR: path.join(DATA, `boucle-${run}`),
      PORT: String(PORT),
    },
  },
});
