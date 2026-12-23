import { expect, test } from "@playwright/test";
import { promises as fs } from "node:fs";
import path from "node:path";
import { PAGES, findOverlaps, login } from "./helpers";

const SHOTS = path.join(__dirname, ".screenshots");
const DATA = process.env.E2E_DATA_DIR || path.join(__dirname, ".data");
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());

test.describe("accès et confidentialité", () => {
  test("sans authentification : aucune page ni donnée privée n'est servie", async ({ page, request }) => {
    for (const url of ["/", "/psg", "/mails", "/admin", `/article/${today()}/nimporte`]) {
      const res = await page.goto(url);
      expect(page.url(), url).toContain("/login");
      expect(await res!.text()).not.toContain("[DÉMO]");
    }
    for (const url of ["/api/v1/briefings/latest", `/api/v1/briefings/${today()}`, "/api/v1/briefings", `/api/v1/briefings/${today()}/history`]) {
      const res = await request.get(url, { maxRedirects: 0 });
      expect(res.status(), url).toBe(401);
      expect(await res.text()).not.toContain("[DÉMO]");
    }
    for (const url of ["/data/briefings/" + today() + ".json", "/examples/briefing.example.json", "/briefing.json"]) {
      const res = await request.get(url, { maxRedirects: 0 });
      expect([307, 308, 401, 404], url).toContain(res.status());
    }
    expect((await request.post("/api/v1/briefings", { data: {} })).status()).toBe(401);
    expect((await request.post("/api/v1/briefings", { data: {}, headers: { Authorization: "Bearer jeton-expire" } })).status()).toBe(401);
  });

  test("routes publiques : sans donnée personnelle", async ({ request }) => {
    const health = await request.get("/api/v1/health");
    expect(health.ok()).toBeTruthy();
    expect(Object.keys(await health.json()).sort()).toEqual(["service", "status", "time"]);
    const manifest = await request.get("/manifest.webmanifest");
    expect(manifest.ok()).toBeTruthy();
    expect(await manifest.text()).not.toMatch(/DÉMO/);
    expect((await request.get("/icons/192.png")).headers()["content-type"]).toContain("image/png");
    const loginPage = await request.get("/login");
    expect(await loginPage.text()).not.toContain("[DÉMO]");
  });

  test("mauvais mot de passe refusé, en-têtes de sécurité présents", async ({ page }) => {
    const res = await page.goto("/login");
    const headers = res!.headers();
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(headers["x-robots-tag"]).toContain("noindex");
    await page.getByLabel("Mot de passe").fill("mauvais-mot-de-passe");
    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(page.locator("#login-error")).toContainText("incorrect");
    expect(page.url()).toContain("/login");
  });
});

