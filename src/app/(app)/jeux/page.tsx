import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, ChevronRight, Clapperboard, FlaskConical, Gamepad2, Gauge, Newspaper } from "lucide-react";
import { ChartEngine } from "@/components/charts/ChartEngine";
import { ArticleHero, articleHref } from "@/components/sections/Articles";
import { GameCard, KIND_LABEL, ReleaseCalendar, TrailerEmbed } from "@/components/sections/Gaming";
import { Card, Empty, PageTitle } from "@/components/ui/Card";
import { FreshnessChip } from "@/components/ui/Meta";
import type { GamingArticle } from "@/lib/schema/briefing";
import { withEdition } from "@/lib/nav";
import { pageEdition, type PageSearch } from "@/lib/page";
import { formatLongDate } from "@/lib/time";

export const metadata: Metadata = { title: "Jeux vidéo" };

type Kind = NonNullable<GamingArticle["kind"]>;

function hasContent(article: GamingArticle): boolean {
  return article.title.trim().length > 0 && article.summary.trim().length > 0;
}

function isKind(value: string): value is Kind {
  return Object.prototype.hasOwnProperty.call(KIND_LABEL, value);
}

function SectionHeading({ id, icon, title, count }: { id: string; icon: React.ReactNode; title: string; count: number }) {
  return (
    <h2 id={id} className="mb-3 flex items-center gap-2.5 px-1">
      <span className="grid size-8 flex-none place-items-center rounded-[10px]" style={{ background: "color-mix(in srgb, var(--tone) 20%, transparent)", color: "var(--tone)" }} aria-hidden>{icon}</span>
      <span className="title text-[19px]">{title}</span>
      <span className="num rounded-full bg-fill2 px-2 py-0.5 font-mono text-[12px] text-fg3">{count}</span>
    </h2>
  );
}

