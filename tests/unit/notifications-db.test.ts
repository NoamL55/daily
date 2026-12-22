import { PGlite } from "@electric-sql/pglite";
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { setDatabase } from "@/lib/db/client";
import { deliver, RETRY_MINUTES, route } from "@/lib/notifications/dispatch";
import type { PushPayload, Sender } from "@/lib/notifications/push";
import { claimGeneration, needsRestart, patchScheduler, readScheduler, runAll } from "@/lib/notifications/scheduler";
import { refreshShabbat } from "@/lib/notifications/shabbat";
import { createTest, deliveryOf, emit, listDevices, listNotifications, markRead, markReceived, readSubscription, removeNotifications, saveDevice, savePrefs, setDeviceEnabled, setState, unreadCount } from "@/lib/notifications/store";
import { DEFAULT_PREFS, type Draft, type Prefs } from "@/lib/notifications/types";
import { createItem, deleteItem, updateItem } from "@/lib/planner/repo";
import { minimalBriefing, useTempData as tempData, writeBriefingFile, writeUpdateFile } from "./_helpers";

let pg: PGlite;
let data: ReturnType<typeof tempData>;
const use = () => setDatabase({ query: async (text, params = []) => (await pg.query(text, params as never[])).rows as never });
beforeAll(() => {
  process.env.DAILY_ENCRYPTION_KEY = randomBytes(32).toString("base64");
  pg = new PGlite();
  data = tempData();
});
afterAll(async () => {
  setDatabase(null);
  data.cleanup();
  await pg.close();
});
let writes = 0;
beforeEach(async () => {
  use();
  await emit(draft("init"), DEFAULT_PREFS);
  await pg.exec("DELETE FROM push_deliveries; DELETE FROM notifications; DELETE FROM push_devices; DELETE FROM notif_state; DELETE FROM planner_items");
  writes++;
});

const draft = (key: string, o: Partial<Draft> = {}): Draft => ({ dedupeKey: key, category: "psg", title: `Titre ${key}`, body: "Corps", href: "/psg", ...o });
const sub = (n: string) => ({ endpoint: `https://web.push.apple.com/${n}`, keys: { p256dh: "p".repeat(80), auth: "a".repeat(22) } });
const NOON = new Date("2026-12-22T11:00:00Z");
const plus = (d: Date, min: number) => new Date(d.getTime() + min * 60_000);
const recorder = (outcome: Awaited<ReturnType<Sender>> = { outcome: "sent" }) => {
  const sent: Array<PushPayload & { ttl: number }> = [];
  const send: Sender = async (_, p, ttl) => { sent.push({ ...p, ttl }); return outcome; };
  return { sent, send };
};
const pass = async (now: Date, send: Sender, prefs: Prefs = DEFAULT_PREFS, shabbat: Array<{ start: string; end: string }> = []) => { await route(prefs, shabbat, now); return deliver(prefs, shabbat, now, send, [0, 0]); };
const ageDevices = () => pg.exec("UPDATE push_devices SET created_at = now() - interval '1 hour'");

