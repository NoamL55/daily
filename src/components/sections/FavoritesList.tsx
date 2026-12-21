"use client";

import Link from "next/link";
import { Bookmark, BookmarkX, Smartphone } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { Chip, Empty } from "@/components/ui/Card";
import { Photo } from "@/components/ui/Photo";
import { FAVORITES_KEY, readFavorites, subscribeFavorites, toggleFavorite, type Favorite } from "@/lib/favorites";
import type { Tone } from "@/lib/nav";
import { formatDay, formatLongDate } from "@/lib/time";

const EMPTY: Favorite[] = [];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Instantané mis en cache : la même référence tant que le contenu enregistré ne change pas. */
let cache: { raw: string | null; list: Favorite[] } = { raw: null, list: EMPTY };
function snapshot(): Favorite[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(FAVORITES_KEY);
  } catch {
    raw = null;
  }
  if (raw !== cache.raw) {
    // Liens internes uniquement : ni adresse externe, ni « //hôte ».
    cache = { raw, list: readFavorites().filter((f) => typeof f.title === "string" && typeof f.date === "string" && !f.href.startsWith("//") && !f.href.includes("\\")) };
  }
  return cache.list;
}
const serverSnapshot = () => EMPTY;

const noop = () => () => {};
function useHydrated(): boolean {
  return useSyncExternalStore(noop, () => true, () => false);
}

const TONES: Record<string, Tone> = { Monde: "news", France: "news", Paris: "news", "Tech & IA": "tech", PSG: "psg" };

function sectionOf(f: Favorite): string {
  return typeof f.section === "string" && f.section.trim() ? f.section : "Autres";
}

function FavoriteCard({ favorite }: { favorite: Favorite }) {
  const section = sectionOf(favorite);
  const image = typeof favorite.image === "string" && /^https:\/\//i.test(favorite.image) ? { url: favorite.image, alt: `Illustration : ${favorite.title}` } : null;
  return (
    <article data-tone={TONES[section]} className="glass lift relative flex flex-col overflow-hidden">
      <Photo image={image} credit={false} className="aspect-[16/9] w-full" fallbackLabel="Pas de vignette" />
      <div className="flex flex-1 flex-col p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Chip>{section}</Chip>
          {DATE_RE.test(favorite.date) ? <span className="text-[12.5px] capitalize text-fg3">Édition du {formatLongDate(favorite.date)}</span> : null}
        </div>
        <h2 className="editorial clamp-3 mt-2.5 text-[20px]">
          <Link href={favorite.href} className="after:absolute after:inset-0">{favorite.title}</Link>
        </h2>
        {favorite.summary ? <p className="clamp-2 mt-1.5 text-[14px] text-fg2">{favorite.summary}</p> : null}
        <div className="mt-auto flex items-center justify-between gap-3 pt-3.5">
          <span className="min-w-0 truncate text-[12.5px] text-fg3">{favorite.savedAt ? `Enregistré le ${formatDay(favorite.savedAt)}` : ""}</span>
          <button
            type="button"
            onClick={() => toggleFavorite(favorite)}
            aria-label={`Retirer « ${favorite.title} » des favoris`}
            className="pressable relative z-[1] inline-flex h-10 flex-none items-center gap-1.5 rounded-full bg-fill2 px-3.5 text-[13px] font-medium"
          >
            <BookmarkX size={15} aria-hidden />Retirer
          </button>
        </div>
      </div>
    </article>
  );
}

export function FavoritesList() {
  const hydrated = useHydrated();
  const favorites = useSyncExternalStore(subscribeFavorites, snapshot, serverSnapshot);
  const [filter, setFilter] = useState<string | null>(null);

  const device = (
    <p className="flex items-start gap-2 px-2 text-[13px] text-fg3">
      <Smartphone size={15} className="mt-0.5 flex-none" aria-hidden />
      <span>Les favoris sont enregistrés sur cet appareil uniquement. Ils ne sont ni envoyés au serveur ni partagés avec tes autres appareils, et disparaissent si tu effaces les données du navigateur.</span>
    </p>
  );

  if (!hydrated) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="Chargement des favoris">
        {[0, 1, 2].map((i) => <div key={i} className="skeleton h-[300px] !rounded-[var(--radius)]" />)}
      </div>
    );
  }

  if (favorites.length === 0) {
    return (
      <div className="space-y-4">
        <div className="glass materialize">
          <Empty icon={<Bookmark size={28} />} title="Aucun favori pour l'instant" className="py-12">
            Touche le signet d'un article pour le retrouver ici, même après plusieurs éditions.
            <span className="mt-4 block"><Link href="/" className="pressable inline-flex h-10 items-center rounded-full bg-fill2 px-4 text-[14px] font-medium text-fg">Voir le briefing du jour</Link></span>
          </Empty>
        </div>
        {device}
      </div>
    );
  }

  const counts = new Map<string, number>();
  for (const f of favorites) counts.set(sectionOf(f), (counts.get(sectionOf(f)) ?? 0) + 1);
  const active = filter !== null && counts.has(filter) ? filter : null;
  const visible = active ? favorites.filter((f) => sectionOf(f) === active) : favorites;
  const tab = (key: string | null, label: string, count: number) => (
    <button
      key={key ?? "__tout"}
      type="button"
      aria-pressed={active === key}
      onClick={() => setFilter(key)}
      className={`pressable inline-flex h-10 flex-none items-center gap-1.5 rounded-full px-4 text-[14px] font-medium ${active === key ? "bg-accent text-white" : "bg-fill2 text-fg2"}`}
    >
      {label}<span className="num text-[12.5px] opacity-80">{count}</span>
    </button>
  );

  return (
    <div className="space-y-4">
      {counts.size > 1 ? (
        <div role="group" aria-label="Filtrer par rubrique" className="scroll-x no-scrollbar -mx-1 flex gap-2 px-1 py-1">
          {tab(null, "Tout", favorites.length)}
          {[...counts.entries()].map(([section, count]) => tab(section, section, count))}
        </div>
      ) : null}
      <p className="num px-2 text-[13.5px] text-fg2" role="status">
        {visible.length} {visible.length > 1 ? "favoris" : "favori"}{active ? ` dans ${active}` : ""}
      </p>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {visible.map((f) => <FavoriteCard key={`${f.date}:${f.id}`} favorite={f} />)}
      </div>
      {device}
    </div>
  );
}
