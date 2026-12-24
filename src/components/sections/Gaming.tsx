import Link from "next/link";
import { BadgeCheck, CalendarDays, CircleHelp, Clock, FlaskConical, Gamepad2, PlayCircle } from "lucide-react";
import { articleHref, readingMinutes, SECTION_META } from "@/components/sections/Articles";
import { Chip } from "@/components/ui/Card";
import { FavoriteButton } from "@/components/ui/FavoriteButton";
import { ConfirmationBadge, SourceLink } from "@/components/ui/Meta";
import { Photo } from "@/components/ui/Photo";
import type { GameInfo, Gaming, GamingArticle } from "@/lib/schema/briefing";
import { formatLongDate } from "@/lib/time";

type Kind = NonNullable<GamingArticle["kind"]>;
type Release = Gaming["releases"][number];
type TechnicalConfirmation = NonNullable<GameInfo["engineConfirmation"]>;

export const KIND_LABEL: Record<Kind, string> = {
  news: "Actualité",
  announcement: "Annonce",
  release: "Sortie",
  update: "Mise à jour",
  expansion: "Extension",
  performance: "Performances",
  studio: "Studio",
  technology: "Technologie",
  indie: "Jeu indépendant",
};

const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Vrai uniquement pour une date AAAA-MM-JJ qui existe réellement au calendrier. */
function isCalendarDay(value: string): boolean {
  if (!ISO_DAY.test(value)) return false;
  const parsed = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/** Une date précise est mise en forme ; une fenêtre (« printemps 2027 ») est reprise telle qu'annoncée. */
function releaseText(value: string): string {
  return isCalendarDay(value) ? formatLongDate(value) : value;
}

function monthLabel(key: string): string {
  const text = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${key}-01T12:00:00Z`));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Marquage d'une information technique : une hypothèse n'est jamais présentée comme un fait. */
function TechnicalBadge({ value }: { value?: TechnicalConfirmation }) {
  if (value === "official") return <Chip color="var(--ok)"><BadgeCheck size={12} aria-hidden />Confirmé par le studio</Chip>;
  if (value === "hypothesis") return <Chip color="var(--warn)"><FlaskConical size={12} aria-hidden />Hypothèse technique</Chip>;
  return <Chip color="var(--fg-3)"><CircleHelp size={12} aria-hidden />Statut non précisé</Chip>;
}

function Platforms({ platforms, onPhoto }: { platforms: string[]; onPhoto?: boolean }) {
  if (!platforms.length) return null;
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Plateformes">
      {platforms.map((platform) => (
        <li key={platform} className={`rounded-full px-2.5 py-[3px] text-[12px] font-semibold ${onPhoto ? "bg-black/45 text-white backdrop-blur-md" : "bg-fill2 text-fg2"}`}>{platform}</li>
      ))}
    </ul>
  );
}

function FactRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="well min-w-0 px-3.5 py-3">
      <dt className="text-[12.5px] text-fg3">{label}</dt>
      <dd className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5 break-words text-[14.5px] font-medium">{children}</dd>
    </div>
  );
}

/**
 * Fiche du jeu. N'affiche que ce que le briefing fournit : aucun champ absent n'est comblé.
 * `bare` retire la surface de verre pour une insertion dans une carte existante.
 */
export function GameFacts({ game, bare, className = "" }: { game: GameInfo; bare?: boolean; className?: string }) {
  const genres = game.genres ?? [];
  const technical = game.technical ?? [];
  const hasFacts = Boolean(game.title || game.platforms.length || game.releaseDate || game.studio || game.publisher || game.engine || genres.length || technical.length);
  if (!hasFacts) return null;

  return (
    <section data-tone="gaming" aria-label="Fiche du jeu" className={`${bare ? "" : "glass materialize p-5"} ${className}`}>
      <h2 className="mb-3 flex items-center gap-2">
        <span style={{ color: "var(--tone)" }} aria-hidden><Gamepad2 size={16} /></span>
        <span className="title text-[15px]">Fiche du jeu</span>
      </h2>
      {game.title ? <p className="editorial mb-3 text-[22px]">{game.title}</p> : null}
      {game.platforms.length ? <div className="mb-3"><Platforms platforms={game.platforms} /></div> : null}

      <dl className="grid gap-2.5">
        {game.releaseDate ? (
          <FactRow label="Date de sortie">
            <span>{releaseText(game.releaseDate)}</span>
            {game.releaseConfirmed ? <Chip color="var(--ok)"><BadgeCheck size={12} aria-hidden />Date officielle</Chip> : <Chip color="var(--warn)"><CircleHelp size={12} aria-hidden />Date non confirmée</Chip>}
          </FactRow>
        ) : null}
        {game.studio ? <FactRow label="Studio">{game.studio}</FactRow> : null}
        {game.publisher ? <FactRow label="Éditeur">{game.publisher}</FactRow> : null}
        {genres.length ? <FactRow label={genres.length > 1 ? "Genres" : "Genre"}>{genres.join(", ")}</FactRow> : null}
        {game.engine ? (
          <FactRow label="Moteur graphique">
            <span>{game.engine}</span>
            <TechnicalBadge value={game.engineConfirmation} />
          </FactRow>
        ) : null}
      </dl>

      {technical.length ? (
        <div className="well mt-2.5 overflow-x-auto px-3.5 py-3">
          <table className="w-full text-left text-[13.5px]">
            <caption className="mb-1.5 text-left text-[12.5px] text-fg3">Informations techniques</caption>
            <thead className="sr-only">
              <tr><th scope="col">Information</th><th scope="col">Valeur et statut</th></tr>
            </thead>
            <tbody>
              {technical.map((row, i) => (
                <tr key={`${row.label}-${i}`} className="border-t border-line align-top first:border-0">
                  <th scope="row" className="py-2 pr-3 font-normal text-fg2">{row.label}</th>
                  <td className="py-2">
                    <span className="block break-words font-medium">{row.value}</span>
                    <span className="mt-1 block"><TechnicalBadge value={row.confirmation} /></span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}

/** N'accepte qu'un identifiant extrait d'une adresse YouTube reconnue ; tout le reste devient un simple lien. */
function youtubeId(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  const host = parsed.hostname.replace(/^(www|m)\./, "");
  let candidate: string | null = null;
  if (host === "youtu.be") candidate = parsed.pathname.slice(1).split("/")[0] ?? null;
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (parsed.pathname === "/watch") candidate = parsed.searchParams.get("v");
    else {
      const m = /^\/(?:embed|shorts|live)\/([^/]+)/.exec(parsed.pathname);
      candidate = m ? m[1] : null;
    }
  }
  return candidate && /^[\w-]{11}$/.test(candidate) ? candidate : null;
}

/** Bande-annonce : lecteur YouTube sans cookie quand c'est possible, lien externe sinon. */
export function TrailerEmbed({ trailer, className = "" }: { trailer: NonNullable<GameInfo["trailer"]>; className?: string }) {
  const id = youtubeId(trailer.url);
  if (!id) {
    return (
      <a href={trailer.url} target="_blank" rel="noopener noreferrer" data-tone="gaming" className={`pressable well flex items-center gap-3 px-4 py-3.5 ${className}`}>
        <PlayCircle size={28} className="flex-none" style={{ color: "var(--tone)" }} aria-hidden />
        <span className="min-w-0">
          <span className="block min-w-0 break-words font-medium">{trailer.title}</span>
          <span className="block text-[12.5px] text-fg3">Ouvrir la bande-annonce dans un nouvel onglet</span>
        </span>
      </a>
    );
  }
  return (
    <figure className={className}>
      <div className="aspect-video overflow-hidden rounded-[var(--radius-sm)] bg-black">
        <iframe src={`https://www.youtube-nocookie.com/embed/${id}`} title={trailer.title} loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" referrerPolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-presentation" className="size-full" />
      </div>
      <figcaption className="mt-2 flex items-start gap-1.5 text-[12.5px] text-fg3">
        <PlayCircle size={14} className="mt-px flex-none" aria-hidden />
        <span className="min-w-0 break-words">{trailer.title}</span>
      </figcaption>
    </figure>
  );
}

