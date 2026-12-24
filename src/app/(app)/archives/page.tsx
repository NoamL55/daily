import type { Metadata } from "next";
import Link from "next/link";
import { Archive, ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, CircleAlert, GitCompareArrows, Search, ShieldCheck, Sun } from "lucide-react";
import { ArchiveCalendar } from "@/components/sections/ArchiveCalendar";
import { EMAIL_STATE } from "@/components/sections/Emails";
import { Card, CardHeader, Chip, Empty, PageTitle } from "@/components/ui/Card";
import { Photo } from "@/components/ui/Photo";
import { requireSession } from "@/lib/auth/guard";
import { allArticles, listEditions, loadBriefing, type LoadOutcome } from "@/lib/briefings";
import type { PageSearch } from "@/lib/page";
import type { Briefing, Email, Injury } from "@/lib/schema/briefing";
import { normalizeText } from "@/lib/search";
import { DATE_RE, StoreError, getStore } from "@/lib/store";
import { formatDateTime, formatLongDate, formatShortDate, todayParis } from "@/lib/time";

export const metadata: Metadata = { title: "Archives" };

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const RECENT = 8;
const SELECT = "h-11 w-full min-w-0 rounded-[var(--radius-xs)] bg-fill px-3 text-[16px] text-fg shadow-[inset_0_0_0_1px_var(--line)] md:text-[15px] outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--accent)]";

const INJURY_LABEL: Record<Injury["status"], string> = {
  out: "Indisponibles",
  doubtful: "Incertains",
  recovering: "En reprise",
  available: "Disponibles",
  unknown: "État inconnu",
};

function one(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n > 1 ? many : one}`;
}

function leadArticle(b: Briefing) {
  const articles = allArticles(b).map((x) => x.article);
  return articles.find((a) => a.id === b.headlineArticleId) ?? articles.find((a) => a.importance === "lead") ?? articles[0] ?? null;
}

function headline(b: Briefing): string | null {
  return leadArticle(b)?.title ?? null;
}

/* ---------- Aperçu de la journée sélectionnée ---------- */

const STEP = "pressable inline-flex h-11 min-w-0 flex-1 items-center justify-center gap-1 rounded-full bg-fill2 px-3 text-[14px] font-semibold";

function Preview({ date, outcome, today, older, newer }: { date: string | null; outcome: LoadOutcome | "error"; today: string; older: string | null; newer: string | null }) {
  if (!date) {
    return (
      <Card className="self-stretch" index={1} label="Aperçu de l'édition">
        <Empty icon={<CalendarDays size={26} />} title="Choisis une journée" className="h-full">Les journées marquées d&apos;un point bleu ont un briefing publié. Touche l&apos;une d&apos;elles pour en voir l&apos;aperçu ici.</Empty>
      </Card>
    );
  }
  const loaded = outcome !== "error" && outcome?.ok ? outcome.value : null;
  const b = loaded?.briefing ?? null;
  const lead = b ? leadArticle(b) : null;
  const sections = b
    ? [
        { label: "Monde", count: b.news.world.length },
        { label: "France", count: b.news.france.length },
        { label: "Paris", count: b.news.paris.length },
        { label: "Tech & IA", count: b.technology.articles.length },
        { label: "PSG", count: b.psg.news.length },
        { label: "Jeux vidéo", count: b.gaming.articles.length },
        { label: "Création de jeux", count: b.gameDevelopment.articles.length },
      ].filter((x) => x.count > 0)
    : [];
  const applied = loaded?.appliedUpdates.length ?? 0;
  return (
    <Card className="overflow-hidden" index={1} label={`Aperçu de l'édition du ${formatLongDate(date)}`}>
      <div id="apercu" className="scroll-mt-24" />
      {b ? <Photo image={lead?.cover} priority className="aspect-[16/9] w-full" fallbackLabel="Pas de photographie pour la une de cette édition" /> : null}
      <div className="p-5">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-[13px] font-semibold text-fg2 first-letter:uppercase">{formatLongDate(date)}{date === today ? " · aujourd'hui" : ""}</p>
          {b?.status === "draft" ? <Chip color="var(--warn)">Brouillon</Chip> : null}
          {!b ? <Chip color="var(--bad)">{outcome === "error" ? "Illisible" : "Invalide"}</Chip> : null}
        </div>
        <h2 className="editorial mt-1.5 text-[22px] md:text-[24px]">{b ? (lead?.title ?? "Édition sans article") : "Cette édition ne peut pas être affichée"}</h2>
        {b?.greeting ? <p className="mt-2 text-[14.5px] text-fg2">{b.greeting}</p> : null}
        {!b ? <p className="mt-2 text-[14px] text-fg3">{outcome === "error" ? "Le stockage des briefings n'a pas répondu. Réessaie dans un instant." : "Le fichier de cette édition existe mais son contenu est invalide."}</p> : null}

        {b ? (
          <>
            {sections.length ? (
              <ul className="num mt-4 flex flex-wrap gap-1.5" aria-label="Articles par rubrique">
                {sections.map((x) => (
                  <li key={x.label} className="well inline-flex items-baseline gap-1.5 px-2.5 py-1 text-[13px] text-fg2">{x.label}<span className="font-semibold text-fg">{x.count}</span></li>
                ))}
              </ul>
            ) : null}
            <p className="num mt-3 flex flex-col gap-0.5 text-[13px] text-fg3">
              <span>{plural(allArticles(b).length, "article", "articles")} au total</span>
              <span>Mise à jour le {formatDateTime(b.updatedAt)}</span>
              <span>{applied ? plural(applied, "actualisation appliquée", "actualisations appliquées") : "Aucune actualisation appliquée"}</span>
            </p>
          </>
        ) : null}

        <Link href={date === today ? "/" : `/?d=${date}`} className="pressable mt-4 flex h-11 items-center justify-center gap-1.5 rounded-full bg-accent px-5 text-[15px] font-semibold text-white">
          Ouvrir le briefing complet<ArrowUpRight size={17} aria-hidden />
        </Link>
        <nav className="mt-2 flex gap-2" aria-label="Éditions voisines">
          {older ? (
            <Link href={`/archives?j=${older}`} scroll={false} className={STEP} aria-label={`Édition précédente, ${formatLongDate(older)}`}><ChevronLeft size={17} className="flex-none" aria-hidden /><span className="min-w-0 break-words">Édition précédente</span></Link>
          ) : (
            <span className={`${STEP} opacity-40`} aria-disabled><ChevronLeft size={17} className="flex-none" aria-hidden /><span className="min-w-0 break-words">Édition précédente</span></span>
          )}
          {newer ? (
            <Link href={`/archives?j=${newer}`} scroll={false} className={STEP} aria-label={`Édition suivante, ${formatLongDate(newer)}`}><span className="min-w-0 break-words">Édition suivante</span><ChevronRight size={17} className="flex-none" aria-hidden /></Link>
          ) : (
            <span className={`${STEP} opacity-40`} aria-disabled><span className="min-w-0 break-words">Édition suivante</span><ChevronRight size={17} className="flex-none" aria-hidden /></span>
          )}
        </nav>
      </div>
    </Card>
  );
}

