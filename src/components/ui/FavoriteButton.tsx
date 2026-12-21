"use client";

import { Bookmark } from "lucide-react";
import { useSyncExternalStore } from "react";
import { readFavorites, subscribeFavorites, toggleFavorite, type Favorite } from "@/lib/favorites";

let snapshotCache: { raw: string; keys: Set<string> } = { raw: "", keys: new Set() };
function snapshot(): Set<string> {
  const raw = typeof window === "undefined" ? "" : (localStorage.getItem("daily.favorites.v1") ?? "");
  if (raw !== snapshotCache.raw) snapshotCache = { raw, keys: new Set(readFavorites().map((f) => `${f.date}:${f.id}`)) };
  return snapshotCache.keys;
}
const EMPTY = new Set<string>();

export function FavoriteButton({ item, onPhoto, withLabel }: { item: Omit<Favorite, "savedAt">; onPhoto?: boolean; withLabel?: boolean }) {
  const keys = useSyncExternalStore(subscribeFavorites, snapshot, () => EMPTY);
  const saved = keys.has(`${item.date}:${item.id}`);
  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={saved ? "Retirer des favoris" : "Ajouter aux favoris"}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleFavorite(item);
      }}
      className={`pressable inline-flex flex-none items-center justify-center gap-1.5 rounded-full text-[13px] font-medium ${withLabel ? "h-10 px-4" : "size-9"} ${onPhoto ? "bg-black/40 text-white backdrop-blur-md" : "bg-fill2 text-fg"}`}
    >
      <Bookmark size={16} fill={saved ? "currentColor" : "none"} style={saved ? { color: "var(--gold)" } : undefined} aria-hidden />
      {withLabel ? (saved ? "Enregistré" : "Enregistrer") : null}
    </button>
  );
}
