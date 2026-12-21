export type Favorite = { id: string; date: string; title: string; section: string; href: string; summary?: string; image?: string; savedAt: string };

export const FAVORITES_KEY = "daily.favorites.v1";
const EVENT = "daily:favorites";

export function readFavorites(): Favorite[] {
  if (typeof window === "undefined") return [];
  try {
    const value = JSON.parse(localStorage.getItem(FAVORITES_KEY) || "[]");
    return Array.isArray(value) ? value.filter((f) => f && typeof f.id === "string" && typeof f.href === "string" && f.href.startsWith("/")) : [];
  } catch {
    return [];
  }
}

export function toggleFavorite(fav: Omit<Favorite, "savedAt">): boolean {
  const list = readFavorites();
  const key = `${fav.date}:${fav.id}`;
  const index = list.findIndex((f) => `${f.date}:${f.id}` === key);
  if (index >= 0) list.splice(index, 1);
  else list.unshift({ ...fav, savedAt: new Date().toISOString() });
  localStorage.setItem(FAVORITES_KEY, JSON.stringify(list.slice(0, 500)));
  window.dispatchEvent(new Event(EVENT));
  return index < 0;
}

export function subscribeFavorites(callback: () => void): () => void {
  window.addEventListener(EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}