describe("file d'envoi", () => {
  it("un événement, deux planificateurs simultanés : un seul envoi par appareil", async () => {
    await saveDevice(sub("a"), "A");
    await saveDevice(sub("b"), "B");
    expect(await Promise.all([emit(draft("x"), DEFAULT_PREFS, NOON), emit(draft("x"), DEFAULT_PREFS, NOON)])).toContain(false);
    const r = recorder();
    await Promise.all([pass(NOON, r.send), pass(NOON, r.send)]);
    await pass(plus(NOON, 1), r.send);
    expect(r.sent).toHaveLength(2);
    expect(new Set(r.sent.map((s) => s.device)).size).toBe(2);
    expect((await listNotifications())[0].delivery).toMatchObject({ sent: 2, received: 0 });
  });

  it("échec passager : nouvelles tentatives espacées, puis échec visible", async () => {
    await saveDevice(sub("a"), "A");
    await emit(draft("x"), DEFAULT_PREFS, NOON);
    const bad = recorder({ outcome: "retry", error: "Service push indisponible (503)" });
    let now = NOON;
    await pass(now, bad.send);
    await pass(now, bad.send);
    expect(bad.sent).toHaveLength(1);
    for (const m of RETRY_MINUTES) { now = plus(now, m); await pass(now, bad.send); }
    await pass(plus(now, 600), bad.send, { ...DEFAULT_PREFS, quiet: { ...DEFAULT_PREFS.quiet, enabled: false } });
    expect(bad.sent).toHaveLength(RETRY_MINUTES.length + 1);
    expect((await listNotifications())[0].delivery).toMatchObject({ sent: 0, failed: 1, error: "Service push indisponible (503)" });
  });

  it("abonnement expiré supprimé, appareil désactivé ignoré, refus définitif sans nouvel essai", async () => {
    await saveDevice(sub("a"), "A");
    const b = await saveDevice(sub("b"), "B");
    await setDeviceEnabled(b, false);
    await emit(draft("x"), DEFAULT_PREFS, NOON);
    await ageDevices();
    const gone = recorder({ outcome: "gone", error: "x" });
    await pass(NOON, gone.send);
    expect(gone.sent).toHaveLength(1);
    expect((await listDevices()).map((d) => d.id)).toEqual([b]);
    await setDeviceEnabled(b, true);
    await emit(draft("y"), DEFAULT_PREFS, NOON);
    const no = recorder({ outcome: "failed", error: "Refusé" });
    await pass(NOON, no.send);
    await pass(plus(NOON, 30), no.send);
    expect(no.sent).toHaveLength(1);
  });

  it("appareil activé à l'instant et pas encore reconnu : gardé, réessayé aussitôt, puis plus tard", async () => {
    const a = await saveDevice(sub("a"), "A");
    const id = (await createTest(a, NOON))!;
    let calls = 0;
    const second: Sender = async () => (++calls < 2 ? { outcome: "gone", error: "x" } : { outcome: "sent" });
    await pass(NOON, second);
    expect(calls).toBe(2);
    expect(await deliveryOf(id)).toMatchObject({ state: "sent", error: null });

    const other = (await createTest(a, NOON))!;
    const never = recorder({ outcome: "gone", error: "x" });
    await pass(NOON, never.send);
    expect(never.sent).toHaveLength(3);
    expect(await deliveryOf(other)).toMatchObject({ state: "pending", error: "Appareil pas encore reconnu par le service de notification" });
    // Passé dix minutes, « inconnu » veut bien dire disparu.
    await ageDevices();
    await pass(plus(NOON, 1), never.send);
    expect(await listDevices()).toEqual([]);
  });

  it("heures silencieuses : rien ne part, puis un seul résumé", async () => {
    await saveDevice(sub("a"), "A");
    const night = new Date("2026-12-22T23:30:00Z");
    const r = recorder();
    for (const k of ["1", "2", "3"]) await emit(draft(k), DEFAULT_PREFS, night);
    await emit(draft("vite", { expiresAt: plus(night, 20).toISOString() }), DEFAULT_PREFS, night);
    await pass(night, r.send);
    await pass(plus(night, 60), r.send);
    expect(r.sent).toHaveLength(0);
    expect(await unreadCount()).toBe(4);
    await pass(new Date("2026-12-23T06:00:00Z"), r.send);
    expect(r.sent.map((s) => s.title)).toEqual(["3 notifications t'attendent"]);
  });

  it("Chabbat : même un envoi déjà en file est retenu ; la durée de vie s'arrête à l'allumage", async () => {
    await saveDevice(sub("a"), "A");
    const w = [{ start: "2026-12-25T15:39:00.000Z", end: "2026-12-26T16:45:00.000Z" }];
    const before = new Date("2026-12-25T15:38:00Z");
    await emit(draft("x"), DEFAULT_PREFS, before);
    const bad = recorder({ outcome: "retry", error: "503" });
    await pass(before, bad.send, DEFAULT_PREFS, w);
    expect(bad.sent[0].ttl).toBe(60);
    const r = recorder();
    await pass(new Date("2026-12-25T15:40:00Z"), r.send, DEFAULT_PREFS, w);
    await pass(new Date("2026-12-26T10:00:00Z"), r.send, DEFAULT_PREFS, w);
    expect(r.sent).toHaveLength(0);
  });

  it("contenu discret, catégorie coupée, coupure totale", async () => {
    await saveDevice(sub("a"), "A");
    const r = recorder();
    await emit(draft("n", { category: "myges", title: "Nouvelle note", body: "Matière secrète" }), DEFAULT_PREFS, NOON);
    await pass(NOON, r.send, { ...DEFAULT_PREFS, preview: "generic" });
    expect(JSON.stringify(r.sent)).not.toContain("secrète");
    expect((await listNotifications())[0].body).toBe("Matière secrète");
    expect(await emit(draft("o"), { ...DEFAULT_PREFS, categories: { ...DEFAULT_PREFS.categories, psg: false } })).toBe(false);
    expect(await emit(draft("p"), { ...DEFAULT_PREFS, enabled: false })).toBe(false);
  });
});

