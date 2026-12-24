import "server-only";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { loadBriefing } from "@/lib/briefings";
import { confirmPublication } from "@/lib/confirm";
import { MEMORY_CATEGORIES, MEMORY_CATEGORY_KEYS, MEMORY_TEXT_MAX } from "@/lib/memory";
import { profileForChatgpt, suggestMemory, syncMemoryCopy } from "@/lib/memory-store";
import { KINDS, type GrantKind, type Scope } from "@/lib/oauth/server";
import { pokeSoon } from "@/lib/notifications/loop";
import { publicationState } from "@/lib/publication";
import { CHECK, logPublication } from "@/lib/publication-log";
import { onlyEmpty, publishBriefing, publishUpdate, type PublishResult } from "@/lib/publish";
import { reviewEdition } from "@/lib/review";
import { SCHEMA_VERSION } from "@/lib/schema/briefing";
import { parseLoose } from "@/lib/schema/salvage";
import { getStore, StoreError } from "@/lib/store";
import { DATE_RE } from "@/lib/store/types";
import { formatTime, todayParis } from "@/lib/time";
import { checkVisible } from "@/lib/visibility";
import { INSTRUCTIONS, MODELS, MODEL_NAMES, PROFILE_INSTRUCTIONS, RULES } from "./guide";
import { alone, claimWriter, otherWriter, type Busy } from "./lease";

type Json = Record<string, unknown>;

const DateInput = z.string().regex(DATE_RE, "Date attendue au format AAAA-MM-JJ").optional().describe("Date de l'édition, AAAA-MM-JJ. Absente : aujourd'hui, heure de Paris.");
/** ChatGPT envoie parfois l'objet sous forme de texte : les deux sont lus. */
const JsonInput = z.union([z.record(z.string(), z.unknown()), z.string().max(2_000_000)]);

const answer = (data: Json, isError = false): CallToolResult => ({ content: [{ type: "text", text: JSON.stringify(data) }], structuredContent: data, ...(isError ? { isError } : {}) });

function objectOf(value: z.infer<typeof JsonInput>): { ok: true; data: Json } | { ok: false; errors: string[] } {
  const parsed = typeof value === "string" ? parseLoose(value) : { ok: true as const, data: value as unknown };
  if (!parsed.ok) return parsed;
  return parsed.data && typeof parsed.data === "object" && !Array.isArray(parsed.data) ? { ok: true, data: parsed.data as Json } : { ok: false, errors: ["Un objet JSON est attendu."] };
}

/**
 * Heures posées par le serveur : une horloge fausse côté ChatGPT ne peut ni dater l'édition du futur ni faire ignorer une rubrique.
 * Renvoyer exactement le même contenu garde les heures en place, donc ne crée pas de version.
 */
async function stamped(input: Json, date: string, now: Date): Promise<Json> {
  const content = (o: Json) => JSON.stringify(Object.entries(o).filter(([k]) => !["schemaVersion", "generatedAt", "updatedAt", "date", "status"].includes(k)).sort(([a], [b]) => a.localeCompare(b)));
  const status = input.status ?? "published";
  const raw = await getStore().readBriefing(date).catch(() => null);
  const old = raw ? parseLoose(raw) : null;
  if (old?.ok && old.data && typeof old.data === "object" && content(old.data as Json) === content(input) && ((old.data as Json).status ?? "published") === status) return old.data as Json;
  const at = now.toISOString();
  return { ...input, schemaVersion: SCHEMA_VERSION, date, status, generatedAt: at, updatedAt: at };
}

const busyMessage = (b: Busy) => `Une autre rédaction est en cours (${KINDS[b.kind]}), jusqu'à ${formatTime(b.until)} au plus tard. N'écris rien pour cette date : arrête-toi, ou relis etat_daily après cette heure.`;

/**
 * Outils offerts à ChatGPT. Aucun ne lit l'agenda, les notes, les trajets ni les réglages, et aucun ne supprime.
 * Les outils de la mémoire n'apparaissent que si le propriétaire a accordé ce droit.
 */
