import { PGlite } from "@electric-sql/pglite";
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_APPEARANCE as D, type Appearance } from "@/lib/appearance";
import { deletePhoto, isJpeg, loadPhoto, loadShared, savePhoto, saveShared } from "@/lib/appearance-store";
import { KEYS, cleanPatch, mergeShared, outgoing } from "@/lib/appearance-sync";
import { setDatabase } from "@/lib/db/client";
import { getState } from "@/lib/notifications/store";

const plain = { comfort: false, photoReady: false };
const look = (o: Partial<Appearance>): Appearance => ({ ...D, ...o });

describe("fusion entre appareils", () => {
  it("premier contact : l'apparence partagée est reprise en entier", () => {
    const shared = look({ accent: "#19c98f", wall: "aurore", radius: 12 });
    expect(mergeShared(look({ dim: 60 }), null, shared, [], plain)).toEqual({ next: shared, base: shared });
  });
  it("ne reprend que ce qui a changé ailleurs et garde ce qui attend d'être envoyé", () => {
    const base = look({});
    const local = look({ accent: "#e5324b", radius: 20 });
    const { next } = mergeShared(local, base, look({ accent: "#19c98f", blur: 5 }), ["accent"], plain);
    expect(next).toEqual(look({ accent: "#e5324b", radius: 20, blur: 5 }));
  });
  it("photo pas encore reçue : le fond reste et sera repris plus tard", () => {
    const shared = look({ wall: "custom", accent: "#19c98f" });
    const first = mergeShared(look({ wall: "ocean" }), look({}), shared, [], plain);
    expect([first.next.wall, first.next.accent]).toEqual(["ocean", "#19c98f"]);
    expect(mergeShared(first.next, first.base, shared, [], { ...plain, photoReady: true }).next.wall).toBe("custom");
  });
  it("un appareil qui réduit la transparence garde ses réglages et ne les impose pas", () => {
    const calm = look({ transparency: 0, blur: 0, dim: 60 });
    const options = { comfort: true, photoReady: false };
    expect(mergeShared(calm, null, look({ accent: "#19c98f" }), [], options).next).toEqual({ ...calm, accent: "#19c98f" });
    expect(outgoing(calm, KEYS, options)).not.toHaveProperty("transparency");
  });
  it("une photo gardée pour soi n'est jamais annoncée", () => {
    const local = look({ wall: "custom", theme: "perso", accent: "#19c98f" });
    expect(outgoing(local, ["wall", "theme", "accent"], plain)).toEqual({ accent: "#19c98f" });
    expect(outgoing(local, ["wall"], { ...plain, photoReady: true })).toEqual({ wall: "custom" });
  });
  it("envoi partiel : clés inconnues et valeurs invalides écartées", () => {
    expect(cleanPatch({ accent: "#19c98f", blur: 999, wall: "../x", inconnu: 1 })).toEqual({ accent: "#19c98f" });
    for (const bad of [null, [], "x", {}, { accent: "red;}" }]) expect(cleanPatch(bad)).toBeNull();
  });
});

describe("apparence commune en base", () => {
  let pg: PGlite;
  beforeAll(() => {
    process.env.DAILY_ENCRYPTION_KEY = randomBytes(32).toString("base64");
    pg = new PGlite();
  });
  beforeEach(async () => {
    setDatabase({ query: async (text, params = []) => (await pg.query(text, params as never[])).rows as never });
    await getState("x");
    await pg.exec("DELETE FROM notif_state");
  });
  afterAll(async () => {
    setDatabase(null);
    await pg.close();
  });

  it("deux enregistrements simultanés de réglages différents sont gardés", async () => {
    expect(await loadShared()).toEqual({ available: true, appearance: null, photo: null });
    await Promise.all([saveShared({ accent: "#19c98f" }), saveShared({ blur: 12 })]);
    expect((await loadShared()).appearance).toEqual(look({ accent: "#19c98f", blur: 12 }));
  });
  it("photo chiffrée en base, relue à l'identique, puis effacée", async () => {
    const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), randomBytes(500)]);
    const id = await savePhoto(jpeg);
    expect((await loadShared()).photo).toBe(id);
    expect(JSON.stringify(await getState("appearance-photo"))).not.toContain(jpeg.toString("base64").slice(0, 40));
    expect(await loadPhoto()).toEqual(jpeg);
    await deletePhoto();
    expect([await loadPhoto(), (await loadShared()).photo]).toEqual([null, null]);
    expect([isJpeg(jpeg), isJpeg(Buffer.from("<svg onload=1>"))]).toEqual([true, false]);
  });
});