/* ---------- Comparaison ---------- */

type Row = { label: string; a: number | null; b: number | null };
type Group = { title: string; rows: Row[] };

function countBy<T extends string>(values: T[]): Partial<Record<T, number>> {
  const counts: Partial<Record<T, number>> = {};
  for (const v of values) counts[v] = (counts[v] ?? 0) + 1;
  return counts;
}

/** Ligne du PSG dans chaque classement publié, par compétition. */
function psgStandings(b: Briefing): Map<string, { rank: number; points: number }> {
  const found = new Map<string, { rank: number; points: number }>();
  for (const standing of b.psg.standings) {
    const row = standing.rows.find((r) => {
      const team = normalizeText(r.team).replace(/-/g, " ");
      return team === "psg" || team.includes("paris saint germain") || team.includes("paris sg") || team.split(" ").includes("psg");
    });
    if (row && !found.has(standing.competition)) found.set(standing.competition, { rank: row.rank, points: row.points });
  }
  return found;
}

/** Tableau comparatif : uniquement des valeurs réellement présentes dans l'une des deux éditions. */
function compare(a: Briefing, b: Briefing): Group[] {
  const groups: Group[] = [];

  const articles = (x: Briefing) => ({ Monde: x.news.world.length, France: x.news.france.length, Paris: x.news.paris.length, "Tech & IA": x.technology.articles.length, PSG: x.psg.news.length });
  const artA = articles(a);
  const artB = articles(b);
  const artRows: Row[] = (Object.keys(artA) as Array<keyof typeof artA>).filter((k) => artA[k] || artB[k]).map((k) => ({ label: k, a: artA[k], b: artB[k] }));
  artRows.push({ label: "Total", a: allArticles(a).length, b: allArticles(b).length });
  groups.push({ title: "Articles par rubrique", rows: artRows });

  const mailsA = countBy(a.importantEmails.map((m) => m.state));
  const mailsB = countBy(b.importantEmails.map((m) => m.state));
  const mailRows: Row[] = (Object.keys(EMAIL_STATE) as Array<Email["state"]>).filter((s) => mailsA[s] || mailsB[s]).map((s) => ({ label: EMAIL_STATE[s].label, a: mailsA[s] ?? 0, b: mailsB[s] ?? 0 }));
  if (mailRows.length) groups.push({ title: "Mails par état", rows: mailRows });

  const injA = countBy(a.psg.injuries.map((i) => i.status));
  const injB = countBy(b.psg.injuries.map((i) => i.status));
  const injRows: Row[] = (Object.keys(INJURY_LABEL) as Array<Injury["status"]>).filter((s) => injA[s] || injB[s]).map((s) => ({ label: INJURY_LABEL[s], a: injA[s] ?? 0, b: injB[s] ?? 0 }));
  if (injRows.length) groups.push({ title: "Blessures du PSG par état", rows: injRows });

  const stA = psgStandings(a);
  const stB = psgStandings(b);
  for (const competition of new Set([...stA.keys(), ...stB.keys()])) {
    groups.push({
      title: `PSG au classement, ${competition}`,
      rows: [
        { label: "Rang", a: stA.get(competition)?.rank ?? null, b: stB.get(competition)?.rank ?? null },
        { label: "Points", a: stA.get(competition)?.points ?? null, b: stB.get(competition)?.points ?? null },
      ],
    });
  }
  return groups;
}

