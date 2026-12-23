import "server-only";
import { listEditions, loadBriefing } from "./briefings";
import { databaseConfigured, db, DatabaseUnavailable } from "./db/client";
import { loadInnovations } from "./innovations";
import { classifyProposals, type Decision, type DecisionKind, type EditionRefs } from "./innovation-proposals";
import type { Innovation, InnovationProject } from "./schema/innovation";
import { logChange } from "./records-store";
import { getStore } from "./store";
import { todayParis } from "./time";

/**
 * Décisions du propriétaire sur les propositions d'innovations, enregistrées en base
 * (jamais dans le dépôt de données : ce sont des préférences personnelles, pas du contenu publié).
 */

type DecisionRow = { item_id: string; decision: DecisionKind; decided_at: string | Date; edition_date: string };

function toDecision(row: DecisionRow): Decision {
  return { itemId: row.item_id, decision: row.decision, decidedAt: new Date(row.decided_at).toISOString(), editionDate: row.edition_date };
}

/** Garde ou archive une fiche ; une nouvelle décision remplace la précédente. */
export async function decide(project: InnovationProject, id: string, decision: DecisionKind, editionDate: string): Promise<Decision> {
  const d = await db();
  const rows = await d.query<DecisionRow>(
    `INSERT INTO innovation_decisions (project, item_id, decision, decided_at, edition_date)
     VALUES ($1, $2, $3, now(), $4)
     ON CONFLICT (project, item_id) DO UPDATE SET decision = EXCLUDED.decision, decided_at = EXCLUDED.decided_at, edition_date = EXCLUDED.edition_date
     RETURNING item_id, decision, decided_at, edition_date`,
    [project, id, decision, editionDate],
  );
  await logChange(project, `${id}|decision`, decision);
  return toDecision(rows[0]);
}

/** Retire la décision : la fiche redevient une proposition (du jour, ou archivée automatiquement si elle date d'avant). */
export async function undecide(project: InnovationProject, id: string): Promise<boolean> {
  const d = await db();
  const rows = await d.query(`DELETE FROM innovation_decisions WHERE project = $1 AND item_id = $2 RETURNING item_id`, [project, id]);
  if (rows.length) await logChange(project, `${id}|decision`, null);
  return rows.length > 0;
}

export async function decisions(project: InnovationProject): Promise<Decision[]> {
  const d = await db();
  const rows = await d.query<DecisionRow>(`SELECT item_id, decision, decided_at, edition_date FROM innovation_decisions WHERE project = $1 ORDER BY decided_at DESC`, [project]);
  return rows.map(toDecision);
}

/* ---------- Données de la page des propositions ---------- */

export const PROPOSAL_WINDOW = 30;

export type ProposalData = {
  today: string;
  /** Fiches utiles au tableau (proposées dans la fenêtre ou décidées), pas toute la base. */
  items: Innovation[];
  editions: EditionRefs[];
  decisions: Decision[];
  /** Message si les décisions ne peuvent pas être lues ou enregistrées ; la page reste consultable. */
  dbError: string | null;
  storeError: string | null;
};

/** Relit les dernières éditions et les décisions pour construire les propositions d'un projet. */
export async function loadProposalData(project: InnovationProject, all?: Innovation[]): Promise<ProposalData> {
  const today = todayParis();
  const items = all ?? (await loadInnovations(project)).file.items;
  const key = project === "dars" ? "darsInnovations" : "lastSunInnovations";

  let editions: EditionRefs[] = [];
  let storeError: string | null = null;
  try {
    const dates = (await listEditions()).slice(0, PROPOSAL_WINDOW);
    const updates = (await getStore().index()).updates;
    const loaded = await Promise.all(dates.map(async (date) => ({ date, outcome: await loadBriefing(date, updates[date] ?? []).catch(() => null) })));
    editions = loaded.flatMap(({ date, outcome }) => (outcome?.ok && outcome.value.briefing.status !== "draft" ? [{ date, refs: outcome.value.briefing[key].map((r) => ({ id: r.id, note: r.note, isNew: r.isNew })) }] : []));
  } catch {
    storeError = "Les briefings précédents n'ont pas pu être relus : les archives automatiques peuvent être incomplètes.";
  }

  let saved: Decision[] = [];
  let dbError: string | null = null;
  if (!databaseConfigured()) dbError = new DatabaseUnavailable().message;
  else {
    try {
      saved = await decisions(project);
    } catch (error) {
      dbError = error instanceof DatabaseUnavailable ? error.message : "Base de données injoignable : vos choix ne peuvent pas être lus ni enregistrés pour le moment.";
    }
  }

  // Seules les fiches proposées ou décidées sont envoyées au navigateur.
  const board = classifyProposals({ items, editions, decisions: saved, today });
  const ids = new Set([...board.today, ...board.kept, ...board.archives.flatMap((g) => g.items), ...board.rejected].map((p) => p.item.id));
  return { today, items: items.filter((i) => ids.has(i.id)), editions, decisions: saved, dbError, storeError };
}
