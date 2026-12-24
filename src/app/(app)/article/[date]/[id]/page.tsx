import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, ChevronLeft, Clock, ExternalLink, Hash, Link2, ShieldCheck, Sigma } from "lucide-react";
import { Blocks, Paragraphs } from "@/components/blocks/BlockRenderer";
import { ArticleCard, SECTION_META, articleHref, readingMinutes } from "@/components/sections/Articles";
import { GameFacts, TrailerEmbed } from "@/components/sections/Gaming";
import { Card, Chip } from "@/components/ui/Card";
import { FavoriteButton } from "@/components/ui/FavoriteButton";
import { OpinionButtons } from "@/components/ui/OpinionButtons";
import { Gallery } from "@/components/ui/Gallery";
import { ConfirmationBadge } from "@/components/ui/Meta";
import { Photo } from "@/components/ui/Photo";
import { allArticles, loadBriefing } from "@/lib/briefings";
import { enrichBriefing } from "@/lib/enrich";
import { licenseUrl } from "@/lib/media/keys";
import { withEdition } from "@/lib/nav";
import { articleContentBlocks, type ImageRef } from "@/lib/schema/briefing";
import { formatDateTime, formatLongDate, todayParis } from "@/lib/time";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ID_RE = /^[a-z0-9][a-z0-9._-]{0,119}$/i;

/** Le contenu du briefing est privé : les métadonnées restent génériques. */
export function generateMetadata(): Metadata {
  return { title: "Article" };
}

