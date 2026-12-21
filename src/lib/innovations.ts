import "server-only";
import { mergePatch } from "./schema/merge";
import { INNOVATION_SCHEMA_VERSION, InnovationSchema, innovationKey, validateInnovationFile, type Innovation, type InnovationFile, type InnovationProject } from "./schema/innovation";
import { findSecrets, parseJson } from "./schema/validate";
import { getStore } from "./store";
import { todayParis } from "./time";

export type InnovationLoad = { file: InnovationFile; errors: string[] };

function emptyFile(project: InnovationProject): InnovationFile {
  return { schemaVersion: INNOVATION_SCHEMA_VERSION, project, updatedAt: new Date(0).toISOString(), items: [] };
}

/** Lit la base d'un projet. Un fichier absent = base vide ; un fichier invalide = base vide + erreurs affichées. */
export async function loadInnovations(project: InnovationProject): Promise<InnovationLoad> {
  const raw = await getStore().readInnovations(project);
  if (raw === null) return { file: emptyFile(project), errors: [] };
  const json = parseJson(raw);
  if (!json.ok) return { file: emptyFile(project), errors: json.errors };
  const checked = validateInnovationFile(json.data);
  if (!checked.ok) return { file: emptyFile(project), errors: checked.errors };
  if (checked.data.project !== project) return { file: emptyFile(project), errors: [`Le champ project (${checked.data.project}) ne correspond pas au fichier (${project})`] };
  return { file: checked.data, errors: [] };
}

export type UpsertResult = { ok: true; created: string[]; updated: string[]; unchanged: string[]; total: number } | { ok: false; errors: string[] };

/**
 * Ajoute ou actualise des fiches sans jamais créer de doublon :
 * une fiche de même identifiant, ou de même nom, est mise à jour.
 */
export async function upsertInnovations(project: InnovationProject, incoming: unknown, actor: string): Promise<UpsertResult> {
  if (!Array.isArray(incoming) || !incoming.length) return { ok: false, errors: ["Champ items attendu : tableau non vide de fiches"] };
  const secrets = findSecrets(JSON.stringify(incoming));
  if (secrets.length) return { ok: false, errors: secrets.map((s) => `Contenu refusé : semble contenir un secret (${s})`) };
  const current = await loadInnovations(project);
  if (current.errors.length) return { ok: false, errors: ["La base existante est invalide, la corriger d'abord", ...current.errors] };

  const items = [...current.file.items];
  const created: string[] = [];
  const updated: string[] = [];
  const unchanged: string[] = [];
  const errors: string[] = [];
  const today = todayParis();

  for (const [n, raw] of incoming.entries()) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      errors.push(`items.${n} : objet attendu`);
      continue;
    }
    const patch = raw as Record<string, unknown>;
    const byId = typeof patch.id === "string" ? items.findIndex((i) => i.id === patch.id) : -1;
    const byName = byId < 0 && typeof patch.name === "string" ? items.findIndex((i) => innovationKey(i.name) === innovationKey(patch.name as string)) : -1;
    const index = byId >= 0 ? byId : byName;
    if (index >= 0) {
      const before = items[index];
      // On garde l'identifiant et la date de découverte d'origine ; un changement d'état est journalisé.
      // Le journal des états est cumulatif : on ajoute les nouvelles lignes, on n'en efface jamais.
      const incomingHistory = Array.isArray(patch.history) ? (patch.history as unknown[]) : [];
      const seen = new Set(before.history.map((h) => JSON.stringify([h.date, h.status, h.note])));
      const addedHistory = incomingHistory.filter((h) => {
        const e = h as { date?: unknown; status?: unknown; note?: unknown } | null;
        return !seen.has(JSON.stringify([e?.date, e?.status, e?.note]));
      });
      const merged = mergePatch(before, { ...patch, id: before.id, discoveredAt: before.discoveredAt, history: [...before.history, ...addedHistory] }) as Record<string, unknown>;
      const parsed = InnovationSchema.safeParse(merged);
      if (!parsed.success) {
        errors.push(...parsed.error.issues.map((i) => `items.${n}.${i.path.join(".")} : ${i.message}`));
        continue;
      }
      let next: Innovation = parsed.data;
      if (JSON.stringify({ ...next, updatedAt: null }) === JSON.stringify({ ...before, updatedAt: null })) {
        unchanged.push(before.id);
        continue;
      }
      if (next.status !== before.status && !addedHistory.length) {
        next = { ...next, history: [...next.history, { date: today, status: next.status, note: `État modifié par ${actor}` }] };
      }
      items[index] = { ...next, updatedAt: typeof patch.updatedAt === "string" ? next.updatedAt : today };
      updated.push(before.id);
    } else {
      const parsed = InnovationSchema.safeParse(patch);
      if (!parsed.success) {
        errors.push(...parsed.error.issues.map((i) => `items.${n}.${i.path.join(".")} : ${i.message}`));
        continue;
      }
      items.push(parsed.data);
      created.push(parsed.data.id);
    }
  }
  if (errors.length) return { ok: false, errors };
  if (!created.length && !updated.length) return { ok: true, created, updated, unchanged, total: items.length };

  const file: InnovationFile = { ...current.file, schemaVersion: INNOVATION_SCHEMA_VERSION, project, updatedAt: new Date().toISOString(), items };
  const checked = validateInnovationFile(file);
  if (!checked.ok) return { ok: false, errors: checked.errors };
  await getStore().writeInnovations(project, `${JSON.stringify(file, null, 2)}\n`, `innovations(${project}): ${created.length} ajout(s), ${updated.length} actualisation(s) via ${actor}`);
  return { ok: true, created, updated, unchanged, total: items.length };
}