function Delta({ row }: { row: Row }) {
  if (row.a === null || row.b === null) return <span className="text-fg3">Sans objet</span>;
  const d = row.b - row.a;
  if (d === 0) return <span className="text-fg3">Identique</span>;
  return <span className="font-semibold text-fg">{d > 0 ? `+${d}` : `−${Math.abs(d)}`}</span>;
}

function Value({ value }: { value: number | null }) {
  return value === null ? <span className="text-[13px] text-fg3">Absent</span> : <>{value}</>;
}

/* ---------- Page ---------- */

export default async function ArchivesPage({ searchParams }: { searchParams: PageSearch }) {
  await requireSession();
  const params = await searchParams;
  const today = todayParis();
  const thisMonth = today.slice(0, 7);

  let editions: string[] = [];
  let updates: Record<string, string[]> = {};
  let failure: string | null = null;
  try {
    const [list, index] = await Promise.all([listEditions(), getStore().index()]);
    editions = list;
    updates = index.updates;
  } catch (error) {
    failure = error instanceof StoreError ? error.message : "Stockage des briefings indisponible";
  }
  const has = new Set(editions);
  const load = async (date: string): Promise<LoadOutcome | "error"> => {
    try {
      return await loadBriefing(date, updates[date] ?? []);
    } catch {
      return "error";
    }
  };

  // Calendrier et journée sélectionnée
  const rawDay = one(params.j);
  const selected = DATE_RE.test(rawDay) && has.has(rawDay) ? rawDay : null;
  const rawMonth = one(params.m);
  const month = selected ? selected.slice(0, 7) : MONTH_RE.test(rawMonth) && rawMonth <= thisMonth && rawMonth >= "2000-01" ? rawMonth : thisMonth;
  const calendar = editions.map((date) => ({ date, updates: updates[date]?.length ?? 0 }));
  const position = selected ? editions.indexOf(selected) : -1;
  const older = position >= 0 ? editions[position + 1] ?? null : null;
  const newer = position > 0 ? editions[position - 1] : null;
  const preview = selected ? await load(selected) : null;

  // Dernières éditions
  const recentDates = editions.slice(0, RECENT);
  const recent = await Promise.all(recentDates.map(async (date) => ({ date, outcome: await load(date) })));

  // Comparaison
  const rawA = one(params.a);
  const rawB = one(params.b);
  const a = DATE_RE.test(rawA) && has.has(rawA) ? rawA : "";
  const b = DATE_RE.test(rawB) && has.has(rawB) ? rawB : "";
  const asked = Boolean(rawA || rawB);
  let groups: Group[] | null = null;
  let compareError: string | null = null;
  if (asked) {
    if (!a || !b) compareError = "Choisis deux éditions existantes pour les comparer.";
    else if (a === b) compareError = "Choisis deux éditions différentes.";
    else {
      const [left, right] = await Promise.all([load(a), load(b)]);
      if (left === "error" || right === "error") compareError = "Le stockage des briefings n'a pas répondu. Réessaie dans un instant.";
      else if (!left?.ok || !right?.ok) compareError = `L'édition du ${formatLongDate(!left?.ok ? a : b)} est invalide ou introuvable : comparaison impossible.`;
      else groups = compare(left.value.briefing, right.value.briefing);
    }
  }
  const retention = Number(process.env.DAILY_RETENTION_DAYS || 0);
  const retentionDays = Number.isFinite(retention) && retention >= 1 ? Math.floor(retention) : 0;
  const options = editions.slice(0, 400);

  return (
    <div>
      <PageTitle title="Archives" subtitle="Toutes les éditions conservées, jour par jour.">
        <Link href="/" className="pressable inline-flex h-11 items-center gap-2 rounded-full bg-accent px-5 text-[15px] font-semibold text-white"><Sun size={17} aria-hidden />Briefing du jour</Link>
      </PageTitle>

      {failure ? (
        <Card className="mb-4">
          <Empty icon={<CircleAlert size={26} />} title="Archives indisponibles pour le moment">{failure}</Empty>
        </Card>
      ) : null}

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <ArchiveCalendar editions={calendar} today={today} initialMonth={month} selected={selected} />
        <Preview date={selected} outcome={preview} today={today} older={older} newer={newer} />
      </div>

      <form action="/recherche" method="get" role="search" className="glass-clear mt-4 flex items-center gap-2 p-2 pl-4">
        <Search size={18} className="flex-none text-fg3" aria-hidden />
        <label htmlFor="archives-q" className="sr-only">Rechercher dans les anciennes éditions</label>
        <input id="archives-q" name="q" type="search" required maxLength={200} placeholder="Rechercher dans les anciennes éditions" autoComplete="off" enterKeyHint="search" className="h-11 min-w-0 flex-1 bg-transparent text-[16px] text-fg outline-none placeholder:text-fg3 md:text-[15px]" />
        <button type="submit" className="pressable inline-flex h-11 flex-none items-center justify-center rounded-full bg-accent px-5 text-[15px] font-semibold text-white">Rechercher</button>
      </form>

      <div className="mt-4">
        <Card className="pb-3" index={1}>
          <CardHeader icon={<Archive size={17} />} title="Dernières éditions" meta={editions.length ? <span className="num">{plural(editions.length, "édition conservée", "éditions conservées")}</span> : null} />
          {recent.length === 0 ? (
            <Empty icon={<Archive size={26} />} title="Aucune édition conservée">Les éditions apparaîtront ici après la première publication.</Empty>
          ) : (
            <ul className="mt-2 px-2">
              {recent.map(({ date, outcome }) => {
                const loaded = outcome !== "error" && outcome?.ok ? outcome.value : null;
                const title = loaded ? headline(loaded.briefing) : null;
                const count = loaded ? allArticles(loaded.briefing).length : 0;
                return (
                  <li key={date} className="hover-fill relative rounded-[var(--radius-sm)] px-3 py-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[12.5px] font-semibold inline-block first-letter:uppercase text-fg2">{formatShortDate(date)}{date === today ? " · aujourd'hui" : ""}</span>
                      {loaded?.briefing.status === "draft" ? <Chip color="var(--warn)">Brouillon</Chip> : null}
                      {!loaded ? <Chip color="var(--bad)">{outcome === "error" ? "Illisible" : "Invalide"}</Chip> : null}
                    </div>
                    <h3 className="mt-0.5 text-[15.5px] font-semibold leading-snug">
                      <Link href={`/?d=${date}`} className="after:absolute after:inset-0">{title ?? (loaded ? "Édition sans article" : "Cette édition ne peut pas être affichée")}</Link>
                    </h3>
                    {loaded ? (
                      <p className="num mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[12.5px] text-fg3">
                        <span>{plural(count, "article", "articles")}</span>
                        <span>Mise à jour le {formatDateTime(loaded.briefing.updatedAt)}</span>
                        <span>{loaded.appliedUpdates.length ? plural(loaded.appliedUpdates.length, "actualisation partielle appliquée", "actualisations partielles appliquées") : "Aucune actualisation partielle"}</span>
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <Card className="mt-4 pb-5" index={2}>
        <div id="comparer" className="scroll-mt-24" />
        <CardHeader icon={<GitCompareArrows size={17} />} title="Comparer deux éditions" />
        {editions.length < 2 ? (
          <Empty title="Il faut au moins deux éditions">La comparaison sera possible dès qu'une deuxième édition aura été publiée.</Empty>
        ) : (
          <>
            <form action="/archives#comparer" method="get" className="mt-3 grid gap-3 px-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
              {selected ? <input type="hidden" name="j" value={selected} /> : month !== thisMonth ? <input type="hidden" name="m" value={month} /> : null}
              <div className="min-w-0">
                <label htmlFor="comparer-a" className="label mb-1.5 block">Première édition</label>
                <select id="comparer-a" name="a" defaultValue={a || editions[1]} className={SELECT}>
                  {options.map((d) => <option key={d} value={d}>{formatLongDate(d)}</option>)}
                </select>
              </div>
              <div className="min-w-0">
                <label htmlFor="comparer-b" className="label mb-1.5 block">Seconde édition</label>
                <select id="comparer-b" name="b" defaultValue={b || editions[0]} className={SELECT}>
                  {options.map((d) => <option key={d} value={d}>{formatLongDate(d)}</option>)}
                </select>
              </div>
              <button type="submit" className="pressable inline-flex h-11 items-center justify-center rounded-full bg-accent px-5 text-[15px] font-semibold text-white">Comparer</button>
            </form>

            {compareError ? <p role="alert" className="mt-4 px-5 text-[14px] text-warn">{compareError}</p> : null}

            {groups && a && b ? (
              <div className="scroll-x mt-4 px-3 md:px-5">
                <table className="num w-full min-w-[340px] border-separate border-spacing-0 text-[14px]">
                  <caption className="sr-only">Comparaison chiffrée de l'édition du {formatLongDate(a)} et de celle du {formatLongDate(b)}</caption>
                  <thead>
                    <tr className="text-[12.5px] text-fg3">
                      <th scope="col" className="px-2 py-2 text-left font-semibold">Mesure</th>
                      <th scope="col" className="px-2 py-2 text-right font-semibold first-letter:uppercase"><Link href={`/?d=${a}`} className="underline decoration-[var(--line)] underline-offset-4">{formatShortDate(a)}</Link></th>
                      <th scope="col" className="px-2 py-2 text-right font-semibold first-letter:uppercase"><Link href={`/?d=${b}`} className="underline decoration-[var(--line)] underline-offset-4">{formatShortDate(b)}</Link></th>
                      <th scope="col" className="px-2 py-2 text-right font-semibold">Écart</th>
                    </tr>
                  </thead>
                  {groups.map((group) => (
                    <tbody key={group.title}>
                      <tr>
                        <th scope="rowgroup" colSpan={4} className="title border-t border-line px-2 pb-1 pt-4 text-left text-[14px]">{group.title}</th>
                      </tr>
                      {group.rows.map((row) => (
                        <tr key={row.label}>
                          <th scope="row" className="px-2 py-1.5 text-left font-normal text-fg2">{row.label}</th>
                          <td className="px-2 py-1.5 text-right font-semibold"><Value value={row.a} /></td>
                          <td className="px-2 py-1.5 text-right font-semibold"><Value value={row.b} /></td>
                          <td className="px-2 py-1.5 text-right text-[13px]"><Delta row={row} /></td>
                        </tr>
                      ))}
                    </tbody>
                  ))}
                </table>
                <p className="mt-3 px-2 text-[12.5px] text-fg3">Seules les données réellement présentes dans ces éditions sont comptées. « Absent » signale une valeur que l'édition ne contient pas.</p>
              </div>
            ) : null}
          </>
        )}
      </Card>

      <p className="mt-4 flex items-start gap-2 px-2 text-[13px] text-fg3">
        <ShieldCheck size={16} className="mt-px flex-none" aria-hidden />
        <span>
          Chaque édition est un fichier complet, jamais écrasé par la suivante : ses photographies, ses graphiques et ses sources restent consultables.{" "}
          {retentionDays
            ? `Conservation : les éditions de plus de ${plural(retentionDays, "jour", "jours")} ne sont plus affichées (réglage DAILY_RETENTION_DAYS).`
            : "Conservation : illimitée. Aucune édition n'est masquée tant que le réglage DAILY_RETENTION_DAYS n'est pas défini."}
        </span>
      </p>
    </div>
  );
}
