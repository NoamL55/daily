import { importRecords, readLocal, setRecord, subscribeRecords } from "./records-client";
import type { Records } from "./records";

export type Favorite = { id: string; date: string; title: string; section: string; href: string; summary?: string; image?: string; savedAt: string };

/** Ancien emplacement, propre à un appareil : repris une fois, puis laissé en place. */
export const FAVORITES_KEY = "daily.favorites.v1";
const IMPORTED_KEY = "daily.favorites.imported";
const keyOf = (f: Pick<Favorite, "id" | "date">) => `${f.date}:${f.id}`;
const valid = (f: unknown): f is Favorite => {
  const x = f as Favorite | null;
  return Boolean(x && typeof x.id === "string" && typeof x.title === "string" && typeof x.date === "string" && typeof x.href === "string" && x.href.startsWith("/") && !x.href.startsWith("//") && !x.href.includes("\\"));
};

/** Les favoris déjà posés sur cet appareil rejoignent la liste commune. Aucun n'est effacé. */
export function adoptOldFavorites() {
  try {
    if (localStorage.getItem(IMPORTED_KEY)) return;
    const old = JSON.parse(localStorage.getItem(FAVORITES_KEY) || "[]") as unknown[];
    const items: Records = {};
    for (const f of Array.isArray(old) ? old : []) if (valid(f)) items[keyOf(f)] = { value: f, at: Number.isNaN(Date.parse(f.savedAt)) ? new Date(0).toISOString() : new Date(f.savedAt).toISOString() };
    importRecords("favorites", items);
    localStorage.setItem(IMPORTED_KEY, "1");
  } catch {
    // Stockage illisible : rien n'est repris, rien n'est perdu.
  }
}

let cache: { from: Records | null; list: Favorite[] } = { from: null, list: [] };
export function readFavorites(): Favorite[] {
  if (typeof window === "undefined") return cache.list;
  const { records } = readLocal("favorites");
  if (records !== cache.from) cache = { from: records, list: Object.values(records).map((r) => r.value).filter(valid).sort((a, b) => b.savedAt.localeCompare(a.savedAt)) };
  return cache.list;
}

export function toggleFavorite(fav: Omit<Favorite, "savedAt">): boolean {
  const key = keyOf(fav);
  const saved = Boolean(readLocal("favorites").records[key]?.value);
  const { id, date, title, section, href, summary, image } = fav;
  setRecord("favorites", key, saved ? null : { id, date, title, section, href, summary: summary?.slice(0, 3000), image, savedAt: new Date().toISOString() });
  return !saved;
}

export const subscribeFavorites = subscribeRecords;