export default async function GamingPage({ searchParams }: { searchParams: PageSearch }) {
  const { briefing, archiveDate, params } = await pageEdition(searchParams);

  if (!briefing) {
    return (
      <div data-tone="gaming">
        <PageTitle title="Jeux vidéo" tone="gaming" />
        <Card tone="gaming">
          <Empty icon={<Gamepad2 size={26} />} title="Aucune édition disponible">
            {archiveDate ? "Aucun briefing valide n'existe pour cette date." : "Aucun briefing valide n'a encore été publié. L'actualité du jeu vidéo apparaîtra ici dès la prochaine publication."}
          </Empty>
        </Card>
      </div>
    );
  }

  const gaming = briefing.gaming;
  const date = briefing.date;
  const articles = gaming.articles.filter(hasContent);

  /* Filtres : uniquement des valeurs réellement présentes dans l'édition. */
  const kinds = (Object.keys(KIND_LABEL) as Kind[]).filter((k) => articles.some((a) => a.kind === k));
  const platforms = [...new Set(articles.flatMap((a) => a.game?.platforms ?? []).map((p) => p.trim()).filter(Boolean))];
  const rawKind = typeof params.type === "string" ? params.type : null;
  const kind = rawKind && isKind(rawKind) && kinds.includes(rawKind) ? rawKind : null;
  const rawPlatform = typeof params.plateforme === "string" ? params.plateforme : null;
  const platform = rawPlatform && platforms.includes(rawPlatform) ? rawPlatform : null;

  const onPlatform = (a: GamingArticle, p: string | null) => p === null || (a.game?.platforms ?? []).some((x) => x.trim() === p);
  const ofKind = (a: GamingArticle, k: Kind | null) => k === null || a.kind === k;
  const filtered = articles.filter((a) => ofKind(a, kind) && onPlatform(a, platform));

  const hrefFor = (k: Kind | null, p: string | null) => {
    const query = [k ? `type=${encodeURIComponent(k)}` : null, p ? `plateforme=${encodeURIComponent(p)}` : null].filter(Boolean).join("&");
    return withEdition(query ? `/jeux?${query}` : "/jeux", archiveDate);
  };

  const lead = filtered.find((a) => a.importance === "lead") ?? null;
  const rest = filtered.filter((a) => a !== lead);
  const trailers = filtered.filter((a) => a.game?.trailer);
  const hasAnything = articles.length + gaming.releases.length + gaming.charts.length > 0;

  const pill = "glass-clear pressable inline-flex h-10 flex-none items-center gap-2 !rounded-full px-4 text-[14px] font-semibold";
  const pillStyle = (active: boolean): React.CSSProperties => (active ? { background: "color-mix(in srgb, var(--tone) 34%, transparent)", color: "var(--fg)" } : { color: "var(--fg-2)" });
  const count = (n: number) => <span className="num font-mono text-[12px] font-medium text-fg3">{n}</span>;

  return (
    <div data-tone="gaming">
      <PageTitle title="Jeux vidéo" subtitle={`Annonces, sorties, bandes-annonces et technique — édition du ${formatLongDate(date)}`} tone="gaming">
        <FreshnessChip checkedAt={briefing.freshness.gaming} />
      </PageTitle>

      {!hasAnything ? (
        <Card tone="gaming" tinted>
          <Empty icon={<Gamepad2 size={30} />} title="Aucune actualité du jeu vidéo dans cette édition" className="py-14">
            Le briefing ne contient ni article, ni sortie annoncée, ni graphique de performances. Rien n&apos;est affiché plutôt que d&apos;inventer une annonce, une date ou une plateforme.
          </Empty>
          <div className="flex justify-center px-5 pb-8">
            <Link href={withEdition("/innovations/dernier-soleil", archiveDate)} className="pressable inline-flex h-10 items-center gap-2 rounded-full bg-fill2 px-4 text-[14px] font-semibold">
              <FlaskConical size={16} aria-hidden />
              Laboratoire de développement
            </Link>
          </div>
        </Card>
      ) : (
        <div className="space-y-8 md:space-y-10">
          {kinds.length || platforms.length ? (
            <div className="space-y-1">
              {kinds.length ? (
                <nav aria-label="Filtrer par type d'article" className="scroll-x no-scrollbar -mx-1 flex gap-2 px-1 py-1">
                  <Link href={hrefFor(null, platform)} aria-current={kind === null ? "page" : undefined} className={pill} style={pillStyle(kind === null)}>
                    Tout{count(articles.filter((a) => onPlatform(a, platform)).length)}
                  </Link>
                  {kinds.map((k) => (
                    <Link key={k} href={hrefFor(k, platform)} aria-current={kind === k ? "page" : undefined} className={pill} style={pillStyle(kind === k)}>
                      {KIND_LABEL[k]}{count(articles.filter((a) => a.kind === k && onPlatform(a, platform)).length)}
                    </Link>
                  ))}
                </nav>
              ) : null}
              {platforms.length ? (
                <nav aria-label="Filtrer par plateforme" className="scroll-x no-scrollbar -mx-1 flex gap-2 px-1 py-1">
                  <Link href={hrefFor(kind, null)} aria-current={platform === null ? "page" : undefined} className={pill} style={pillStyle(platform === null)}>
                    Toutes les plateformes
                  </Link>
                  {platforms.map((p) => (
                    <Link key={p} href={hrefFor(kind, p)} aria-current={platform === p ? "page" : undefined} className={pill} style={pillStyle(platform === p)}>
                      {p}{count(articles.filter((a) => ofKind(a, kind) && onPlatform(a, p)).length)}
                    </Link>
                  ))}
                </nav>
              ) : null}
            </div>
          ) : null}

          {articles.length && !filtered.length ? (
            <Card tone="gaming">
              <Empty icon={<Newspaper size={26} />} title="Aucun article ne correspond à ces filtres">
                Aucun article de cette édition ne réunit ce type et cette plateforme.
              </Empty>
              <div className="flex justify-center px-5 pb-6">
                <Link href={hrefFor(null, null)} className="pressable inline-flex h-10 items-center rounded-full bg-fill2 px-4 text-[14px] font-semibold">Afficher tous les articles</Link>
              </div>
            </Card>
          ) : null}

          {filtered.length ? (
            <section aria-label="À la une" className="space-y-4 md:space-y-5">
              {lead ? <ArticleHero article={lead} section="jeux" date={date} priority className="min-h-[480px] md:min-h-[600px]" /> : null}
              {rest.length ? (
                <div className="grid gap-4 sm:grid-cols-2 md:gap-5 xl:grid-cols-3">
                  {rest.map((article, i) => {
                    /* La première carte absorbe le reliquat pour que la grille à trois colonnes reste pleine. */
                    const feature = i === 0 && rest.length % 3 === 1;
                    const wide = i === 0 && rest.length % 3 === 2;
                    return <GameCard key={article.id} article={article} date={date} feature={feature} className={feature ? "sm:col-span-2 xl:col-span-3" : wide ? "xl:col-span-2" : ""} />;
                  })}
                </div>
              ) : null}
            </section>
          ) : null}

          {trailers.length ? (
            <section aria-labelledby="jeux-bandes-annonces">
              <SectionHeading id="jeux-bandes-annonces" icon={<Clapperboard size={17} />} title="Bandes-annonces" count={trailers.length} />
              <ul className="scroll-x no-scrollbar -mx-1 flex gap-4 px-1 pb-1 md:gap-5">
                {trailers.map((article, i) => {
                  const trailer = article.game?.trailer;
                  if (!trailer) return null;
                  return (
                    <li key={article.id} className={`glass materialize flex flex-none snap-start flex-col p-3 md:p-4 ${trailers.length === 1 ? "w-full lg:w-[720px]" : "w-[86%] sm:w-[480px] xl:w-[560px]"}`} style={{ "--i": i } as React.CSSProperties}>
                      <TrailerEmbed trailer={trailer} />
                      <Link href={articleHref(date, article.id)} className="pressable hover-fill -mx-1 mt-2 flex items-center justify-between gap-2 rounded-[var(--radius-sm)] px-1 py-1.5">
                        <span className="min-w-0">
                          {article.game?.title ? <span className="block min-w-0 break-words text-[12.5px] font-semibold" style={{ color: "color-mix(in srgb, var(--tone) 75%, var(--fg))" }}>{article.game.title}</span> : null}
                          <span className="block text-[14.5px] font-semibold leading-snug">{article.title}</span>
                        </span>
                        <ChevronRight size={16} className="flex-none text-fg3" aria-hidden />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}

          {gaming.releases.length ? (
            <section aria-labelledby="jeux-sorties">
              <SectionHeading id="jeux-sorties" icon={<CalendarDays size={17} />} title="Calendrier des sorties" count={gaming.releases.length} />
              <ReleaseCalendar releases={gaming.releases} />
            </section>
          ) : null}

          {gaming.charts.length ? (
            <section aria-labelledby="jeux-performances">
              <SectionHeading id="jeux-performances" icon={<Gauge size={17} />} title="Performances et technique" count={gaming.charts.length} />
              <div className="grid gap-4 md:gap-5 lg:grid-cols-2">
                {gaming.charts.map((chart, i) => (
                  <Card key={chart.id} as="div" tone="gaming" index={i} className={`min-w-0 p-4 md:p-5 ${gaming.charts.length % 2 === 1 && i === gaming.charts.length - 1 ? "lg:col-span-2" : ""}`}>
                    <ChartEngine chart={chart} bare />
                  </Card>
                ))}
              </div>
            </section>
          ) : null}

          <Link href={withEdition("/innovations/dernier-soleil", archiveDate)} data-tone="lastsun" className="glass glass-tone pressable flex items-center gap-4 p-4 md:p-5">
            <span className="grid size-11 flex-none place-items-center rounded-[14px]" style={{ background: "color-mix(in srgb, var(--tone) 22%, transparent)", color: "var(--tone)" }} aria-hidden><FlaskConical size={21} /></span>
            <span className="min-w-0 flex-1">
              <span className="title block text-[17px]">Laboratoire de développement</span>
              <span className="mt-0.5 block text-[13.5px] text-fg2">Les techniques et outils de création de jeu suivis pour le projet personnel.</span>
            </span>
            <ChevronRight size={18} className="flex-none text-fg3" aria-hidden />
          </Link>
        </div>
      )}
    </div>
  );
}
