import { mkdirSync } from "node:fs";
import path from "node:path";
import base from "./playwright.notifications.config";

/**
 * Voix, résumés de cours, historique et accueil personnalisé, sur une base temporaire remplie de cours fictifs.
 * npx playwright test -c playwright.assistant.config.ts (après npx next build et npm run voice:fetch)
 */
const PORT = 3221;
const DATA = path.join(__dirname, "tests", "e2e", ".data-assistant");
process.env.E2E_DATA_DIR = DATA;
const server = base.webServer as { env: Record<string, string> };
// Hors du dossier de données : celui-ci est vidé après le remplissage de la base.
const DB_ROOT = path.join(__dirname, "tests", "e2e", ".data-base");
mkdirSync(DB_ROOT, { recursive: true });
const DB = path.join(DB_ROOT, process.env.E2E_RUN!);

export default {
  ...base,
  testDir: "tests/e2e-assistant",
  outputDir: "test-results/assistant",
  timeout: 90_000,
  use: { ...base.use, baseURL: `http://localhost:${PORT}` },
  webServer: {
    ...server,
    command: `npx tsx --conditions=react-server tests/e2e-assistant/seed.ts && npx next start -p ${PORT} -H localhost`,
    url: `http://localhost:${PORT}/api/v1/health`,
    env: { ...server.env, DAILY_DATA_DIR: DATA, DAILY_LOCAL_DB: DB, DAILY_LOCAL_SCHEDULER: "0", WORKFLOW_LOCAL_DATA_DIR: path.join(DATA, "boucle"), PORT: String(PORT) },
  },
};
