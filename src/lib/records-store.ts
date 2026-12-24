import "server-only";
import { db } from "./db/client";
import { clampAt, cleanValue, type Change, type Records, type Scope } from "./records";

/** Lecture et écriture des données personnelles partagées. Table : user_records, historique : user_record_log. */
const LOG_PER_KEY = 60;
type Row = { key: string; value: unknown; at: string | Date; kept?: boolean };
const iso = (v: string | Date) => new Date(v).toISOString();
const parse = (v: unknown) => {
  if (typeof v !== "string") return v ?? null;
  // Selon le pilote, une chaîne JSONB arrive décodée ou non.
  try {
    return JSON.parse(v);
  } catch {
    return v;
  }
};

export async function readRecords(scope: Scope): Promise<Records> {
  const rows = await (await db()).query<Row>(`SELECT key, value, at FROM user_records WHERE scope=$1`, [scope]);
  return Object.fromEntries(rows.map((r) => [r.key, { value: parse(r.value), at: iso(r.at) }]));
}

export async function logChange(scope: string, key: string, value: unknown, at = new Date().toISOString(), kept = true): Promise<void> {
  const d = await db();
  await d.query(`INSERT INTO user_record_log (scope, key, value, at, kept) VALUES ($1, $2, $3::jsonb, $4, $5)`, [scope, key, JSON.stringify(value ?? null), at, kept]);
  await d.query(`DELETE FROM user_record_log WHERE scope=$1 AND key=$2 AND id NOT IN (SELECT id FROM user_record_log WHERE scope=$1 AND key=$2 ORDER BY id DESC LIMIT ${LOG_PER_KEY})`, [scope, key]);
}

/** Enregistre chaque changement s'il est plus récent. Une valeur dépassée est gardée dans l'historique, jamais jetée. */
export async function writeRecords(scope: Scope, changes: Change[], now = Date.now()): Promise<{ records: Records; refused: string[] }> {
  const d = await db();
  const refused: string[] = [];
  for (const change of changes) {
    const value = cleanValue(scope, change.key, change.value);
    if (value === undefined) {
      refused.push(change.key);
      continue;
    }
    const at = clampAt(change.at, now);
    const json = JSON.stringify(value);
    // L'effacement laisse une trace (valeur nulle) : un appareil en retard ne fait pas réapparaître un favori retiré.
    const rows = await d.query(
      `INSERT INTO user_records (scope, key, value, at) VALUES ($1, $2, $3::jsonb, $4)
       ON CONFLICT (scope, key) DO UPDATE SET value=EXCLUDED.value, at=EXCLUDED.at
       WHERE user_records.at <= EXCLUDED.at AND user_records.value IS DISTINCT FROM EXCLUDED.value RETURNING key`,
      [scope, change.key, json, at],
    );
    if (rows.length && scope === "memoire" && value === null) {
      // Une information personnelle supprimée l'est vraiment : son texte quitte aussi l'historique. Seule reste la marque de retrait.
      await d.query(`DELETE FROM user_record_log WHERE scope=$1 AND key=$2`, [scope, change.key]);
    } else if (rows.length) await logChange(scope, change.key, value, at);
    else if (scope !== "memoire") {
      const same = await d.query(`SELECT 1 FROM user_records WHERE scope=$1 AND key=$2 AND value IS NOT DISTINCT FROM $3::jsonb`, [scope, change.key, json]);
      if (!same.length) await logChange(scope, change.key, value, at, false);
    }
  }
  return { records: await readRecords(scope), refused };
}

export type HistoryLine = { field: string; value: unknown; at: string; kept: boolean };
/** Historique d'une fiche : décisions, priorité, suivi et notes. */
export async function itemHistory(scope: Scope, id: string): Promise<HistoryLine[]> {
  const rows = await (await db()).query<Row>(`SELECT key, value, at, kept FROM user_record_log WHERE scope=$1 AND key = ANY($2) ORDER BY id DESC LIMIT 120`, [scope, ["decision", "priority", "stage", "note"].map((f) => `${id}|${f}`)]);
  return rows.map((r) => ({ field: r.key.slice(r.key.indexOf("|") + 1), value: parse(r.value), at: iso(r.at), kept: r.kept !== false }));
}
