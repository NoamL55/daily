import { promises as fs } from "node:fs";
import path from "node:path";

/** Prépare un dossier de données de test : l'exemple de démonstration daté d'aujourd'hui et d'hier. */
export default async function globalSetup() {
  const root = process.env.E2E_DATA_DIR || path.join(__dirname, ".data");
  await fs.rm(root, { recursive: true, force: true });
  await fs.mkdir(path.join(root, "briefings"), { recursive: true });
  const example = JSON.parse(await fs.readFile(path.join(__dirname, "..", "..", "examples", "briefing.example.json"), "utf8"));
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());
  const yesterday = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date(Date.now() - 86400000));
  const now = new Date().toISOString();
  for (const date of [today, yesterday]) {
    const briefing = { ...example, date, generatedAt: now, updatedAt: now, greeting: date === today ? "Bonjour, édition de test" : "Édition de la veille" };
    await fs.writeFile(path.join(root, "briefings", `${date}.json`), JSON.stringify(briefing, null, 2), "utf8");
  }
  // Bases d'innovations de démonstration (les vraies bases du dépôt restent vides tant que rien n'est découvert).
  await fs.mkdir(path.join(root, "innovations"), { recursive: true });
  for (const project of ["dars", "le-dernier-soleil"]) {
    const source = path.join(__dirname, "..", "..", "examples", `innovations.${project}.example.json`);
    await fs.copyFile(source, path.join(root, "innovations", `${project}.json`));
  }
  process.env.E2E_TODAY = today;
  process.env.E2E_YESTERDAY = yesterday;
}
