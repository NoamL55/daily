import os from "node:os";
import path from "node:path";
import { chromium, expect, test, type BrowserContext, type Page } from "@playwright/test";
import { findOverlaps, login } from "../e2e/helpers";

/** Chrome réel sans fenêtre, profil jetable : les abonnements push n'existent pas en navigation privée. */
let context: BrowserContext;
let page: Page;
const call = (path: string, method: string, body?: unknown) =>
  page.evaluate(async ([p, m, b]) => {
    const r = await fetch(`/api/v1${p}`, { method: m as string, headers: { "Content-Type": "application/json" }, body: b ? JSON.stringify(b) : undefined });
    return { status: r.status, data: await r.json() };
  }, [path, method, body] as const);

test.describe.configure({ mode: "serial" });
test.beforeAll(async ({ baseURL }) => {
  context = await chromium.launchPersistentContext(path.join(os.tmpdir(), `daily-notif-${Date.now()}`), { channel: "chrome", headless: true, baseURL, locale: "fr-FR", timezoneId: "Europe/Paris", viewport: { width: 430, height: 932 } });
  await context.grantPermissions(["notifications"], { origin: baseURL });
  page = await context.newPage();
  // Première page de cette suite : la base temporaire est créée à ce moment-là.
  await login(page, 30_000);
  // Les essais tournent à toute heure : ni silence ni Chabbat, ni annonce du lendemain (envoyée le soir), et aucune source externe.
  const prefs = { quiet: { enabled: false }, shabbat: { enabled: false }, categories: { psg: false, github: false, myges: false, trajet: false } };
  expect((await call("/notifications/prefs", "PUT", prefs)).status).toBe(200);
});
test.afterAll(async () => context.close());

test("un rappel arrive à l'heure par la boucle durable, déplacement compris", async () => {
  const minute = (n: number) => new Date(Date.now() + n * 60_000).toISOString();
  await page.waitForTimeout(3000);
  const made = await call("/planner", "POST", { kind: "personal-project", title: "Rappel fictif", dueAt: minute(300), reminders: [{ minutesBefore: 0 }] });
  expect(made.status).toBe(201);
  const due = new Date(Date.now() + 25_000).toISOString();
  expect((await call(`/planner/${made.data.id}`, "PATCH", { dueAt: due })).status).toBe(200);
  let found: { createdAt: string } | undefined;
  await expect.poll(async () => (found = (await call("/notifications", "GET")).data.notifications.find((n: { title: string }) => n.title === "Rappel fictif")), { timeout: 90_000, intervals: [1000] }).toBeTruthy();
  const delay = (Date.parse(found!.createdAt) - Date.parse(due)) / 1000;
  console.log(`retard du planificateur local : ${delay.toFixed(1)} s`);
  expect(delay).toBeGreaterThanOrEqual(0);
  expect(delay).toBeLessThan(30);
  expect((await call("/notifications", "GET")).data.notifications.filter((n: { title: string }) => n.title === "Rappel fictif")).toHaveLength(1);
});

test("cloche, centre et réglages : lisibles sur iPhone et ordinateur", async () => {
  for (const [w, h] of [[375, 812], [430, 932], [1440, 900]]) {
    await page.setViewportSize({ width: w, height: h });
    for (const p of ["/notifications", "/reglages/notifications"]) {
      await page.goto(p);
      await page.waitForTimeout(1200);
      await page.screenshot({ path: path.join(__dirname, "..", "e2e", ".screenshots", `notif-${p.split("/")[1]}-${w}.png`), fullPage: true });
      expect(await findOverlaps(page), `${p} en ${w}`).toEqual([]);
    }
  }
  // La cloche ouvre une fenêtre par-dessus la page en cours, sans changer de page.
  await page.goto("/meteo");
  await page.getByRole("button", { name: /Notifications, 1 non lue/ }).first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/meteo");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.goto("/notifications");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Tout marquer lu" }).click();
  await expect(page.getByText("Tout est lu")).toBeVisible();
  await page.getByRole("button", { name: /Supprimer « Rappel fictif »/ }).click();
  await expect(page.getByText("Aucune notification")).toBeVisible();
});

test("vraie notification reçue par Chrome, DAILY fermé", async () => {
  await page.goto("/reglages/notifications");
  await page.getByRole("button", { name: "Activer sur cet appareil" }).click();
  await expect(page.getByRole("button", { name: "Envoyer un test", exact: true })).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Envoyer un test", exact: true }).click();
  await expect(page.getByText(/Reçue par l'appareil/)).toBeVisible({ timeout: 45_000 });
  await page.getByRole("button", { name: "Test dans 1 minute" }).click();
  await expect(page.getByText(/Prévue/)).toBeVisible();
  await page.goto("about:blank");
  await page.waitForTimeout(80_000);
  await page.goto("/meteo");
  const list = (await call("/notifications", "GET")).data.notifications as Array<{ title: string; delivery: { sent: number; received: number } }>;
  expect(list.map((n) => n.delivery)).toEqual([expect.objectContaining({ sent: 1, received: 1 }), expect.objectContaining({ sent: 1, received: 1 })]);
  await page.goto("/reglages/notifications");
  // Attendre la vraie page : pendant l'envoi, Next.js y garde un instant une copie masquée.
  await expect(page.getByText(/médiane/)).toHaveCount(1);
  console.log(await page.getByText(/médiane/).innerText());
  // Déconnexion : l'appareil n'est plus enregistré.
  await call("/../auth/logout", "POST");
  await login(page);
  expect((await call("/notifications/devices", "GET")).data.devices).toEqual([]);
});
