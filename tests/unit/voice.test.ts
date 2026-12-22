import { describe, expect, it } from "vitest";
import { layout } from "@/lib/voice/layout";
import { byteRange } from "@/lib/voice/range";
import { buildVoiceScript, sentencesOf, speakable, spokenDate, type VoiceInput } from "@/lib/voice/script";
import { BriefingSchema } from "@/lib/schema/briefing";
import { minimalBriefing } from "./_helpers";

const D = "2026-12-22";
const base = (o: Partial<VoiceInput> = {}): VoiceInput => ({ date: D, archive: false, isToday: true, greeting: "Bonjour", briefing: null, schedule: null, weather: null, psg: { next: null, last: null }, tomorrow: null, ...o });

describe("texte parlé", () => {
  it("dit les heures, scores et unités", () => {
    expect(speakable("Cours 9h30 – 13h, salle B2")).toBe("Cours 9 heures 30 à 13 heures, salle B2");
    expect(speakable("Départ à 08:05")).toBe("Départ à 8 heures 5");
    expect(speakable("PSG 6-0 Milizac")).toBe("PSG 6 à 0 Milizac");
    expect(speakable("8°C, 40 % et 3 €")).toBe("8 degrés, 40 pour cent et 3 euros");
    expect(speakable("Le 2026-12-22, version 1.2.3")).toBe("Le 2026-12-22, version 1.2.3");
    expect(speakable("L'IA 🎉 https://exemple.fr/x")).toBe("L'I.A.");
  });
  it("coupe en phrases sans casser les nombres", () => {
    expect(sentencesOf("La version 3.5 est là. Elle est rapide. Et gratuite.", 2)).toEqual(["La version 3.5 est là.", "Elle est rapide."]);
  });
  it("annonce la date", () => {
    expect(spokenDate("2027-01-01")).toBe("vendredi premier janvier");
  });
});

describe("chapitres", () => {
  it("aucune donnée : aucun chapitre inventé", () => {
    expect(buildVoiceScript(base()).map((c) => c.id)).toEqual(["accueil"]);
  });
  it("écarte ce qui est passé et dit ce qui n'est pas confirmé", () => {
    const e = (id: string, start: string, end: string, status = "confirmed") => ({ id, title: `Activité ${id}`, start, end, category: "work", status }) as never;
    const c = buildVoiceScript(base({ schedule: { events: [e("a", "08:00", "09:00"), e("b", "10:00", "12:00", "assumed")], confirmed: false, nowMinutes: 570 } })).find((x) => x.id === "journee")!;
    expect(c.sentences.join(" ")).not.toContain("Activité a");
    expect(c.sentences.join(" ")).toContain("pas confirmée");
  });
  it("édition de la veille : dite comme telle, sans ses mails", () => {
    const b = BriefingSchema.parse(JSON.parse(JSON.stringify(minimalBriefing("2026-12-21", { importantEmails: [{ id: "m", from: "Exemple", subject: "Facture fictive", date: "2026-12-21T08:00:00+01:00", summary: "x", state: "urgent" }] }))));
    const old = buildVoiceScript(base({ briefing: b, isToday: false }));
    expect(old[0].sentences.join(" ")).toContain("pas encore publié");
    expect(old.some((c) => c.id === "mails")).toBe(false);
    expect(buildVoiceScript(base({ briefing: b })).find((c) => c.id === "mails")!.sentences[0]).toBe("Tu as un mail à traiter.");
  });
});

describe("piste audio", () => {
  it("place chaque phrase d'après sa durée réelle", () => {
    const { marks, total } = layout([1000, 2000], 1000);
    expect(marks).toEqual([{ start: 0, end: 1 }, { start: 1.32, end: 3.32 }]);
    expect(total).toBe(3640);
  });
  it("lit les plages demandées par Safari", () => {
    expect(byteRange("bytes=0-1", 100)).toEqual({ start: 0, end: 1 });
    expect(byteRange("bytes=90-", 100)).toEqual({ start: 90, end: 99 });
    expect(byteRange("bytes=-10", 100)).toEqual({ start: 90, end: 99 });
    expect(byteRange("bytes=200-", 100)).toBe("invalid");
    expect(byteRange(null, 100)).toBeNull();
  });
});
