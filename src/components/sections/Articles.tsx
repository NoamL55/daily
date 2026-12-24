import Link from "next/link";
import { Clock } from "lucide-react";
import { Chip } from "@/components/ui/Card";
import { FavoriteButton } from "@/components/ui/FavoriteButton";
import { ConfirmationBadge } from "@/components/ui/Meta";
import { Photo } from "@/components/ui/Photo";
import type { ArticleSection } from "@/lib/briefings";
import { articleHref } from "@/lib/links";
import type { Tone } from "@/lib/nav";
import { articleContentBlocks, type Article } from "@/lib/schema/briefing";

export const SECTION_META: Record<ArticleSection, { label: string; tone: Tone; href: string }> = {
  monde: { label: "Monde", tone: "news", href: "/actus?c=monde" },
  france: { label: "France", tone: "news", href: "/actus?c=france" },
  paris: { label: "Paris", tone: "news", href: "/actus?c=paris" },
  tech: { label: "Tech & IA", tone: "tech", href: "/tech" },
  psg: { label: "PSG", tone: "psg", href: "/psg" },
  jeux: { label: "Jeux vidéo", tone: "gaming", href: "/jeux" },
  gamedev: { label: "Développement de jeu", tone: "lastsun", href: "/innovations/dernier-soleil" },
};

export { articleHref };

/** Temps de lecture estimé (230 mots par minute), au moins une minute. */
export function readingMinutes(article: Article): number {
  const text = [article.summary, article.context, article.consequences, ...articleContentBlocks(article).map((b) => (b.type === "text" ? b.text : b.type === "quote" ? b.text : b.type === "list" ? b.items.join(" ") : ""))].join(" ");
  return Math.max(1, Math.round(text.split(/\s+/).filter(Boolean).length / 230));
}

type Props = { article: Article; section: ArticleSection; date: string; priority?: boolean; className?: string };

function fav(article: Article, section: ArticleSection, date: string) {
  return { id: article.id, date, title: article.title, section: SECTION_META[section].label, href: articleHref(date, article.id), summary: article.summary, image: article.cover?.url };
}

function Tags({ article, section, onPhoto }: { article: Article; section: ArticleSection; onPhoto?: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Chip {...(onPhoto ? { color: "rgb(10 12 24 / 0.72)", solid: true } : {})}>{article.category ?? SECTION_META[section].label}</Chip>
      {article.urgent ? <Chip color="var(--bad)" solid>À savoir</Chip> : null}
      {article.confirmation && article.confirmation !== "official" ? <ConfirmationBadge value={article.confirmation} /> : null}
    </div>
  );
}

/** À la une : photographie immersive plein cadre, titre éditorial posé dessus. */
export function ArticleHero({ article, section, date, priority, className = "" }: Props) {
  return (
    <article data-tone={SECTION_META[section].tone} className={`glass materialize group relative flex min-h-[420px] overflow-hidden ${className}`}>
      <Photo image={article.cover} priority={priority} quiet className="!absolute inset-0 size-full" />
      <div className="photo-scrim absolute inset-0" aria-hidden />
      <div className="on-photo relative mt-auto w-full p-5 md:p-7">
        <Tags article={article} section={section} onPhoto />
        <h2 className="editorial mt-3 max-w-3xl text-[30px] md:text-[44px]">
          <Link href={articleHref(date, article.id)} className="after:absolute after:inset-0">{article.title}</Link>
        </h2>
        <p className="muted mt-2.5 max-w-2xl text-[15.5px] md:text-[17px]">{article.subtitle ?? article.summary}</p>
        <div className="mt-4 flex items-center justify-between gap-3">
          <span className="muted inline-flex items-center gap-1.5 text-[13px]"><Clock size={14} aria-hidden />{readingMinutes(article)} min de lecture</span>
          <span className="relative z-[1]"><FavoriteButton item={fav(article, section, date)} onPhoto /></span>
        </div>
      </div>
    </article>
  );
}

/** Carte illustrée : photographie au-dessus, texte en dessous. */
export function ArticleCard({ article, section, date, className = "" }: Props) {
  return (
    <article data-tone={SECTION_META[section].tone} className={`glass lift materialize group relative flex flex-col overflow-hidden ${className}`}>
      <Photo image={article.cover} className="aspect-[16/10] w-full" />
      <div className="flex flex-1 flex-col p-4">
        <Tags article={article} section={section} />
        <h3 className="editorial mt-2.5 text-[21px]"><Link href={articleHref(date, article.id)} className="after:absolute after:inset-0">{article.title}</Link></h3>
        <p className="mt-1.5 text-[14px] text-fg2">{article.followUp ? <strong className="font-semibold">Du nouveau : </strong> : null}{article.followUp?.change ?? article.summary}</p>
        <div className="mt-auto flex items-center justify-between gap-3 pt-3">
          <span className="inline-flex items-center gap-1.5 text-[12.5px] text-fg3"><Clock size={13} aria-hidden />{readingMinutes(article)} min</span>
          <span className="relative z-[1]"><FavoriteButton item={fav(article, section, date)} /></span>
        </div>
      </div>
    </article>
  );
}

/** Ligne compacte : vignette à gauche, pour les listes et les informations secondaires. */
export function ArticleRow({ article, section, date, className = "" }: Props) {
  return (
    <article data-tone={SECTION_META[section].tone} className={`hover-fill relative flex gap-3.5 rounded-[var(--radius-sm)] p-2 ${className}`}>
      <Photo image={article.cover} credit={false} small className="size-[84px] flex-none rounded-[calc(var(--radius-sm)-4px)] md:h-[92px] md:w-[124px]" />
      <div className="min-w-0 flex-1 py-0.5">
        <div className="flex items-center gap-2 text-[12px] font-semibold" style={{ color: "color-mix(in srgb, var(--tone) 75%, var(--fg))" }}>
          <span className="min-w-0 break-words">{article.category ?? SECTION_META[section].label}</span>
          {article.urgent ? <span className="dot !size-[6px] flex-none text-bad" title="À savoir" /> : null}
        </div>
        <h3 className="mt-0.5 text-[15.5px] font-semibold leading-snug"><Link href={articleHref(date, article.id)} className="after:absolute after:inset-0">{article.title}</Link></h3>
        <p className="mt-0.5 hidden text-[13.5px] text-fg2 sm:block">{article.followUp ? <strong className="font-semibold">Du nouveau : </strong> : null}{article.followUp?.change ?? article.summary}</p>
      </div>
    </article>
  );
}