describe("centre, appareils et confidentialité", () => {
  it("lu, non lu, supprimé : jamais recréé", async () => {
    await emit(draft("a"), DEFAULT_PREFS); await emit(draft("b"), DEFAULT_PREFS);
    const [first] = await listNotifications();
    await markRead([first.id], true);
    expect(await unreadCount()).toBe(1);
    await markRead([first.id], false);
    expect(await unreadCount()).toBe(2);
    await markRead(null, true);
    expect(await unreadCount()).toBe(0);
    await removeNotifications([first.id]);
    expect(await listNotifications()).toHaveLength(1);
    expect(await emit(draft(first.title.replace("Titre ", "")), DEFAULT_PREFS)).toBe(false);
  });

  it("abonnement chiffré en base, jamais renvoyé par la liste", async () => {
    const id = await saveDevice(sub("secret-endpoint"), "A");
    expect(await saveDevice(sub("secret-endpoint"), "A bis")).toBe(id);
    expect(JSON.stringify((await pg.query("SELECT * FROM push_devices")).rows)).not.toContain("secret-endpoint");
    expect(JSON.stringify(await listDevices(id))).not.toContain("secret-endpoint");
    expect((await readSubscription(id))?.endpoint).toContain("secret-endpoint");
  });

  it("test : seulement l'appareil demandé, à l'heure prévue, réception confirmée par lui seul", async () => {
    const a = await saveDevice(sub("a"), "A");
    await saveDevice(sub("b"), "B");
    const id = (await createTest(a, plus(NOON, 1)))!;
    const r = recorder();
    await pass(NOON, r.send);
    expect(r.sent).toHaveLength(0);
    await pass(plus(NOON, 1), r.send);
    expect(r.sent.map((s) => s.device)).toEqual([a]);
    expect((await deliveryOf(id))?.receivedAt).toBeNull();
    expect(await markReceived(id, "00000000-0000-4000-8000-000000000000")).toBe(false);
    expect(await markReceived(id, a)).toBe(true);
    expect((await deliveryOf(id))?.receivedAt).not.toBeNull();
  });
});

