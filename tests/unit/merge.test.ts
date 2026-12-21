import { describe, expect, it } from "vitest";
import { PROTECTED_KEYS, mergePatch, sanitizePatch } from "@/lib/schema/merge";

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

describe("mergePatch", () => {
  const base = () => ({
    greeting: "Bonjour",
    schedule: [
      { id: "a", title: "A", status: "confirmed" },
      { id: "b", title: "B", status: "assumed" },
    ],
    psg: { injuries: [{ id: "i1", player: "Joueur Exemple A", status: "out", history: [{ date: "j1", note: "n" }] }], matches: [{ id: "m1" }] },
    transport: { status: "normal", alternatives: ["x", "y"] },
  });

  it("fusionne un élément de liste par identifiant sans créer de doublon ni perdre ses autres champs", () => {
    const out = mergePatch(base(), { psg: { injuries: [{ id: "i1", status: "recovering" }] } }) as Any;
    expect(out.psg.injuries).toEqual([{ id: "i1", player: "Joueur Exemple A", status: "recovering", history: [{ date: "j1", note: "n" }] }]);
  });

  it("ajoute en fin de liste un élément dont l'identifiant est nouveau", () => {
    const out = mergePatch(base(), { schedule: [{ id: "c", title: "C" }] }) as Any;
    expect(out.schedule.map((e: Any) => e.id)).toEqual(["a", "b", "c"]);
  });

  it("supprime avec _delete et ignore la suppression d'un identifiant absent", () => {
    const out = mergePatch(base(), { schedule: [{ id: "a", _delete: true }, { id: "zzz", _delete: true }] }) as Any;
    expect(out.schedule).toEqual([{ id: "b", title: "B", status: "assumed" }]);
  });

  it("traite mise à jour, ajout et suppression dans le même patch, dans l'ordre", () => {
    const out = mergePatch(base(), { schedule: [{ id: "b", status: "cancelled" }, { id: "c", title: "C" }, { id: "a", _delete: true }] }) as Any;
    expect(out.schedule).toEqual([{ id: "b", title: "B", status: "cancelled" }, { id: "c", title: "C" }]);
  });

  it("laisse intactes les rubriques absentes du patch", () => {
    const b = base();
    const out = mergePatch(b, { greeting: "Bonsoir" }) as Any;
    expect(out.greeting).toBe("Bonsoir");
    expect(out.schedule).toBe(b.schedule);
    expect(out.psg).toBe(b.psg);
    expect(out.transport).toBe(b.transport);
  });

  it("fusionne les objets en profondeur : les clés voisines ne bougent pas", () => {
    const out = mergePatch(base(), { psg: { injuries: [{ id: "i2", player: "Joueur Exemple B" }] }, transport: { status: "disrupted" } }) as Any;
    expect(out.psg.matches).toEqual([{ id: "m1" }]);
    expect(out.psg.injuries.map((i: Any) => i.id)).toEqual(["i1", "i2"]);
    expect(out.transport).toEqual({ status: "disrupted", alternatives: ["x", "y"] });
  });

  it("remplace les tableaux sans identifiants et les valeurs simples", () => {
    const out = mergePatch(base(), { transport: { alternatives: ["z"] }, greeting: null }) as Any;
    expect(out.transport.alternatives).toEqual(["z"]);
    expect(out.greeting).toBeNull();
  });

  it("vide une liste quand le patch fournit un tableau vide", () => {
    expect((mergePatch(base(), { schedule: [] }) as Any).schedule).toEqual([]);
  });

  it("remplit une liste vide à partir du patch", () => {
    expect(mergePatch({ schedule: [] }, { schedule: [{ id: "a" }] })).toEqual({ schedule: [{ id: "a" }] });
  });

  it("ne modifie jamais la base (fonction pure)", () => {
    const b = base();
    const snapshot = JSON.stringify(b);
    mergePatch(b, { schedule: [{ id: "a", title: "modifié" }, { id: "b", _delete: true }], psg: { injuries: [{ id: "i1", status: "available" }] }, transport: { status: "works" } });
    expect(JSON.stringify(b)).toBe(snapshot);
  });

  it("ne pollue pas le prototype (__proto__, constructor, prototype)", () => {
    const hostile = JSON.parse('{"__proto__":{"pollue":true},"constructor":{"prototype":{"pollue":true}},"prototype":{"pollue":true},"psg":{"__proto__":{"pollue":true}},"greeting":"ok"}');
    const out = mergePatch(base(), hostile) as Any;
    expect(({} as Any).pollue).toBeUndefined();
    expect(Object.prototype).not.toHaveProperty("pollue");
    expect(out.pollue).toBeUndefined();
    expect(out.psg.pollue).toBeUndefined();
    expect(Object.getPrototypeOf(out)).toBe(Object.prototype);
    expect(Object.keys(out)).not.toContain("constructor");
    expect(Object.keys(out)).not.toContain("prototype");
    expect(Object.prototype.hasOwnProperty.call(out, "__proto__")).toBe(false);
    expect(out.greeting).toBe("ok");
  });

  it("ne pollue pas non plus à travers un élément de liste", () => {
    const hostile = JSON.parse('{"schedule":[{"id":"a","__proto__":{"pollue":true}}]}');
    const out = mergePatch(base(), hostile) as Any;
    expect(out.schedule[0].pollue).toBeUndefined();
    expect(({} as Any).pollue).toBeUndefined();
  });
});

describe("sanitizePatch", () => {
  it("retire les clés protégées et garde le reste, sans toucher à l'original", () => {
    const patch = { schemaVersion: "9.9", date: "1999-01-01", timezone: "UTC", generatedAt: "x", greeting: "ok", updatedAt: "y", psg: {} };
    expect(sanitizePatch(patch)).toEqual({ greeting: "ok", updatedAt: "y", psg: {} });
    expect(patch.date).toBe("1999-01-01");
    expect([...PROTECTED_KEYS]).toEqual(["schemaVersion", "date", "timezone", "generatedAt"]);
  });
});
