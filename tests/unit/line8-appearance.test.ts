import { describe, expect, it } from "vitest";
import type { Transport } from "@/lib/schema/briefing";
import { ACCENTS, DEFAULT_APPEARANCE, WALLPAPERS, cssVars, glassAlpha, normalizeAppearance } from "@/lib/appearance";
import { LINE8, overlapsTrip, segmentRange, stationIndex, tripConfig } from "@/lib/line8";
import { TRANSPORT_STATUS, effectiveStatus } from "@/components/sections/Line8";

describe("ligne 8", () => {
  it("compte 38 stations uniques, de Balard à Pointe du Lac", () => {
    expect(LINE8).toHaveLength(38);
    expect(new Set(LINE8).size).toBe(38);
    expect(LINE8[0]).toBe("Balard");
    expect(LINE8[37]).toBe("Pointe du Lac");
  });

  it("stationIndex retrouve chaque station par son nom exact", () => {
    LINE8.forEach((name, i) => expect(stationIndex(name)).toBe(i));
  });

  it("stationIndex tolère accents, casse, tirets et formes courtes", () => {
    expect(stationIndex("Reuilly - Diderot")).toBe(23);
    expect(stationIndex("reuilly-diderot")).toBe(23);
    expect(stationIndex("REUILLY DIDEROT")).toBe(23);
    expect(stationIndex("Ecole Militaire")).toBe(6);
    expect(stationIndex("La Motte Picquet")).toBe(5);
    expect(stationIndex("  Republique ")).toBe(16);
    expect(stationIndex("Créteil – L’Échat")).toBe(34);
    expect(stationIndex("Charenton-Écoles")).toBe(30);
    expect(stationIndex("Porte de Charenton")).toBe(28);
  });

  it("stationIndex renvoie -1 pour une station inconnue, vide ou absente", () => {
    expect(stationIndex(undefined)).toBe(-1);
    expect(stationIndex("")).toBe(-1);
    expect(stationIndex(" - ")).toBe(-1);
    expect(stationIndex("Châtelet")).toBe(-1);
    expect(stationIndex("Nation")).toBe(-1);
  });

  // Trajet fictif de test : le vrai trajet est une configuration serveur, absente du code.
  const trip = tripConfig({ DAILY_TRIP_FROM: "Bastille", DAILY_TRIP_TO: "Porte Dorée" });

  it("le trajet vient de la configuration serveur, normalisé, et est absent sans configuration", () => {
    expect(trip).toEqual({ from: "Bastille", to: "Porte Dorée", range: [20, 27] });
    expect(tripConfig({})).toBeNull();
    expect(tripConfig({ DAILY_TRIP_FROM: "Inconnue", DAILY_TRIP_TO: "Bastille" })).toBeNull();
    expect(tripConfig({ DAILY_TRIP_FROM: "porte doree", DAILY_TRIP_TO: "BASTILLE" })?.range).toEqual([20, 27]);
  });

  it("segmentRange ordonne les bornes et accepte une seule station", () => {
    expect(segmentRange("Daumesnil", "Porte de Charenton")).toEqual([25, 28]);
    expect(segmentRange("Porte de Charenton", "Daumesnil")).toEqual([25, 28]);
    expect(segmentRange("Bastille")).toEqual([20, 20]);
    expect(segmentRange(undefined, "Bastille")).toEqual([20, 20]);
    expect(segmentRange("Inconnue", "Bastille")).toEqual([20, 20]);
    expect(segmentRange("Balard", "Pointe du Lac")).toEqual([0, 37]);
    expect(segmentRange()).toBeNull();
    expect(segmentRange("Inconnue", "Autre inconnue")).toBeNull();
  });

  it("overlapsTrip détecte uniquement les portions qui touchent le trajet", () => {
    expect(overlapsTrip(segmentRange("Daumesnil", "Porte de Charenton"), trip)).toBe(true);
    expect(overlapsTrip(segmentRange("Balard", "Commerce"), trip)).toBe(false);
    expect(overlapsTrip(segmentRange("Balard", "Chemin Vert"), trip)).toBe(false); // s'arrête une station avant le départ
    expect(overlapsTrip(segmentRange("Balard", "Bastille"), trip)).toBe(true); // touche le départ
    expect(overlapsTrip(segmentRange("Porte Dorée", "Pointe du Lac"), trip)).toBe(true); // touche l'arrivée
    expect(overlapsTrip(segmentRange("Porte de Charenton", "Pointe du Lac"), trip)).toBe(false); // commence après l'arrivée
    expect(overlapsTrip(segmentRange("Balard", "Pointe du Lac"), trip)).toBe(true);
    expect(overlapsTrip(segmentRange("Montgallet"), trip)).toBe(true);
    expect(overlapsTrip(null, trip)).toBe(false);
    expect(overlapsTrip(segmentRange("Montgallet"), null)).toBe(false);
  });
});

