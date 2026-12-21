import type { Metadata } from "next";
import Link from "next/link";
import { Newspaper } from "lucide-react";
import { ArticleCard, ArticleHero, ArticleRow } from "@/components/sections/Articles";
import { Card, Empty, PageTitle } from "@/components/ui/Card";
import { DataStateBadge } from "@/components/ui/DataStateBadge";
import { briefingSectionState } from "@/lib/data-state";
import type { Article } from "@/lib/schema/briefing";
import { withEdition } from "@/lib/nav";
import { pageEdition, type PageSearch } from "@/lib/page";
import { formatLongDate } from "@/lib/time";

export const metadata: Metadata = { title: "Actualités" };

const TABS = [
  { key: "tout", label: "Tout" },
  { key: "monde", label: "Monde" },
  { key: "france", label: "France" },
  { key: "paris", label: "Paris" },
] as const;
type TabKey = (typeof TABS)[number]["key"];
type NewsSection = Exclude<TabKey, "tout">;
type Item = { article: Article; section: NewsSection };

/** Un article sans titre ou sans résumé n'est jamais affiché. */
function hasContent(article: Article): boolean {
  return article.title.trim().length > 0 && article.summary.trim().length > 0;
}

export default async function ActusPage({ searchParams }: { searchParams: PageSearch }) {
  const { briefing, archiveDate, params } = await pageEdition(searchParams);
  const requested = typeof params.c === "string" ? params.c.toLowerCase() : "tout";
  const tab: TabKey = TABS.find((t) => t.key === requested)?.key ?? "tout";

  if (!briefing) {
    return (
      <div data-tone="news">
        <PageTitle title="Actualités" tone="news" />
        <Card tone="news">
          <Empty icon={<Newspaper size={26} />} title="Aucune édition disponible">
            {archiveDate ? "Aucun briefing valide n'existe pour cette date." : "Aucun briefing valide n'a encore été publié. Les actualités apparaîtront ici dès la prochaine publication."}
          </Empty>
        </Card>
      </div>
    );
  }

  const bySection: Record<NewsSection, Article[]> = { monde: briefing.news.world, france: briefing.news.france, paris: briefing.news.paris };
  const everything: Item[] = (Object.keys(bySection) as NewsSection[]).flatMap((section) => bySection[section].filter(hasContent).map((article) => ({ article, section })));
  const items = tab === "tout" ? everything : everything.filter((item) => item.section === tab);

  const lead =
    items.find((item) => item.article.id === briefing.headlineArticleId) ??
    items.find((item) => item.article.importance === "lead") ??
    items[0] ??
    null;
  const rest = items.filter((item) => item !== lead);
  const majors = rest.filter((item) => item.article.importance === "lead" || item.article.importance === "major");
  const standards = rest.filter((item) => item.article.importance === "standard");
  const briefs = rest.filter((item) => item.article.importance === "brief");
  const date = briefing.date;
  const count = (key: TabKey) => (key === "tout" ? everything.length : everything.filter((item) => item.section === key).length);

  return (
    <div data-tone="news">
      <PageTitle title="Actualités" subtitle={`Édition du ${formatLongDate(date)}`} tone="news">
        <DataStateBadge {...briefingSectionState(briefing, "news", { present: everything.length > 0 })} />
      </PageTitle>

      <nav aria-label="Rubriques d'actualité" className="scroll-x no-scrollbar -mx-1 mb-5 flex gap-2 px-1 py-1">
        {TABS.map((t) => {
          const active = t.key === tab;
          return (
            <Link
              key={t.key}
              href={withEdition(t.key === "tout" ? "/actus" : `/actus?c=${t.key}`, archiveDate)}
              aria-current={active ? "page" : undefined}
              className="glass-clear pressable inline-flex h-10 flex-none items-center gap-2 !rounded-full px-4 text-[14px] font-semibold"
              style={active ? { background: "color-mix(in srgb, var(--tone) 34%, transparent)", color: "var(--fg)" } : { color: "var(--fg-2)" }}
            >
              {t.label}
              <span className="num text-[12px] font-medium text-fg3">{count(t.key)}</span>
            </Link>
          );
        })}
      </nav>

      {!lead ? (
        <Card tone="news">
          <Empty icon={<Newspaper size={26} />} title={tab === "tout" ? "Aucune actualité dans cette édition" : `Aucune actualité « ${TABS.find((t) => t.key === tab)?.label} » dans cette édition`}>
            Le briefing ne contient aucun article pour cette rubrique. Rien n&apos;est affiché plutôt que d&apos;inventer.
          </Empty>
        </Card>
      ) : (
        <div className="space-y-6 md:space-y-8">
          <ArticleHero article={lead.article} section={lead.section} date={date} priority className="min-h-[460px] md:min-h-[540px]" />

          {majors.length ? (
            <section aria-label="Articles majeurs" className={`grid gap-4 md:gap-5 ${majors.length > 1 ? "md:grid-cols-2" : ""}`}>
              {majors.map((item, i) => (
                <ArticleCard key={`${item.section}-${item.article.id}`} article={item.article} section={item.section} date={date} className={majors.length % 2 === 1 && i === 0 && majors.length > 1 ? "md:col-span-2" : ""} />
              ))}
            </section>
          ) : null}

          {standards.length ? (
            <section aria-labelledby="actus-autres">
              <h2 id="actus-autres" className="title mb-3 px-1 text-[19px]">À lire aussi</h2>
              <div className="grid gap-4 sm:grid-cols-2 md:gap-5 xl:grid-cols-3">
                {standards.map((item) => (
                  <ArticleCard key={`${item.section}-${item.article.id}`} article={item.article} section={item.section} date={date} />
                ))}
              </div>
            </section>
          ) : null}

          {briefs.length ? (
            <Card tone="news" className="p-3 md:p-4" label="En bref">
              <h2 className="title px-2 pb-1 pt-1.5 text-[19px]">En bref</h2>
              <div className="grid gap-x-4 gap-y-1 lg:grid-cols-2">
                {briefs.map((item) => (
                  <ArticleRow key={`${item.section}-${item.article.id}`} article={item.article} section={item.section} date={date} />
                ))}
              </div>
            </Card>
          ) : null}
        </div>
      )}
    </div>
  );
}