export function connectorServer(context: { grant: string; kind: GrantKind; scopes: Scope[]; origin: string }): McpServer {
  const { origin, grant, kind } = context;
  const channel = kind === "cloud" ? "cloud" : "connecteur";
  const canReadProfile = context.scopes.includes("profile:read");
  const canSuggest = context.scopes.includes("profile:suggest");
  const server = new McpServer({ name: "DAILY", version: "2.0.0-beta.3" }, { instructions: INSTRUCTIONS + (canReadProfile && canSuggest ? PROFILE_INSTRUCTIONS : "") });

  /** Droit exigé, erreurs lisibles, et trace de tout échec dans l'administration. */
  const guarded = <A>(scope: Scope, action: string, run: (args: A, startedAt: number) => Promise<CallToolResult>) => async (args: A): Promise<CallToolResult> => {
    if (!context.scopes.includes(scope)) return answer({ erreur: "Ce droit n'a pas été accordé. Le propriétaire doit reconnecter DAILY dans ChatGPT." }, true);
    const startedAt = Date.now();
    try {
      return await run(args, startedAt);
    } catch (error) {
      const message = error instanceof StoreError ? error.message : "Erreur interne de DAILY";
      await logPublication({ channel, action, edition: null, ok: false, visible: null, ms: Date.now() - startedAt, errors: [message] });
      return answer({ enregistree: false, visible: false, erreur: message, suite: "Réessaie dans une minute. Si l'échec se répète, dis-le au propriétaire : l'édition n'est pas en ligne." }, true);
    }
  };
  const read = (scope: Scope = "briefing:read") => ({ annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false, idempotentHint: true }, _meta: { securitySchemes: [{ type: "oauth2", scopes: [scope] }] } });
  // Écriture sans perte : chaque version précédente reste dans l'historique et se restaure depuis l'administration.
  const write = (scope: Scope = "briefing:publish") => ({ annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false, idempotentHint: true }, _meta: { securitySchemes: [{ type: "oauth2", scopes: [scope] }] } });
  /** Refus si l'autre ChatGPT remplit déjà cette date. */
  const reserved = async (date: string): Promise<CallToolResult | null> => {
    if (!DATE_RE.test(date)) return null;
    const other = await claimWriter(date, grant, kind);
    return other ? answer({ enregistree: false, visible: false, date, redactionEnCours: { par: KINDS[other.kind], jusqua: other.until }, erreur: busyMessage(other) }, true) : null;
  };

  server.registerTool("etat_daily", {
    title: "État de DAILY",
    description: "À appeler en premier. Donne l'heure de Paris, ce qui est déjà enregistré et valide pour l'édition, le nombre d'éléments par rubrique, les erreurs à corriger et les sujets des 21 dernières éditions à ne pas reprendre.",
    inputSchema: { date: DateInput },
    ...read(),
  }, guarded("briefing:read", "lecture de l'état", async ({ date }: { date?: string }) => {
    const now = new Date();
    const today = todayParis(now);
    const [state, other] = await Promise.all([publicationState(date ?? today, now), otherWriter(date ?? today, grant, now)]);
    return answer({
      aujourdhui: today, heureDeParis: formatTime(now.toISOString()),
      connexion: { origine: KINDS[kind], peutPublier: context.scopes.includes("briefing:publish"), peutLireLaMemoire: canReadProfile, peutProposerUnSouvenir: canSuggest },
      redactionEnCours: other ? { par: KINDS[other.kind], jusqua: other.until } : null, ...state,
      suite: other ? busyMessage(other) : !state.edition.enregistree ? "Aucune édition pour cette date : commence par publier_edition." : state.edition.valide ? "Complète les rubriques vides avec completer_edition, puis verifier_visibilite." : "Édition illisible : renvoie-la avec publier_edition après correction.",
    });
  }));

  server.registerTool("modele_edition", {
    title: "Modèle de rubrique",
    description: "Format exact d'une édition ou d'une rubrique, avec un exemple fictif à ne jamais publier tel quel.",
    inputSchema: { rubrique: z.enum(MODEL_NAMES).describe("Partie voulue") },
    ...read(),
  }, guarded("briefing:read", "lecture d'un modèle", async ({ rubrique }: { rubrique: keyof typeof MODELS }) => answer({ rubrique, ...MODELS[rubrique], regles: RULES })));

  server.registerTool("valider_edition", {
    title: "Valider sans publier",
    description: "Contrôle une édition complète sans rien enregistrer : erreurs bloquantes et conseils.",
    inputSchema: { edition: JsonInput.describe("Édition complète"), date: DateInput },
    ...read(),
  }, guarded("briefing:read", "validation", async (args: { edition: z.infer<typeof JsonInput>; date?: string }) => {
    const input = objectOf(args.edition);
    if (!input.ok) return answer({ valide: false, erreurs: input.errors });
    const now = new Date();
    const at = now.toISOString();
    const r = await reviewEdition({ generatedAt: at, updatedAt: at, status: "published", ...input.data, schemaVersion: SCHEMA_VERSION, date: args.date ?? input.data.date ?? todayParis(now) });
    return answer({ valide: r.valid, erreurs: r.errors, conseils: "warnings" in r ? r.warnings : [], enregistree: false });
  }));

  /** Publie, réveille la notification du matin, puis constate le résultat. */
  const finish = async (result: PublishResult, date: string, action: string, startedAt: number) => {
    if (result.ok && result.status !== "unchanged") pokeSoon();
    const done = await confirmPublication(result, { date, channel, action, origin, startedAt });
    return answer(done, !result.ok);
  };

  server.registerTool("publier_edition", {
    title: "Publier l'édition",
    description: "Enregistre l'édition d'une date et la met en ligne aussitôt. La réponse dit séparément si elle est enregistrée, valide et réellement visible à l'écran. Une republication qui ferait disparaître une rubrique déjà en ligne est refusée : utilise alors completer_edition.",
    inputSchema: {
      edition: JsonInput.describe("Édition, au format donné par modele_edition (rubrique « edition »). Une simple salutation suffit pour commencer."),
      date: DateInput,
      accepter_partiel: z.boolean().optional().describe("true : publie en écartant les éléments mal remplis, listés dans la réponse. À n'utiliser qu'après une première erreur impossible à corriger."),
    },
    ...write(),
  }, guarded("briefing:publish", "édition", async (args: { edition: z.infer<typeof JsonInput>; date?: string; accepter_partiel?: boolean }, startedAt) => {
    const now = new Date();
    const input = objectOf(args.edition);
    const date = args.date ?? (input.ok && typeof input.data.date === "string" && DATE_RE.test(input.data.date) ? input.data.date : todayParis(now));
    const refused = input.ok ? await reserved(date) : null;
    if (refused) return refused;
    const result: PublishResult = input.ok ? await publishBriefing(await stamped(input.data, date, now), "connecteur", { tolerant: args.accepter_partiel }) : { ok: false, status: "invalid", errors: input.errors };
    return finish(result, date, "édition", startedAt);
  }));

  server.registerTool("completer_edition", {
    title: "Compléter l'édition",
    description: "Ajoute ou met à jour une ou plusieurs rubriques d'une édition déjà enregistrée, sans toucher aux autres. Même retour que publier_edition.",
    inputSchema: {
      rubriques: JsonInput.describe("Seulement les rubriques à modifier, au format donné par modele_edition."),
      date: DateInput,
      seulement_si_vide: z.boolean().optional().describe("true : n'écrit que dans les rubriques encore vides. DAILY le vérifie au moment d'écrire et laisse le reste intact."),
      note: z.string().max(200).optional().describe("Ce que contient cet envoi, en quelques mots"),
    },
    ...write(),
  }, guarded("briefing:publish", "rubrique", async (args: { rubriques: z.infer<typeof JsonInput>; date?: string; seulement_si_vide?: boolean; note?: string }, startedAt) => {
    const date = args.date ?? todayParis();
    const input = objectOf(args.rubriques);
    // Un fichier d'actualisation entier est accepté : seule sa partie `patch` compte.
    const patch = input.ok && input.data.patch && typeof input.data.patch === "object" ? (input.data.patch as Json) : input.ok ? input.data : null;
    const refused = patch ? await reserved(date) : null;
    if (refused) return refused;
    if (patch && args.seulement_si_vide) {
      const done = await alone(`vide:${date}`, kind, async () => {
        getStore().refresh?.(); // une autre instance vient peut-être d'écrire
        const shown = await loadBriefing(date);
        if (!shown?.ok) return { skipped: [], result: null };
        const free = onlyEmpty(shown.value.briefing, patch);
        return { skipped: free.skipped, result: Object.keys(free.patch).length ? await publishUpdate(date, free.patch, "connecteur", { note: args.note }) : null };
      });
      if (!done) return answer({ enregistree: false, visible: false, date, erreur: "Un ajout identique est en cours. Relis etat_daily avant de réessayer." }, true);
      if (done.skipped.length && !done.result) return answer({ date, modifiee: false, dejaRemplies: done.skipped, suite: "Rien n'a été changé : ces rubriques avaient déjà du contenu." });
      if (done.result) {
        const confirmed = await finish(done.result, date, args.note ? `rubrique : ${args.note}` : "rubrique", startedAt);
        return done.skipped.length ? answer({ ...confirmed.structuredContent, dejaRemplies: done.skipped }, Boolean(confirmed.isError)) : confirmed;
      }
    }
    let result: PublishResult = patch ? await publishUpdate(date, patch, "connecteur", { note: args.note }) : { ok: false, status: "invalid", errors: input.ok ? [] : input.errors };
    if (!result.ok && result.status === "not-found") result = { ...result, errors: [`Aucune édition pour le ${date} : appelle d'abord publier_edition.`] };
    return finish(result, date, args.note ? `rubrique : ${args.note}` : "rubrique", startedAt);
  }));

  server.registerTool("verifier_visibilite", {
    title: "Vérifier l'affichage",
    description: "Ouvre réellement la page de DAILY et compare la version affichée à la version enregistrée. visible: true est la seule preuve que l'édition est en ligne.",
    inputSchema: { date: DateInput },
    ...read(),
  }, guarded("briefing:read", "contrôle d'affichage", async ({ date }: { date?: string }, startedAt) => {
    const day = date ?? todayParis();
    const loaded = await loadBriefing(day);
    const seen = await checkVisible(day, origin);
    await logPublication({ channel, action: CHECK, edition: day, ok: seen.visible, visible: seen.visible, ms: Date.now() - startedAt, errors: seen.reason ? [seen.reason] : [] });
    return answer({ date: day, enregistree: loaded !== null, valide: Boolean(loaded?.ok), visible: seen.visible, controle: { fait: seen.checkedAt, page: seen.page, essais: seen.attempts, raison: seen.reason } });
  }));

  if (canReadProfile) {
    server.registerTool("lire_profil", {
      title: "Mémoire du propriétaire",
      description: "À appeler juste après etat_daily. Goûts, sujets à éviter, projets, appareils, avis sur les innovations et titres gardés, tels que le propriétaire les a confirmés. Sert à choisir les sujets et à expliquer pourquoi ils le concernent.",
      inputSchema: {},
      ...read("profile:read"),
    }, guarded("profile:read", "lecture de la mémoire", async () => answer(await profileForChatgpt())));
  }
  if (canSuggest) {
    server.registerTool("proposer_memoire", {
      title: "Proposer un souvenir",
      description: "Propose des informations durables sur le propriétaire, déduites d'un fait précis. Elles restent « à confirmer » jusqu'à son accord. Ne modifie ni n'efface rien. Jamais de donnée de santé, d'adresse, d'identifiant ni d'information sur une autre personne.",
      inputSchema: {
        elements: z.array(z.object({
          categorie: z.enum(MEMORY_CATEGORY_KEYS).describe(Object.entries(MEMORY_CATEGORIES).map(([k, v]) => `${k} : ${v}`).join(", ")),
          texte: z.string().min(2).max(MEMORY_TEXT_MAX),
          raison: z.string().min(2).max(300).describe("Le fait précis qui te le fait penser"),
        })).min(1).max(5),
      },
      ...write("profile:suggest"),
    }, guarded("profile:suggest", "proposition de souvenir", async ({ elements }: { elements: Parameters<typeof suggestMemory>[0] }) => {
      const result = await suggestMemory(elements);
      if (result.ajoutees.length) await syncMemoryCopy().catch(() => {});
      return answer({ ...result, suite: "Le propriétaire les verra dans DAILY, page Ma mémoire. Ne les traite pas comme confirmées." });
    }));
  }

  return server;
}