describe("effectiveStatus", () => {
  const now = new Date("2026-12-21T09:00:00+01:00");
  const transport = (status: Transport["status"], checkedAt: string): Transport => ({ line: "8", status, checkedAt, disruptions: [], sources: [] });

  it("n'affiche jamais « normal » sans donnée de transport", () => {
    expect(effectiveStatus(null, now)).toBe("unknown");
    expect(TRANSPORT_STATUS.unknown.label).toBe("État non confirmé");
  });

  it("n'affiche jamais « normal » quand la vérification date de plus de 4 heures", () => {
    expect(effectiveStatus(transport("normal", "2026-12-21T04:59:00+01:00"), now)).toBe("stale");
    expect(effectiveStatus(transport("normal", "2026-12-20T09:00:00+01:00"), now)).toBe("stale");
    expect(TRANSPORT_STATUS.stale.label).toBe("État non confirmé");
    expect(TRANSPORT_STATUS.stale.label).not.toBe(TRANSPORT_STATUS.normal.label);
  });

  it("n'affiche jamais « normal » quand l'heure de vérification est illisible", () => {
    expect(effectiveStatus(transport("normal", "ce matin"), now)).toBe("stale");
    expect(effectiveStatus(transport("normal", ""), now)).toBe("stale");
  });

  it("garde l'état annoncé quand la vérification est récente (jusqu'à 240 minutes incluses)", () => {
    expect(effectiveStatus(transport("normal", "2026-12-21T08:50:00+01:00"), now)).toBe("normal");
    expect(effectiveStatus(transport("normal", "2026-12-21T05:00:00+01:00"), now)).toBe("normal");
    expect(effectiveStatus(transport("disrupted", "2026-12-21T08:50:00+01:00"), now)).toBe("disrupted");
    expect(effectiveStatus(transport("interrupted", "2026-12-21T08:50:00+01:00"), now)).toBe("interrupted");
    expect(effectiveStatus(transport("works", "2026-12-21T08:50:00+01:00"), now)).toBe("works");
    expect(effectiveStatus(transport("unknown", "2026-12-21T08:50:00+01:00"), now)).toBe("unknown");
  });

  it("une perturbation trop ancienne n'est plus affirmée non plus", () => {
    expect(effectiveStatus(transport("interrupted", "2026-12-21T02:00:00+01:00"), now)).toBe("stale");
  });
});