/**
 * Grande carte magazine. `feature` l'étale en deux colonnes sur ordinateur pour varier le rythme de la grille.
 */
export function GameCard({ article, date, feature, className = "" }: { article: GamingArticle; date: string; feature?: boolean; className?: string }) {
  const game = article.game;
  const href = articleHref(date, article.id);
  const kind = article.kind ? KIND_LABEL[article.kind] : null;
  const favorite = { id: article.id, date, title: article.title, section: SECTION_META.jeux.label, href, summary: article.summary, image: article.cover?.url };

  return (
    <article data-tone="gaming" className={`glass lift materialize group relative flex flex-col overflow-hidden ${feature ? "lg:flex-row" : ""} ${className}`}>
      <div className={`relative flex-none ${feature ? "lg:w-[58%]" : ""}`}>
        <Photo image={article.cover} className={`aspect-video w-full ${feature ? "lg:aspect-auto lg:h-full lg:min-h-[340px]" : ""}`} />
        <div className="pointer-events-none absolute inset-x-3 bottom-3 flex flex-wrap items-end gap-1.5">
          {kind ? <Chip solid>{kind}</Chip> : null}
          {article.urgent ? <Chip color="var(--bad)" solid>À savoir</Chip> : null}
        </div>
      </div>

      <div className={`flex min-w-0 flex-1 flex-col p-4 ${feature ? "lg:p-6" : ""}`}>
        <div className="flex flex-wrap items-center gap-1.5">
          {article.category ? <Chip>{article.category}</Chip> : null}
          {article.confirmation && article.confirmation !== "official" ? <ConfirmationBadge value={article.confirmation} /> : null}
        </div>
        {game?.title ? <p className="mt-2.5 text-[12.5px] font-semibold" style={{ color: "color-mix(in srgb, var(--tone) 75%, var(--fg))" }}>{game.title}</p> : null}
        <h3 className={`editorial ${game?.title ? "mt-1" : "mt-2.5"} ${feature ? "text-[24px] lg:text-[32px]" : "text-[22px]"}`}>
          <Link href={href} className="after:absolute after:inset-0">{article.title}</Link>
        </h3>
        <p className={`mt-1.5 text-fg2 ${feature ? "text-[14.5px] lg:text-[15.5px]" : "text-[14px]"}`}>{article.subtitle ?? article.summary}</p>

        {game?.platforms.length ? <div className="mt-3"><Platforms platforms={game.platforms} /></div> : null}
        {game?.releaseDate ? (
          <p className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-fg2">
            <CalendarDays size={14} className="flex-none text-fg3" aria-hidden />
            <span>Sortie : {releaseText(game.releaseDate)}</span>
            <span className="text-fg3">{game.releaseConfirmed ? "date officielle" : "date non confirmée"}</span>
          </p>
        ) : null}

        <div className="mt-auto flex items-center justify-between gap-3 pt-3">
          <span className="inline-flex items-center gap-1.5 text-[12.5px] text-fg3"><Clock size={13} aria-hidden />{readingMinutes(article)} min</span>
          <span className="relative z-[1]"><FavoriteButton item={favorite} /></span>
        </div>
      </div>
    </article>
  );
}

