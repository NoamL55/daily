import { describe, expect, it } from "vitest";
import { subjectCandidates } from "@/lib/services/wikimedia";

describe("sujets déduits d'un titre", () => {
  it("noms propres et marques", () => {
    expect(subjectCandidates("Eurostar signale une cyberattaque")).toEqual(["Eurostar"]);
    expect(subjectCandidates("Une commune bretonne apparaît dans GTA 6")).toEqual(["GTA 6"]);
  });
  it("groupes de mots à majuscule et sigles", () => {
    expect(subjectCandidates("Le PSG termine 2026 par un succès")).toContain("PSG");
    expect(subjectCandidates("Nouvelle version de Visual Studio Code publiée")).toContain("Visual Studio Code");
  });
  it("mots courants en tête de phrase ignorés, étiquettes en priorité, doublons retirés", () => {
    expect(subjectCandidates("Pourquoi les agents IA dérapent", ["Agent intelligent"])).toEqual(["Agent intelligent", "IA"]);
    expect(subjectCandidates("Rien de particulier aujourd'hui")).toEqual([]);
  });
});