describe("normalizeAppearance", () => {
  it("renvoie les réglages par défaut pour une valeur absente ou qui n'est pas un objet", () => {
    for (const input of [null, undefined, "nuit", 42, true, NaN]) expect(normalizeAppearance(input)).toEqual(DEFAULT_APPEARANCE);
    expect(normalizeAppearance([])).toEqual(DEFAULT_APPEARANCE);
    expect(normalizeAppearance({})).toEqual(DEFAULT_APPEARANCE);
  });

  it("conserve une configuration valide", () => {
    const valid = { mode: "light", theme: "ocean", accent: "#16C2E8", accent2: "#2f6bff", wall: "custom", transparency: 0, blur: 60, saturation: 100, dim: 80, wallBlur: 40, radius: 10, refraction: false };
    expect(normalizeAppearance(valid)).toEqual(valid);
    for (const w of WALLPAPERS) expect(normalizeAppearance({ wall: w.id }).wall).toBe(w.id);
    for (const a of ACCENTS) expect(normalizeAppearance({ accent: a }).accent).toBe(a);
  });

  it("neutralise les valeurs hostiles (injection CSS, chemins, types inattendus)", () => {
    const hostile = {
      mode: "dark; background:url(https://evil.example)",
      theme: "x".repeat(5000),
      accent: "red;} body{display:none",
      accent2: "#12345g",
      wall: "../../etc/passwd",
      transparency: "70",
      blur: Infinity,
      saturation: NaN,
      dim: { valueOf: () => 10 },
      wallBlur: [3],
      radius: null,
      refraction: "true",
    };
    const out = normalizeAppearance(hostile);
    expect(out).toEqual({ ...DEFAULT_APPEARANCE, theme: "x".repeat(30) });
    expect(normalizeAppearance({ accent: "#fff" }).accent).toBe(DEFAULT_APPEARANCE.accent);
    expect(normalizeAppearance({ accent: "url(javascript:alert(1))" }).accent).toBe(DEFAULT_APPEARANCE.accent);
    expect(normalizeAppearance({ accent: "#3b82ff\n" }).accent).toBe(DEFAULT_APPEARANCE.accent);
    expect(normalizeAppearance({ wall: "Custom" }).wall).toBe(DEFAULT_APPEARANCE.wall);
  });

  it("borne les nombres hors limites", () => {
    expect(normalizeAppearance({ transparency: -50, blur: -1, saturation: 0, dim: -3, wallBlur: -9, radius: 0 })).toMatchObject({ transparency: 0, blur: 0, saturation: 100, dim: 0, wallBlur: 0, radius: 10 });
    expect(normalizeAppearance({ transparency: 1e9, blur: 999, saturation: 999, dim: 999, wallBlur: 999, radius: 999 })).toMatchObject({ transparency: 100, blur: 60, saturation: 240, dim: 80, wallBlur: 40, radius: 38 });
  });

  it("ignore les clés inconnues et ne pollue pas le prototype", () => {
    const out = normalizeAppearance(JSON.parse('{"__proto__":{"pollue":true},"inconnu":1,"mode":"auto"}'));
    expect(Object.keys(out).sort()).toEqual(Object.keys(DEFAULT_APPEARANCE).sort());
    expect(out.mode).toBe("auto");
    expect(({} as Record<string, unknown>).pollue).toBeUndefined();
  });
});

describe("glassAlpha", () => {
  it("va de 0,74 (verre presque opaque) à 0,06 (presque invisible)", () => {
    expect(glassAlpha(0)).toBe(0.74);
    expect(glassAlpha(100)).toBe(0.06);
    expect(glassAlpha(50)).toBe(0.4);
    expect(glassAlpha(70)).toBe(0.264);
    expect(glassAlpha(DEFAULT_APPEARANCE.transparency)).toBe(0.264);
  });
  it("décroît strictement et reste lisible sur toute la plage autorisée", () => {
    let previous = Infinity;
    for (let t = 0; t <= 100; t++) {
      const alpha = glassAlpha(t);
      expect(alpha).toBeLessThan(previous);
      expect(alpha).toBeGreaterThan(0);
      expect(alpha).toBeLessThan(1);
      expect(Number(alpha.toFixed(3))).toBe(alpha);
      previous = alpha;
    }
  });
  it("cssVars produit des valeurs CSS sûres à partir d'une apparence normalisée", () => {
    expect(cssVars(DEFAULT_APPEARANCE)).toEqual({ "--accent": "#3b82ff", "--accent-2": "#a56bff", "--glass-alpha": "0.264", "--glass-blur": "30px", "--glass-sat": "180%", "--wall-dim": "0.28", "--wall-blur": "0px", "--radius": "28px" });
    for (const value of Object.values(cssVars(normalizeAppearance({ accent: "red;}", blur: "9px;}" })))) expect(value).toMatch(/^[#\w.%]+$/);
  });
});