function ReleaseItem({ release, dated }: { release: Release; dated: boolean }) {
  const day = dated ? Number(release.date.slice(8, 10)) : null;
  return (
    <li className="well flex min-w-0 gap-3.5 p-2.5">
      <Photo image={release.cover} credit={false} small fallbackLabel={`Pas de jaquette pour ${release.title}`} className="aspect-[3/4] w-[78px] flex-none rounded-[calc(var(--radius-sm)-4px)] sm:w-[92px]" />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 py-0.5">
        <div className="flex items-start justify-between gap-2">
          <h4 className="min-w-0 break-words text-[15.5px] font-semibold leading-snug">{release.title}</h4>
          {day !== null ? <span className="num display flex-none text-[26px]" style={{ color: "color-mix(in srgb, var(--tone) 72%, var(--fg))" }} aria-hidden>{day}</span> : null}
        </div>
        <p className="text-[13px] text-fg2">{releaseText(release.date)}</p>
        {release.studio ? <p className="min-w-0 break-words text-[12.5px] text-fg3">{release.studio}</p> : null}
        <Platforms platforms={release.platforms} />
        <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-1">
          {release.confirmed ? <Chip color="var(--ok)"><BadgeCheck size={12} aria-hidden />Date confirmée</Chip> : <Chip color="var(--warn)"><CircleHelp size={12} aria-hidden />Fenêtre annoncée</Chip>}
          <SourceLink source={release.source} />
        </div>
      </div>
    </li>
  );
}

/** Prochaines sorties, groupées par mois quand la date est précise, sinon rangées sous « Date à préciser ». */
export function ReleaseCalendar({ releases }: { releases: Release[] }) {
  if (!releases.length) return null;
  const dated = releases.filter((r) => isCalendarDay(r.date)).sort((a, b) => a.date.localeCompare(b.date));
  const undated = releases.filter((r) => !isCalendarDay(r.date));
  const months = new Map<string, Release[]>();
  for (const release of dated) {
    const key = release.date.slice(0, 7);
    months.set(key, [...(months.get(key) ?? []), release]);
  }
  const groups: Array<{ key: string; label: string; items: Release[]; dated: boolean }> = [
    ...[...months.entries()].map(([key, items]) => ({ key, label: monthLabel(key), items, dated: true })),
    ...(undated.length ? [{ key: "a-preciser", label: "Date à préciser", items: undated, dated: false }] : []),
  ];

  return (
    <div data-tone="gaming" className="space-y-4 md:space-y-5">
      {groups.map((group, i) => (
        <section key={group.key} aria-label={group.label} className="glass materialize p-4 md:p-5" style={{ "--i": i } as React.CSSProperties}>
          <h3 className="mb-3 flex items-center gap-2 px-1">
            <span className="title text-[17px]">{group.label}</span>
            <span className="num rounded-full bg-fill2 px-2 py-0.5 font-mono text-[12px] text-fg3">{group.items.length}</span>
          </h3>
          <ul className="grid gap-2.5 sm:grid-cols-2 2xl:grid-cols-3">
            {group.items.map((release) => <ReleaseItem key={release.id} release={release} dated={group.dated} />)}
          </ul>
        </section>
      ))}
    </div>
  );
}
