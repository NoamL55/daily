import { describe, expect, it } from "vitest";
import { decodeEntities, htmlToText } from "@/lib/html-entities";
import { normalizeNews, stripHtml } from "@/lib/myges/client";
import { prepareNews } from "@/lib/myges/news";
import { NOW } from "./_helpers";

describe("décodage des entités HTML", () => {
  it("entités nommées, décimales et hexadécimales", () => {
    expect(decodeEntities("R&eacute;union d&#039;information &amp; inscriptions")).toBe("Réunion d'information & inscriptions");
    expect(decodeEntities("&Eacute;t&eacute; &laquo;&nbsp;École&nbsp;&raquo; &#x27;ok&#x27; &rsquo;")).toBe("Été «\u00a0École\u00a0» 'ok' ’");
    expect(decodeEntities("&oelig;uvre &ccedil;a &agrave; &euro;")).toBe("œuvre ça à €");
  });
  it("une entité inconnue ou invalide est laissée telle quelle, sans double décodage", () => {
    expect(decodeEntities("&inconnue; &#0; &#xD800;")).toBe("&inconnue; &#0; &#xD800;");
    expect(decodeEntities("&amp;eacute;")).toBe("&eacute;");
    expect(decodeEntities("A & B")).toBe("A & B");
  });
  it("HTML → texte : balises retirées, chevrons décodés restent du texte", () => {
    expect(htmlToText("<p>Bonjour&nbsp;!</p><p>Cours &lt;annul&eacute;&gt;<br/>demain</p>")).toBe("Bonjour !\nCours <annulé>\ndemain");
    expect(stripHtml(undefined)).toBe("");
  });
  it("normalizeNews décode le titre et le texte", () => {
    const [n] = normalizeNews([{ ne_id: 7, title: "Journ&eacute;e portes ouvertes", date: Date.parse("2026-12-01T10:00:00Z"), html: "<b>L&#039;&eacute;cole</b> vous accueille" }]);
    expect(n).toEqual({ id: "7", title: "Journée portes ouvertes", date: "2026-12-01T10:00:00.000Z", text: "L'école vous accueille" });
  });
});

describe("actualités MyGES anciennes", () => {
  const item = (id: string, date: string, title = "Titre") => ({ id, title, date, text: "" });
  it("plus récentes d'abord ; plus de 60 jours = repliées ; date illisible = ancienne", () => {
    const { recent, old } = prepareNews([item("a", "2026-12-01T00:00:00Z"), item("b", "2026-09-01T00:00:00Z"), item("c", "2026-12-20T00:00:00Z"), item("d", "invalide")], NOW);
    expect(recent.map((n) => n.id)).toEqual(["c", "a"]);
    expect(old.map((n) => n.id)).toEqual(["b", "d"]);
  });
  it("décode les données stockées avant la correction", () => {
    const { recent } = prepareNews([{ id: "x", title: "S&eacute;minaire", date: "2026-12-20T00:00:00Z", text: "C&#039;est &agrave; 9h" }], NOW);
    expect(recent[0]).toMatchObject({ title: "Séminaire", text: "C'est à 9h" });
  });
});
