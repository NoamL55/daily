import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { RepoPanel } from "@/components/sections/github/RepoPanel";
import { loadProjectRepos } from "@/lib/github";
import { ChartColumn, Images, Layers, Library, Newspaper, Table2, X } from "lucide-react";
import { ChartEngine } from "@/components/charts/ChartEngine";
import { ArticleCard, ArticleRow } from "@/components/sections/Articles";
import { InnovationComparison, InnovationErrors, InnovationSectionHeading, InnovationStatGrid, sortByPriority } from "@/components/sections/InnovationComparison";
import { InnovationLibrary } from "@/components/sections/InnovationLibrary";
import { InnovationProposalsSection } from "@/components/sections/InnovationProposalsSection";
import { InnovationTabs } from "@/components/sections/InnovationTabs";
import { Card, Empty, PageTitle } from "@/components/ui/Card";
import { Gallery } from "@/components/ui/Gallery";
import { FreshnessChip } from "@/components/ui/Meta";
import { PROJECT_META, innovationStats } from "@/lib/innovation-meta";
import { loadMachines } from "@/lib/hardware";
import { loadInnovations } from "@/lib/innovations";
import { byRubric, inspirations, isRubric } from "@/lib/last-sun-rubrics";
import { withEdition } from "@/lib/nav";
import { pageEdition, type PageSearch } from "@/lib/page";
import { formatLongDate, todayParis } from "@/lib/time";

export const metadata: Metadata = { title: "Le Dernier Soleil — Laboratoire de développement" };

const COMPARED = 12;
const LEAD = 3;

async function ProjectRepo() {
  return <RepoPanel repo={(await loadProjectRepos())["le-dernier-soleil"]} tone="lastsun" project="le-dernier-soleil" />;
}