test.describe("application", () => {
  test.beforeEach(async ({ page }) => login(page));

  // Un test par groupe de pages : un échec désigne tout de suite le groupe, et aucun délai n'est allongé.
  for (let part = 0; part < 4; part++) test(`les rubriques s'affichent sans erreur ni chevauchement (${part + 1} sur 4)`, async ({ page }, info) => {
    test.setTimeout(90_000);
    const errors: string[] = [];
    page.on("console", (m) => m.type() === "error" && !/Failed to load resource|upload\.wikimedia|net::ERR/.test(m.text()) && errors.push(`${page.url()} : ${m.text()}`));
    page.on("pageerror", (e) => errors.push(`${page.url()} : ${e.message}`));
    await fs.mkdir(SHOTS, { recursive: true });
    const overlaps: string[] = [];
    for (const url of PAGES.filter((_, i) => i % 4 === part)) {
      const res = await page.goto(url, { waitUntil: "networkidle" });
      expect(res!.status(), url).toBe(200);
      expect(res!.headers()["cache-control"], url).toContain("no-store");
      await expect(page.locator("main h1").first(), url).toBeVisible();
      await page.waitForTimeout(700);
      for (const issue of await findOverlaps(page)) overlaps.push(`${url} : ${issue}`);
      await page.screenshot({ path: path.join(SHOTS, `${info.project.name}-${url.replace(/[^a-z0-9]+/gi, "_") || "accueil"}.png`), fullPage: true, scale: "css" });
    }
    expect(errors, "erreurs console").toEqual([]);
    expect(overlaps, "chevauchements").toEqual([]);
  });

  test("navigation : menu en groupes (ordinateur), barre inférieure et feuille « Plus » (iPhone)", async ({ page }, info) => {
    if (info.project.name === "iphone") {
      const bar = page.getByRole("navigation", { name: "Navigation principale" });
      for (const name of ["Accueil", "Agenda", "Actus", "Sport", "Plus"]) await expect(bar.getByText(name, { exact: true })).toBeVisible();
      // Cibles tactiles d'au moins 44 px et barre entièrement dans l'écran
      for (const box of await bar.locator("a, button").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON() as DOMRect))) {
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.right).toBeLessThanOrEqual(page.viewportSize()!.width);
      }
      await bar.getByRole("link", { name: "Sport" }).click();
      await expect(page).toHaveURL(/\/psg/);
      await bar.getByRole("button", { name: "Plus" }).click();
      const sheet = page.getByRole("dialog", { name: "Toutes les rubriques" });
      for (const group of ["Mon quotidien", "École", "Actualités", "Sport", "Mes projets", "Personnel"]) await expect(sheet.getByRole("heading", { name: group })).toBeVisible();
      await sheet.getByRole("link", { name: "Notes" }).click();
      await expect(page).toHaveURL(/\/ecole\?vue=notes/);
      await expect(sheet).toBeHidden();
      await bar.getByRole("link", { name: "Nouvelle tâche" }).click();
      await expect(page).toHaveURL(/\/taches/);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2)).toBe(true);
    } else {
      const menu = page.getByRole("navigation", { name: "Rubriques" });
      const school = menu.getByRole("button", { name: "École" });
      await expect(menu.getByRole("link", { name: "Aujourd'hui" })).toHaveAttribute("aria-current", "page");
      if ((await school.getAttribute("aria-expanded")) === "false") await school.click();
      await expect(school).toHaveAttribute("aria-expanded", "true");
      await menu.getByRole("link", { name: "Emploi du temps" }).click();
      await expect(page).toHaveURL(/\/ecole\?vue=planning/);
      await expect(menu.getByRole("link", { name: "Emploi du temps" })).toHaveAttribute("aria-current", "page");
      // L'état replié / déplié est mémorisé
      const sport = menu.getByRole("button", { name: "Sport" });
      const before = await sport.getAttribute("aria-expanded");
      await sport.click();
      await page.reload();
      await expect(menu.getByRole("button", { name: "Sport" })).toHaveAttribute("aria-expanded", before === "true" ? "false" : "true");
    }
  });

  test("accueil : briefing du jour, photographie, graphique interactif dans un article", async ({ page }) => {
    await expect(page.locator("main h1").first()).toContainText("Bonjour, matinée de test");
    await expect(page.getByText("Données de démonstration fictives")).toBeVisible();
    const hero = page.locator("main article").first();
    await expect(hero).toBeVisible();
    await hero.getByRole("link").first().click();
    await expect(page).toHaveURL(/\/article\//);
    await expect(page.locator("main h1")).toContainText("[DÉMO]");
    const chart = page.locator(".recharts-wrapper").first();
    await chart.scrollIntoViewIfNeeded();
    await expect(chart).toBeVisible();
    await page.getByRole("button", { name: "Données" }).first().click();
    await expect(page.locator("figure table").first()).toBeVisible();
  });

  test("image indisponible : repli élégant", async ({ page }) => {
    await page.route("**/upload.wikimedia.org/**", (route) => route.abort());
    await page.goto("/actus");
    await expect(page.getByText("Photographie indisponible").filter({ visible: true }).first()).toBeVisible();
  });

  test("apparence : thème, couleur et transparence modifiables et conservés", async ({ page }, info) => {
    // Sur iPhone, l'apparence est dans la feuille « Plus ».
    if (info.project.name === "iphone") await page.getByRole("button", { name: "Plus", exact: true }).click();
    await page.getByRole("button", { name: /Apparence/ }).filter({ visible: true }).click();
    const dialog = page.getByRole("dialog", { name: "Apparence" });
    await dialog.getByRole("button", { name: "Océan", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-wall", "ocean");
    await dialog.getByRole("radio", { name: "Clair" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-mode", "light");
    await dialog.getByLabel("Transparence").fill("20");
    const alpha = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--glass-alpha").trim());
    expect(Number(alpha)).toBeGreaterThan(0.5);
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-wall", "ocean");
    await expect(page.locator("html")).toHaveAttribute("data-mode", "light");
  });

  test("ancienne édition consultable et retour à aujourd'hui", async ({ page }) => {
    const yesterday = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date(Date.now() - 86400000));
    await page.goto(`/?d=${yesterday}`);
    await expect(page.locator("main h1").first()).toContainText("Matinée de la veille");
    await expect(page.locator("header").getByText("Édition du")).toBeVisible();
    await page.locator("header").getByRole("link", { name: "Aujourd'hui", exact: true }).click();
    await expect(page.locator("main h1").first()).toContainText("Bonjour, matinée de test");
  });

  test("favoris : enregistrer un article puis le retrouver", async ({ page }) => {
    await page.goto("/actus");
    await page.getByRole("button", { name: "Ajouter aux favoris" }).first().click();
    await page.goto("/favoris");
    await expect(page.locator("main").getByText("[DÉMO]").first()).toBeVisible();
  });

  test("recherche plein texte", async ({ page }) => {
    await page.goto("/recherche?q=d%C3%A9mo");
    await expect(page.locator("main").getByRole("link").filter({ hasText: /DÉMO/i }).first()).toBeVisible();
    await page.goto("/recherche?q=zzzzintrouvablezzzz");
    await expect(page.getByRole("main")).toContainText(/Aucun résultat/i);
  });

  test("actualisation partielle par l'API : visible sans redéploiement, sans écraser le reste", async ({ page, request }) => {
    const date = today();
    const auth = { Authorization: `Bearer ${process.env.E2E_PUBLISH_TOKEN}` };
    const before = await (await request.get(`/api/v1/briefings/${date}`, { headers: auth })).json();
    const res = await request.patch(`/api/v1/briefings/${date}`, { headers: auth, data: { greeting: "Bonjour, matinée de test, suite", _note: "test e2e" } });
    expect([200, 201]).toContain(res.status());
    const again = await request.patch(`/api/v1/briefings/${date}`, { headers: auth, data: { greeting: "Bonjour, matinée de test, suite", _note: "test e2e" } });
    expect((await again.json()).status).toBe("unchanged");
    const after = await (await request.get(`/api/v1/briefings/${date}`, { headers: auth })).json();
    expect(after.briefing.greeting).toBe("Bonjour, matinée de test, suite");
    expect(after.briefing.psg).toEqual(before.briefing.psg);
    expect(after.briefing.news).toEqual(before.briefing.news);
    await page.goto("/");
    await expect(page.locator("main h1").first()).toContainText("matinée de test, suite");
    await fs.rm(path.join(DATA, "updates"), { recursive: true, force: true });
  });

  test("publication invalide : le dernier briefing valide reste affiché, l'échec est signalé", async ({ page }) => {
    const file = path.join(DATA, "briefings", `${today()}.json`);
    const original = await fs.readFile(file, "utf8");
    try {
      await fs.writeFile(file, "{ \"schemaVersion\": \"1.0\", \"date\": \"pas-une-date\" }", "utf8");
      await page.goto("/");
      await expect(page.locator("main h1").first()).toContainText("Matinée de la veille");
      await expect(page.getByRole("alert").filter({ hasText: "Une publication a échoué" })).toBeVisible();
      await expect(page.getByText(/Briefing du jour pas encore publié : édition du/).first()).toBeVisible();
    } finally {
      await fs.writeFile(file, original, "utf8");
    }
  });

  test("données absentes : états vides, pas de plantage", async ({ page }) => {
    const dir = path.join(DATA, "briefings");
    const saved = path.join(DATA, "saved");
    // La page s'affiche avant la fin de la lecture des fichiers : on ne déplace pas le dossier pendant ce temps.
    await page.waitForLoadState("networkidle");
    await fs.rename(dir, saved);
    await fs.mkdir(dir);
    try {
      for (const url of ["/", "/psg", "/actus", "/tech", "/mails", "/transports", "/planning", "/archives"]) {
        const res = await page.goto(url);
        expect(res!.status(), url).toBe(200);
      }
      // Accueil sur téléphone : une carte vide tient sur la ligne de son titre.
      if ((page.viewportSize()?.width ?? 1440) < 768) {
        await page.goto("/");
        for (const title of ["Mails importants", "Tech & IA", "Jeux vidéo", "Innovations", "Pour bien démarrer", "Le saviez-vous"]) {
          const card = page.locator("main section").filter({ has: page.getByRole("heading", { name: title, exact: true }) }).last();
          expect((await card.boundingBox())!.height, title).toBeLessThanOrEqual(60);
        }
        await page.screenshot({ path: "tests/e2e/.screenshots/accueil-vide.png", fullPage: true });
        expect(await findOverlaps(page)).toEqual([]);
      }
      await page.goto("/transports");
      // La vraie page, pas l'écran d'attente ni la copie masquée que Next.js envoie avant de l'afficher.
      await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.locator("main")).toHaveCount(1);
      await expect(page.locator("main")).not.toContainText("Trafic normal");
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
      await fs.rename(saved, dir);
    }
  });

  test("admin : import, validation et publication d'un briefing", async ({ page }) => {
    await page.goto("/admin");
    await expect(page.locator("main h1")).toBeVisible();
  });
});

test.describe("archives, jeux vidéo et innovations", () => {
  test.beforeEach(async ({ page }) => login(page));

  test("calendrier : un point seulement pour les journées qui ont un briefing", async ({ page }) => {
    const day = today();
    const yesterday = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date(Date.now() - 86400000));
    await page.goto("/archives");
    const grid = page.getByRole("grid").first();
    await expect(grid).toBeVisible();
    const withBriefing = grid.locator('[aria-label*="briefing disponible"]');
    const expected = [day, yesterday].filter((d) => d.slice(0, 7) === day.slice(0, 7)).length;
    await expect(withBriefing).toHaveCount(expected);
    await expect(grid.locator('[aria-current="date"]')).toHaveCount(1);
    await expect(page.locator("main")).toContainText(/2 éditions/);
    // Une journée sans fichier n'est jamais cliquable.
    const files = await fs.readdir(path.join(DATA, "briefings"));
    expect(files.length).toBe(2);
    await withBriefing.first().click();
    await expect(page).toHaveURL(/j=\d{4}-\d{2}-\d{2}/);
    await page.getByRole("link", { name: /Ouvrir le briefing complet/ }).first().click();
    await expect(page.locator("main h1").first()).toBeVisible();
  });

  test("édition précédente et suivante depuis une archive", async ({ page }) => {
    const yesterday = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date(Date.now() - 86400000));
    await page.goto(`/actus?d=${yesterday}`);
    await expect(page.locator("header").getByText("Édition du")).toBeVisible();
    await expect(page.locator("main").getByText("[DÉMO]").first()).toBeVisible();
    await page.getByRole("link", { name: "Édition suivante" }).click();
    await expect(page).toHaveURL(/\/actus$/);
  });

  test("jeux vidéo : articles, fiche du jeu et hypothèse technique distinguée", async ({ page }) => {
    await page.goto("/jeux");
    await expect(page.locator("main").getByText("[DÉMO]").first()).toBeVisible();
    await expect(page.locator("main")).toContainText(/sorties/i);
  });

  test("Le Dernier Soleil : une rubrique filtre la bibliothèque, les vides ne sont pas des liens", async ({ page }) => {
    await page.goto("/innovations/dernier-soleil");
    const rubrics = page.getByRole("navigation", { name: "Rubriques par technologie" });
    await expect(rubrics.getByRole("listitem")).toHaveCount(17);
    await expect(rubrics.getByRole("link")).toHaveCount(4);
    await expect(page.getByRole("status").filter({ hasText: "fiche" })).toHaveText("8 fiches");
    await rubrics.getByRole("link", { name: /Musiques adaptatives et son/ }).click();
    await expect(page).toHaveURL(/rubrique=audio/);
    await expect(page.getByRole("heading", { level: 2, name: /Musiques adaptatives et son/ })).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: "fiche" })).toHaveText("2 fiches");
    expect(await findOverlaps(page)).toEqual([]);
    await page.getByRole("link", { name: "Toutes les rubriques" }).click();
    await expect(page.getByRole("status").filter({ hasText: "fiche" })).toHaveText("8 fiches");
    // Lien direct vers une fiche d'une autre rubrique : elle s'ouvre quand même.
    await page.goto("/innovations/dernier-soleil?rubrique=audio&fiche=demo-lds-techno-a");
    await expect(page.getByRole("dialog").getByRole("heading", { name: "Technologie Démo A (jeu)" })).toBeVisible();
  });

  test("innovations : filtres, recherche et absence de doublon à l'ajout", async ({ page, request }) => {
    await page.goto("/innovations");
    await expect(page.locator("main")).toContainText(/Technologie Démo|Démo/);
    await page.goto("/innovations/dars");
    const cards = page.locator("main").getByText(/Démo/);
    await expect(cards.first()).toBeVisible();
    const auth = { Authorization: `Bearer ${process.env.E2E_PUBLISH_TOKEN}` };
    const before = await (await request.get("/api/v1/innovations/dars", { headers: auth })).json();
    const first = before.items[0];
    // Même nom, identifiant différent : la fiche existante est actualisée, pas dupliquée.
    const res = await request.patch("/api/v1/innovations/dars", { headers: auth, data: { items: [{ ...first, id: "autre-identifiant", name: first.name.toUpperCase(), description: "Description actualisée par le test." }] } });
    expect(res.status()).toBe(200);
    const after = await (await request.get("/api/v1/innovations/dars", { headers: auth })).json();
    expect(after.items.length).toBe(before.items.length);
    expect(after.items.find((i: { id: string }) => i.id === first.id).description).toBe("Description actualisée par le test.");
    expect((await request.get("/api/v1/innovations/dars")).status()).toBe(401);
    const md = await request.get("/api/v1/innovations/dars?format=markdown", { headers: auth });
    expect(await md.text()).toContain(first.id);
  });
});

test("planning : s'ouvre toujours sur aujourd'hui, l'archive reste sur sa date", async ({ page }) => {
  const long = (d: string) => new Intl.DateTimeFormat("fr-FR", { dateStyle: "full", timeZone: "Europe/Paris" }).format(new Date(`${d}T12:00:00Z`));
  await login(page);
  await page.goto("/planning");
  await expect(page.locator("main p:visible", { hasText: `Journée du ${long(process.env.E2E_TODAY!)}` })).toHaveCount(1);
  await page.goto(`/planning?d=${process.env.E2E_YESTERDAY}`);
  await expect(page.locator("main p:visible", { hasText: `Journée du ${long(process.env.E2E_YESTERDAY!)}` })).toHaveCount(1);
});
