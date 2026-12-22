import { randomBytes, scryptSync } from "node:crypto";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

/**
 * Tests de bout en bout, toujours sans fenêtre (headless).
 * Chaque exécution crée ses propres identifiants de test : rien de réel n'est utilisé.
 */
const PORT = Number(process.env.E2E_PORT || 3217);
const password = process.env.E2E_PASSWORD || randomBytes(12).toString("base64url");
process.env.E2E_PASSWORD = password;
const publishToken = process.env.E2E_PUBLISH_TOKEN || randomBytes(24).toString("base64url");
process.env.E2E_PUBLISH_TOKEN = publishToken;

function hash(pw: string): string {
  const salt = randomBytes(16);
  return `scrypt.16384.${salt.toString("base64url")}.${scryptSync(pw.normalize("NFKC"), salt, 64, { N: 16384, r: 8, p: 1 }).toString("base64url")}`;
}

import { createHash } from "node:crypto";

// E2E_DATA_DIR et E2E_PORT permettent de lancer deux groupes de tests en même temps sans partager de données.
export const DATA_DIR = process.env.E2E_DATA_DIR || path.join(__dirname, "tests", "e2e", ".data");

export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results/app",
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  globalSetup: "./tests/e2e/global-setup.ts",
  use: { baseURL: `http://127.0.0.1:${PORT}`, headless: true, locale: "fr-FR", timezoneId: "Europe/Paris", trace: "retain-on-failure" },
  projects: [
    { name: "ordinateur", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "iphone", use: { ...devices["iPhone 14"], browserName: "chromium", defaultBrowserType: "chromium" } },
  ],
  webServer: {
    command: `npx next start -p ${PORT} -H 127.0.0.1`,
    url: `http://127.0.0.1:${PORT}/api/v1/health`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      DAILY_PASSWORD_HASH: process.env.E2E_PASSWORD_HASH || hash(password),
      DAILY_SESSION_SECRET: randomBytes(48).toString("base64url"),
      DAILY_PUBLISH_TOKEN_SHA256: createHash("sha256").update(publishToken).digest("hex"),
      DAILY_DATA_DIR: DATA_DIR,
      DAILY_GITHUB_REPO: "",
      DAILY_GITHUB_TOKEN: "",
      // Ne jamais toucher la base de production, même si .env.local en contient les accès.
      DATABASE_URL: "",
      POSTGRES_URL: "",
    },
  },
});