export default async function LastSunPage({ searchParams }: { searchParams: PageSearch }) {
  const [{ briefing, archiveDate, params }, base, machines] = await Promise.all([pageEdition(searchParams), loadInnovations("le-dernier-soleil"), loadMachines()]);
  const today = todayParis();
  const items = base.file.items;
  const stats = innovationStats(items, today);
  const highlightIds = briefing && briefing.date === today && !archiveDate ? briefing.lastSunInnovations.map((ref) => ref.id) : [];
  const compared = sortByPriority(items).slice(0, COMPARED);
  const rubrics = byRubric(items);
  // Rubrique choisie dans l'adresse ; une fiche ouverte d'une autre rubrique reste toujours trouvable.
  const chosen = isRubric(params.rubrique) ? rubrics.find((r) => r.key === params.rubrique && r.items.length) : undefined;
  const rubric = chosen && (typeof params.fiche !== "string" || chosen.items.some((i) => i.id === params.fiche)) ? chosen : undefined;
  const shelf = rubric?.items ?? items;
  const rubricHref = (key?: string) => `${withEdition(`/innovations/dernier-soleil${key ? `?rubrique=${key}` : ""}`, archiveDate)}#bibliotheque`;

  const articles = (briefing?.gameDevelopment.articles ?? []).filter((a) => a.title.trim().length > 0 && a.summary.trim().length > 0);
  const charts = briefing?.gameDevelopment.charts ?? [];
  const gallery = inspirations(items, articles, 12);
  const lead = articles.slice(0, LEAD);
  const rest = articles.slice(LEAD);

  return (
    <div data-tone="lastsun">
      <PageTitle title="Le Dernier Soleil" subtitle="Laboratoire de développement" tone="lastsun">
        {briefing ? <FreshnessChip checkedAt={briefing.freshness.gameDevelopment} /> : null}
      </PageTitle>
      <InnovationTabs />
      <InnovationErrors label={PROJECT_META["le-dernier-soleil"].short} errors={base.errors} />

      <div className="space-y-8 md:space-y-10">
        <InnovationProposalsSection project="le-dernier-soleil" items={items} view={params.vue} machines={machines} />

        <Suspense fallback={<Card tone="lastsun" className="skeleton min-h-[320px]"><span className="sr-only">Lecture de GitHub</span></Card>}>
          <ProjectRepo />
        </Suspense>

        <section aria-labelledby="veille">
          <InnovationSectionHeading id="veille" icon={<Newspaper size={17} />} title={briefing ? `Veille du ${formatLongDate(briefing.date)}` : "Veille du jour"} count={articles.length || undefined} />
          {articles.length ? (
            <div className="space-y-4 md:space-y-5">
              <div className="grid gap-4 sm:grid-cols-2 md:gap-5 xl:grid-cols-3">
                {lead.map((article, i) => (
                  <ArticleCard key={article.id} article={article} section="gamedev" date={briefing?.date ?? today} className={lead.length === 1 ? "sm:col-span-2 xl:col-span-3" : lead.length === 2 && i === 0 ? "xl:col-span-2" : lead.length === 3 && i === 0 ? "sm:col-span-2 xl:col-span-1" : ""} />
                ))}
              </div>
              {rest.length ? (
                <Card tone="lastsun" as="div" className="grid gap-1 p-2 lg:grid-cols-2">
                  {rest.map((article) => <ArticleRow key={article.id} article={article} section="gamedev" date={briefing?.date ?? today} />)}
                </Card>
              ) : null}
            </div>
          ) : (
            <Card tone="lastsun" as="div">
              <Empty icon={<Newspaper size={24} />} title={briefing ? "Aucune actualité de développement de jeu dans cette édition" : "Aucune édition disponible"}>
                {briefing ? "Rien de pertinent n'a été relevé ce jour-là. Rien n'est affiché plutôt que d'inventer." : "La veille apparaîtra ici dès la prochaine publication."}
              </Empty>
            </Card>
          )}
        </section>

        {charts.length ? (
          <section aria-labelledby="veille-graphiques">
            <InnovationSectionHeading id="veille-graphiques" icon={<ChartColumn size={17} />} title="Graphiques de la veille" count={charts.length} />
            <div className="grid gap-4 md:gap-5 lg:grid-cols-2">
              {charts.map((chart, i) => (
                <Card key={chart.id} as="div" tone="lastsun" index={i} className={`min-w-0 p-4 md:p-5 ${charts.length % 2 === 1 && i === charts.length - 1 ? "lg:col-span-2" : ""}`}>
                  <ChartEngine chart={chart} bare />
                </Card>
              ))}
            </div>
          </section>
        ) : null}

        {items.length ? (
          <section aria-label="Synthèse de la bibliothèque">
            <Card tone="lastsun" className="p-3 md:p-4">
              <InnovationStatGrid stats={stats} />
            </Card>
          </section>
        ) : null}

        {items.length ? (
          <nav aria-labelledby="rubriques">
            <InnovationSectionHeading id="rubriques" icon={<Layers size={17} />} title="Rubriques par technologie" />
            <ul className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-4">
              {rubrics.map((r) => {
                const active = r.key === rubric?.key;
                const body = (
                  <>
                    <span className="min-w-0">
                      <span className="block text-[14.5px] font-semibold leading-snug [overflow-wrap:anywhere]">{r.label}</span>
                      <span className="mt-0.5 block text-[12.5px] leading-snug text-fg3">{r.items.length ? r.hint : "Pas encore de fiche"}</span>
                    </span>
                    {r.items.length ? <span className="num flex-none rounded-full px-2 py-0.5 font-mono text-[12px]" style={{ background: "color-mix(in srgb, var(--tone) 22%, transparent)" }}>{r.items.length}</span> : null}
                  </>
                );
                const tile = "glass flex h-full items-start justify-between gap-2 !rounded-[var(--radius-sm)] px-3.5 py-3";
                return (
                  <li key={r.key} className="min-w-0">
                    {r.items.length ? (
                      <Link href={rubricHref(active ? undefined : r.key)} aria-current={active ? "true" : undefined} className={`${tile} pressable lift ${active ? "glass-tone" : ""}`}>{body}</Link>
                    ) : (
                      <div className={tile}>{body}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </nav>
        ) : null}

        <section aria-labelledby="bibliotheque">
          <InnovationSectionHeading id="bibliotheque" icon={<Library size={17} />} title={rubric ? rubric.label : "Bibliothèque technologique"} count={shelf.length}>
            {rubric ? (
              <Link href={rubricHref()} className="pressable hover-fill inline-flex h-10 items-center gap-1.5 rounded-full bg-fill px-3.5 text-[13px] font-medium text-fg2">
                <X size={14} aria-hidden />Toutes les rubriques
              </Link>
            ) : null}
          </InnovationSectionHeading>
          <InnovationLibrary items={shelf} project="le-dernier-soleil" highlightIds={highlightIds} machines={machines} />
        </section>

        {gallery.length ? (
          <section aria-labelledby="inspirations">
            <InnovationSectionHeading id="inspirations" icon={<Images size={17} />} title="Galerie d'inspirations" count={gallery.length} />
            <Card tone="lastsun" as="div" className="p-3 md:p-4">
              <Gallery images={gallery} label="Galerie d'inspirations" />
              <p className="mt-3 px-1 text-[12.5px] text-fg3">Images libres des fiches et de la veille. Touche une image pour l&apos;agrandir et voir son auteur et sa licence.</p>
            </Card>
          </section>
        ) : null}

        {items.length >= 2 ? (
          <section aria-labelledby="comparatif">
            <InnovationSectionHeading id="comparatif" icon={<Table2 size={17} />} title="Comparatif" count={compared.length} />
            <Card tone="lastsun" as="div" className="overflow-hidden p-2 md:p-3">
              <InnovationComparison items={compared} caption="Comparatif des technologies pour Le Dernier Soleil" />
            </Card>
            {items.length > COMPARED ? <p className="mt-3 px-1 text-[13px] text-fg3">Les {COMPARED} fiches les plus prioritaires sur {items.length}.</p> : null}
          </section>
        ) : null}

        <p className="px-1 text-[12.5px] text-fg3">DAILY ne modifie ni le projet ni son scénario : adopter une technologie relève d&apos;une décision distincte.</p>
      </div>
    </div>
  );
}
