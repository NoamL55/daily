"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { mergeRecords, type Records, type Scope } from "./records";

/**
 * Copie locale des données partagées, utilisable hors connexion.
 * Un changement s'applique tout de suite, attend dans `pending`, puis part dès que le réseau et la session le permettent.
 */
type State = { records: Records; pending: string[]; synced: string | null };
export type SyncStatus = "local" | "ok" | "waiting";
const EMPTY: State = { records: {}, pending: [], synced: null };
const storageKey = (scope: Scope) => `daily.records.${scope}.v1`;

const cache = new Map<Scope, { raw: string | null; state: State }>();
const listeners = new Set<() => void>();
const status = new Map<Scope, SyncStatus>();
const running = new Map<Scope, Promise<void>>();
const timers = new Map<Scope, ReturnType<typeof setTimeout>>();
const lastRun = new Map<Scope, number>();

export function readLocal(scope: Scope): State {
  if (typeof window === "undefined") return EMPTY;
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(storageKey(scope));
  } catch {}
  const known = cache.get(scope);
  if (known && known.raw === raw) return known.state;
  let state = EMPTY;
  try {
    const v = JSON.parse(raw ?? "null") as State | null;
    if (v && typeof v.records === "object" && Array.isArray(v.pending)) state = { ...EMPTY, ...v };
  } catch {}
  cache.set(scope, { raw, state });
  return state;
}
function writeLocal(scope: Scope, state: State) {
  const raw = JSON.stringify(state);
  try {
    localStorage.setItem(storageKey(scope), raw);
    cache.set(scope, { raw, state });
  } catch {
    // Stockage plein ou interdit : la valeur reste valable pour cette visite et part quand même au serveur.
    let current: string | null = null;
    try {
      current = localStorage.getItem(storageKey(scope));
    } catch {}
    cache.set(scope, { raw: current, state });
  }
  for (const l of listeners) l();
}

export function subscribeRecords(callback: () => void): () => void {
  listeners.add(callback);
  window.addEventListener("storage", callback);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("storage", callback);
  };
}

export function setRecord(scope: Scope, key: string, value: unknown, delay = 400) {
  const s = readLocal(scope);
  writeLocal(scope, { ...s, records: { ...s.records, [key]: { value, at: new Date().toISOString() } }, pending: [...new Set([...s.pending, key])] });
  const t = timers.get(scope);
  if (t) clearTimeout(t);
  timers.set(scope, setTimeout(() => void syncRecords(scope), delay));
}

/** Ajoute des valeurs déjà présentes sur l'appareil (reprise des anciens favoris) sans écraser une valeur plus récente. */
export function importRecords(scope: Scope, items: Records) {
  const s = readLocal(scope);
  const fresh = Object.keys(items).filter((k) => !s.records[k]);
  if (fresh.length) writeLocal(scope, { ...s, records: { ...Object.fromEntries(fresh.map((k) => [k, items[k]])), ...s.records }, pending: [...new Set([...s.pending, ...fresh])] });
}

async function exchange(scope: Scope) {
  const url = `/api/v1/records/${scope}`;
  const sent = readLocal(scope);
  const keys = sent.pending.filter((k) => sent.records[k]).slice(0, 600);
  const res = await fetch(url, keys.length ? { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ changes: keys.map((key) => ({ key, ...sent.records[key] })) }) } : { cache: "no-store" });
  if (!res.ok) throw new Error(String(res.status));
  const body = (await res.json()) as { available: boolean; records: Records };
  if (!body.available) {
    status.set(scope, "local");
    return;
  }
  // Un réglage modifié pendant l'échange reste à envoyer.
  const now = readLocal(scope);
  const pending = now.pending.filter((k) => !keys.includes(k) || now.records[k]?.at !== sent.records[k]?.at);
  status.set(scope, "ok");
  writeLocal(scope, { records: mergeRecords(now.records, body.records, pending), pending, synced: new Date().toISOString() });
  if (pending.length) await exchange(scope);
}

export function syncRecords(scope: Scope): Promise<void> {
  const current = running.get(scope);
  if (current) return current.then(() => (readLocal(scope).pending.length && status.get(scope) === "ok" ? syncRecords(scope) : undefined));
  lastRun.set(scope, Date.now());
  const run = exchange(scope)
    .catch(() => void status.set(scope, "waiting"))
    .finally(() => {
      running.delete(scope);
      for (const l of listeners) l();
    });
  running.set(scope, run);
  return run;
}

export function useRecords(scope: Scope) {
  const state = useSyncExternalStore(subscribeRecords, () => readLocal(scope), () => EMPTY);
  const sync = useSyncExternalStore(subscribeRecords, () => status.get(scope) ?? "waiting", () => "waiting" as SyncStatus);
  useEffect(() => {
    if (Date.now() - (lastRun.get(scope) ?? 0) > 5_000) void syncRecords(scope);
    const back = () => {
      if (document.visibilityState === "visible" && Date.now() - (lastRun.get(scope) ?? 0) > 10_000) void syncRecords(scope);
    };
    const online = () => void syncRecords(scope);
    document.addEventListener("visibilitychange", back);
    window.addEventListener("online", online);
    return () => {
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("online", online);
    };
  }, [scope]);
  const set = useCallback((key: string, value: unknown, delay?: number) => setRecord(scope, key, value, delay), [scope]);
  return { records: state.records, pending: state.pending.length, status: sync, synced: state.synced, set };
}