describe("planificateur", () => {
  const run = (now: Date, send: Sender) => runAll(now, { send, only: ["briefing", "reminders"] });

  it("briefing : une alerte par édition valide, aucune pour une actualisation ou une édition invalide", async () => {
    await saveDevice(sub("a"), "A");
    const day = `2027-01-${String(10 + writes).slice(-2)}`;
    const t = new Date(`${day}T08:00:00Z`);
    const r = recorder();
    await run(t, r.send);
    writeBriefingFile(data.dir, day, "{ cassé");
    expect((await run(plus(t, 5), r.send)).errors).toEqual([]);
    expect(r.sent).toHaveLength(0);
    // Une édition refusée ne compte pas comme trouvée : la surveillance rapprochée continue.
    expect((await run(plus(t, 6), r.send)).signature).toBeNull();
    writeBriefingFile(data.dir, day, minimalBriefing(day));
    await run(plus(t, 10), r.send);
    expect(r.sent.map((s) => s.body)).toHaveLength(1);
    writeUpdateFile(data.dir, day, "1200.json", { schemaVersion: "1.0", date: day, updatedAt: `${day}T12:00:00+01:00` });
    writeBriefingFile(data.dir, day, minimalBriefing(day, { updatedAt: `${day}T13:00:00+01:00` }));
    await run(plus(t, 240), r.send);
    expect(r.sent).toHaveLength(1);
  });

  it("premier passage : l'édition déjà en ligne n'est pas annoncée", async () => {
    await saveDevice(sub("a"), "A");
    const day = `2027-02-${String(10 + writes).slice(-2)}`;
    writeBriefingFile(data.dir, day, minimalBriefing(day));
    const r = recorder();
    await run(new Date(`${day}T09:00:00Z`), r.send);
    await run(new Date(`${day}T09:30:00Z`), r.send);
    expect(r.sent).toHaveLength(0);
  });

  it("tâche déplacée puis supprimée avant le rappel", async () => {
    await saveDevice(sub("a"), "A");
    const base = new Date();
    base.setUTCDate(base.getUTCDate() + 1);
    base.setUTCHours(10, 0, 0, 0);
    await savePrefs({ shabbat: { enabled: false }, quiet: { enabled: false } });
    await setState("init", { at: base.toISOString() });
    const made = await createItem({ kind: "personal-project", title: "Fictive", dueAt: plus(base, 120).toISOString(), reminders: [{ minutesBefore: 60 }] });
    if (!made.ok) throw new Error(made.errors.join());
    const r = recorder();
    expect((await run(base, r.send)).next.getTime()).toBe(plus(base, 60).getTime());
    await updateItem(made.item.id, { dueAt: plus(base, 180).toISOString() });
    await run(plus(base, 60), r.send);
    expect(r.sent).toHaveLength(0);
    await run(plus(base, 120), r.send);
    await run(plus(base, 121), r.send);
    expect(r.sent).toHaveLength(1);
    await updateItem(made.item.id, { dueAt: plus(base, 300).toISOString() });
    await deleteItem(made.item.id);
    await run(plus(base, 240), r.send);
    expect(r.sent).toHaveLength(1);
  });

  it("une seule boucle : relances simultanées, ancienne génération sans effet, redéploiement détecté", async () => {
    const claims = await Promise.all([claimGeneration(null), claimGeneration(null)]);
    expect(claims.filter((c) => c !== null)).toEqual([1]);
    const state = await readScheduler();
    const again = await Promise.all([claimGeneration(state), claimGeneration(state)]);
    expect(again.filter((c) => c !== null)).toEqual([2]);
    await patchScheduler(1, { lastError: "fantôme" });
    const s = (await readScheduler())!;
    expect(s).toMatchObject({ generation: 2, lastError: null });
    expect(needsRestart(s, new Date(), "local")).toBe(false);
    expect(needsRestart(s, new Date(), "autre-version")).toBe(true);
    expect(needsRestart(s, plus(new Date(), 30), "local")).toBe(true);
  });

  it("Hebcal en panne : les derniers horaires valides sont gardés, l'erreur est dite", async () => {
    const now = new Date("2026-12-22T10:00:00Z");
    const ok = (async () => new Response(JSON.stringify({ items: [{ category: "candles", date: "2026-12-25T16:39:00+01:00" }, { category: "havdalah", date: "2026-12-26T17:45:00+01:00" }] }))) as unknown as typeof fetch;
    const ko = (async () => new Response("", { status: 503 })) as unknown as typeof fetch;
    expect((await refreshShabbat(now, ok)).windows).toHaveLength(1);
    const r = await refreshShabbat(now, ko);
    expect(r.windows).toHaveLength(1);
    expect(r.error).toContain("503");
  });
});