function validDate(date: string): boolean {
  if (!DATE_RE.test(date)) return false;
  const parsed = new Date(`${date}T12:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

function CoverCaption({ image }: { image: ImageRef }) {
  const sourceIsLink = image.source ? /^https:\/\//i.test(image.source) : false;
  if (!image.caption && !image.credit && !image.license && !image.source) return null;
  return (
    <figcaption className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-5 py-3 text-[12.5px] text-fg3 md:px-7">
      {image.caption ? <span className="w-full text-[13.5px] text-fg2 md:w-auto md:flex-1">{image.caption}</span> : null}
      {image.credit ? <span>Crédit : {image.credit}</span> : null}
      {image.license ? (
        licenseUrl(image.license) ? (
          <a href={licenseUrl(image.license)!} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">Licence : {image.license}</a>
        ) : (
          <span>Licence : {image.license}</span>
        )
      ) : null}
      {image.source ? (
        sourceIsLink ? (
          <a href={image.source} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline underline-offset-2">Source de l&apos;image<ExternalLink size={11} aria-hidden /></a>
        ) : (
          <span>Source : {image.source}</span>
        )
      ) : null}
    </figcaption>
  );
}

function AsideTitle({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <h2 className="mb-3 flex items-center gap-2">
      <span style={{ color: "var(--tone)" }} aria-hidden>{icon}</span>
      <span className="title text-[15px]">{children}</span>
    </h2>
  );
}

export default async function ArticlePage({ params }: { params: Promise<{ date: string; id: string }> }) {
  const { date, id: rawId } = await params;
  let id = rawId;
  try {
    id = decodeURIComponent(rawId);
  } catch {
    notFound();
  }
  if (!validDate(date) || !ID_RE.test(id)) notFound();
  const today = todayParis();
  if (date > today) notFound();

  const outcome = await loadBriefing(date);
  if (!outcome || !outcome.ok) notFound();
  const briefing = await enrichBriefing(outcome.value.briefing);
  if (briefing.status === "draft") notFound();

  const everything = allArticles(briefing);
  const found = everything.find((item) => item.article.id === id);
  if (!found) notFound();
  const { article, section } = found;
  const meta = SECTION_META[section];
  const backHref = withEdition(meta.href, date === today ? null : date);

  const others = everything.filter((item) => item.article.id !== article.id);
  const byRelated = (article.related ?? [])
    .map((relatedId) => others.find((item) => item.article.id === relatedId))
    .filter((item): item is (typeof others)[number] => Boolean(item));
  const related = (byRelated.length ? byRelated : others.filter((item) => item.section === section)).slice(0, 3);

  /* Rubrique Jeux vidéo : on retrouve l'objet d'origine pour disposer de la fiche du jeu. */
  const game = section === "jeux" ? (briefing.gaming.articles.find((item) => item.id === article.id)?.game ?? null) : null;

  const keyFigures = article.keyFigures ?? [];
  // Anciennes éditions : le champ gallery peut être absent.
  const gallery = article.gallery ?? [];
  const contentBlocks = articleContentBlocks(article);
  const tags = article.tags ?? [];
  const favorite = { id: article.id, date, title: article.title, section: meta.label, href: articleHref(date, article.id), summary: article.summary, image: article.cover?.url };

  const heading = (
    <>
      <div className="flex flex-wrap items-center gap-1.5">
        <Chip solid>{meta.label}</Chip>
        {article.category ? <Chip>{article.category}</Chip> : null}
        {article.urgent ? <Chip color="var(--bad)" solid>À savoir</Chip> : null}
      </div>
      <h1 className="editorial mt-4 max-w-4xl text-[34px] md:text-[54px] xl:text-[62px]">{article.title}</h1>
      {article.subtitle ? <p className="muted mt-3 max-w-3xl text-[17px] leading-snug md:text-[21px]">{article.subtitle}</p> : null}
    </>
  );

  return (
    <div data-tone={meta.tone} className="pb-4">
      <div className="mb-4 mt-2 flex items-center justify-between gap-3 px-1">
        <Link href={backHref} className="glass-clear pressable inline-flex h-10 items-center gap-1.5 !rounded-full pl-2.5 pr-4 text-[14px] font-semibold">
          <ChevronLeft size={18} aria-hidden />
          {meta.label}
        </Link>
        <span className="num text-[12.5px] text-fg3">Édition du {formatLongDate(date)}</span>
      </div>

      <article>
        <header className="glass materialize overflow-hidden">
          {article.cover ? (
            <figure>
              <div className="relative flex min-h-[460px] md:min-h-[600px]">
                <Photo image={article.cover} credit={false} priority hoverZoom={false} sizes="100vw" className="!absolute inset-0 size-full" />
                <div className="photo-scrim absolute inset-0" aria-hidden />
                <div className="on-photo relative mt-auto w-full p-5 md:p-8">{heading}</div>
              </div>
              <CoverCaption image={article.cover} />
            </figure>
          ) : (
            <div className="p-5 md:p-8 [&_.muted]:text-fg2">{heading}</div>
          )}

          <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-line px-5 py-3.5 md:px-7">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-fg2">
              <span className="inline-flex items-center gap-1.5"><Clock size={14} aria-hidden />{readingMinutes(article)} min de lecture</span>
              <span className="inline-flex items-center gap-1.5"><CalendarDays size={14} aria-hidden />{article.publishedAt ? `Publié le ${formatDateTime(article.publishedAt)}` : "Date de publication non communiquée"}</span>
              <span className="inline-flex items-center gap-1.5"><ShieldCheck size={14} aria-hidden />{article.checkedAt ? `Vérifié le ${formatDateTime(article.checkedAt)}` : "Dernière vérification non communiquée"}</span>
              {article.confirmation ? <ConfirmationBadge value={article.confirmation} /> : null}
            </div>
            <OpinionButtons title={article.title} section={favorite.section} />
            <FavoriteButton item={favorite} withLabel />
          </div>
        </header>

        <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_340px] xl:gap-6">
          <Card as="div" className="min-w-0 px-5 py-6 md:px-9 md:py-9">
            <div className="mx-auto max-w-[68ch] space-y-7">
              <Paragraphs text={article.summary} className="editorial text-[20px] !font-medium !leading-[1.45] text-fg md:text-[23px] [&_a]:underline [&_a]:underline-offset-4 [&_p+p]:mt-4" />

              {article.followUp ? (
                <section aria-labelledby="article-evolution" className="well px-4 py-3.5">
                  <h2 id="article-evolution" className="title text-[17px]">Ce qui a changé{article.followUp.since ? ` depuis le ${formatLongDate(article.followUp.since)}` : ""}</h2>
                  <p className="mt-1 text-[15.5px] text-fg2 [overflow-wrap:anywhere]">{article.followUp.change}</p>
                  {article.followUp.since && article.followUp.articleId ? <Link href={articleHref(article.followUp.since, article.followUp.articleId)} className="mt-1.5 inline-block text-[14px] font-medium underline underline-offset-4">Relire le premier article</Link> : null}
                </section>
              ) : null}

              {game ? <GameFacts game={game} bare className="border-y border-line py-6 lg:hidden" /> : null}

              {game?.trailer ? <TrailerEmbed trailer={game.trailer} /> : null}

              {gallery.length ? <Gallery images={article.cover ? [article.cover, ...gallery] : gallery} label="Images de l'article" /> : null}

              {contentBlocks.length ? <Blocks blocks={contentBlocks} /> : null}

              {article.actions?.length ? (
                <section aria-labelledby="article-actions" className="border-t border-line pt-6">
                  <h2 id="article-actions" className="title mb-3 text-[22px]">À faire</h2>
                  <ul className="space-y-2">
                    {article.actions.map((a, i) => (
                      <li key={a.id ?? i} className="flex flex-wrap items-baseline gap-x-2">
                        {a.href ? (a.href.startsWith("/") ? <Link href={a.href} className="font-medium underline underline-offset-4">{a.label}</Link> : <a href={a.href} target="_blank" rel="noopener noreferrer" className="font-medium underline underline-offset-4">{a.label}</a>) : <span className="font-medium">{a.label}</span>}
                        {a.due ? <span className="text-[13px] text-fg3">· {a.due}</span> : null}
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              {article.links?.length ? (
                <section aria-labelledby="article-liens" className="border-t border-line pt-6">
                  <h2 id="article-liens" className="title mb-3 text-[22px]">Liens utiles</h2>
                  <ul className="space-y-2">
                    {article.links.map((l) => (
                      <li key={l.url}><a href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 font-medium underline underline-offset-4">{l.label}<ExternalLink size={13} aria-hidden /></a></li>
                    ))}
                  </ul>
                </section>
              ) : null}

              {article.context ? (
                <section aria-labelledby="article-contexte" className="border-t border-line pt-6">
                  <h2 id="article-contexte" className="title mb-3 text-[22px]">Contexte</h2>
                  <Paragraphs text={article.context} />
                </section>
              ) : null}

              {article.consequences ? (
                <section aria-labelledby="article-consequences" className="border-t border-line pt-6">
                  <h2 id="article-consequences" className="title mb-3 text-[22px]">Conséquences</h2>
                  <Paragraphs text={article.consequences} />
                </section>
              ) : null}
            </div>
          </Card>

          <aside className="space-y-4 lg:sticky lg:top-6" aria-label="Repères de l'article">
            {game ? <GameFacts game={game} className="hidden lg:block" /> : null}

            {keyFigures.length ? (
              <Card as="div" className="p-5">
                <AsideTitle icon={<Sigma size={16} />}>Chiffres clés</AsideTitle>
                <dl className="grid grid-cols-2 gap-2.5 lg:grid-cols-1 xl:grid-cols-2">
                  {keyFigures.map((figure, i) => (
                    <div key={i} className="well flex min-w-0 flex-col-reverse px-3.5 py-3">
                      <dt className="text-[12.5px] leading-snug text-fg3">{figure.label}</dt>
                      <dd className="num break-words text-[22px] font-semibold leading-tight tracking-tight" style={{ color: "color-mix(in srgb, var(--tone) 70%, var(--fg))" }}>{figure.value}</dd>
                    </div>
                  ))}
                </dl>
              </Card>
            ) : null}

            <Card as="div" className="p-5">
              <AsideTitle icon={<Link2 size={16} />}>Sources</AsideTitle>
              <ul className="space-y-2">
                {article.sources.map((source, i) => {
                  const body = (
                    <>
                      <span className="flex items-start justify-between gap-2">
                        <span className="min-w-0 break-words text-[14px] font-medium">{source.name}</span>
                        {source.url ? <ExternalLink size={13} className="mt-1 flex-none text-fg3" aria-hidden /> : null}
                      </span>
                      <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-fg3">
                        {source.kind ? <ConfirmationBadge value={source.kind} /> : null}
                        {source.publishedAt ? <span className="num">Publié le {formatDateTime(source.publishedAt)}</span> : null}
                        {source.url ? <span>Lire l&apos;article original</span> : <span>Lien non fourni</span>}
                      </span>
                    </>
                  );
                  return (
                    <li key={`${source.name}-${i}`}>
                      {source.url ? (
                        <a href={source.url} target="_blank" rel="noopener noreferrer" className="well pressable hover-fill block px-3.5 py-3">{body}</a>
                      ) : (
                        <div className="well px-3.5 py-3">{body}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </Card>

            {tags.length ? (
              <Card as="div" className="p-5">
                <AsideTitle icon={<Hash size={16} />}>Étiquettes</AsideTitle>
                <ul className="flex flex-wrap gap-1.5">
                  {tags.map((tag) => <li key={tag} className="rounded-full bg-fill2 px-2.5 py-1 text-[12.5px] text-fg2">{tag}</li>)}
                </ul>
              </Card>
            ) : null}
          </aside>
        </div>
      </article>

      {related.length ? (
        <section aria-labelledby="article-associes" className="mt-8 md:mt-10">
          <h2 id="article-associes" className="title mb-3 px-1 text-[19px]">{byRelated.length ? "Articles associés" : `À lire aussi dans ${meta.label}`}</h2>
          <div className="grid gap-4 sm:grid-cols-2 md:gap-5 xl:grid-cols-3">
            {related.map((item) => <ArticleCard key={`${item.section}-${item.article.id}`} article={item.article} section={item.section} date={date} />)}
          </div>
        </section>
      ) : null}
    </div>
  );
}
