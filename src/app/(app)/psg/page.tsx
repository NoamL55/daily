import type { Metadata } from "next";
import Link from "next/link";
import { Activity, ChevronRight, ArrowDownLeft, ArrowRightLeft, ArrowUpRight, BarChart3, CalendarDays, ExternalLink, HeartPulse, History, Info as InfoIcon, ListOrdered, Mic, Newspaper, Radio, Search, Shirt, TriangleAlert, Trophy, Users } from "lucide-react";
import { ChartEngine } from "@/components/charts/ChartEngine";
import { ArticleCard, ArticleHero } from "@/components/sections/Articles";
import { INJURY_STATUS, InjuryCard, MatchCard as BriefingMatchCard, MatchStats, Pitch, PlayerCard, StandingsTable as BriefingStandingsTable } from "@/components/sections/Psg";
import { PlayerFace } from "@/components/sections/football/Crest";
import { LiveRefresher } from "@/components/sections/football/LiveRefresher";
import { MatchCard } from "@/components/sections/football/MatchCard";
import { Scoreboard } from "@/components/sections/football/Scoreboard";
import { StandingTable } from "@/components/sections/football/StandingTable";
import { StatsCompare } from "@/components/sections/football/StatsCompare";
import { SyncBadge } from "@/components/sections/football/SyncBadge";
import { Timeline } from "@/components/sections/football/Timeline";
import { TransferCard } from "@/components/sections/football/TransferCard";
import { RESULT_META, isLive, parisDate, parisMonth, parisShortDay, resultFor, type PsgResult } from "@/components/sections/football/format";
import { Card, CardHeader, Empty, PageTitle, Stat } from "@/components/ui/Card";
import { ConfirmationBadge } from "@/components/ui/Meta";
import { DataStateBadge } from "@/components/ui/DataStateBadge";
import { briefingSectionState } from "@/lib/data-state";
import { TABLE_SOURCE } from "@/lib/football/tables";
import { COMPETITIONS, competitionKey, currentSeason, filterSeason, isPsg, matchDetail, ORIGIN_LABEL, providerInfo, psgOverview, psgSeasonMatches, recentSeasons, seasonMatches, squad, standings, summarize, type Match, type PsgSeason, type SeasonFilters, type SeasonMatch, type SquadPlayer } from "@/lib/football";
import { ESPN_SOURCE } from "@/lib/football/espn";
import { loadMercato } from "@/lib/football/mercato";
import { reconcileLastResult } from "@/lib/football/reconcile";
import { byRecent, sortByProgress } from "@/lib/football/transfers";
import type { Cached } from "@/lib/football/cache";
import { withEdition } from "@/lib/nav";
import { formatDay } from "@/lib/time";
import { pageEdition, type PageSearch } from "@/lib/page";
import type { Briefing, Chart, Injury, Match as BriefingMatch } from "@/lib/schema/briefing";

export const metadata: Metadata = { title: "PSG" };

const VIEWS = [
  { key: "apercu", label: "Vue d'ensemble" },
  { key: "direct", label: "Direct" },
  { key: "calendrier", label: "Calendrier" },
  { key: "resultats", label: "Résultats" },
  { key: "classements", label: "Classements" },
  { key: "effectif", label: "Effectif" },
  { key: "statistiques", label: "Statistiques" },
  { key: "infirmerie", label: "Infirmerie" },
  { key: "actualites", label: "Actualités" },
  { key: "mercato", label: "Mercato" },
  { key: "historique", label: "Historique" },
] as const;
type View = (typeof VIEWS)[number]["key"];
/** Anciennes adresses des rubriques, conservées pour les liens existants. */
const LEGACY: Record<string, View> = { resume: "apercu", matchs: "resultats", classement: "classements", actus: "actualites" };

type Psg = Briefing["psg"];
type Info = ReturnType<typeof providerInfo>;
type Overview = Awaited<ReturnType<typeof psgOverview>>;
type Params = Record<string, string | string[] | undefined>;

const STATUS_ORDER: Injury["status"][] = ["out", "doubtful", "recovering", "unknown", "available"];
const PRESS_KIND = { conference: "Conférence de presse", interview: "Entretien", statement: "Déclaration" } as const;
const TRACKED = COMPETITIONS.filter((c) => c.key === "ligue1" || c.key === "ucl");

function viewHref(view: View, date: string | null, extra?: Record<string, string>): string {
  const q = new URLSearchParams(view === "apercu" ? {} : { vue: view });
  for (const [k, v] of Object.entries(extra ?? {})) if (v) q.set(k, v);
  const s = q.toString();
  return withEdition(s ? `/psg?${s}` : "/psg", date);
}

function psgSide(m: Match): "home" | "away" | null {
  return isPsg(m.home) ? "home" : isPsg(m.away) ? "away" : null;
}
function psgResult(m: Match): PsgResult | null {
  return resultFor(m, psgSide(m));
}
const byKickoff = (a: Match, b: Match) => Date.parse(a.kickoff) - Date.parse(b.kickoff);

function dedupe(list: Match[]): Match[] {
  return [...new Map(list.map((m) => [m.id, m])).values()];
}

function SectionTitle({ icon, children, count }: { icon: React.ReactNode; children: React.ReactNode; count?: number }) {
  return (
    <h2 className="mb-3 mt-1 flex items-center gap-2 px-1">
      <span style={{ color: "var(--tone)" }} aria-hidden>{icon}</span>
      <span className="title text-[19px]">{children}</span>
      {count !== undefined ? <span className="num text-[13px] text-fg3">{count}</span> : null}
    </h2>
  );
}

function Sync({ data, info, className = "" }: { data: Pick<Cached<unknown>, "fetchedAt" | "stale" | "error">; info: Info; className?: string }) {
  return <SyncBadge source={info.attribution} fetchedAt={data.fetchedAt} stale={data.stale} error={data.error} partial={info.partial} className={className} />;
}

function NoBriefing() {
  return <Card tone="psg"><Empty icon={<Trophy size={26} />} title="Aucun briefing disponible">Ces informations s&apos;afficheront dès qu&apos;un briefing valide aura été publié.</Empty></Card>;
}

function ProviderDown({ what }: { what: string }) {
  return <Card tone="psg"><Empty icon={<Trophy size={26} />} title={`${what} indisponible`}>Le fournisseur de données n&apos;a rien renvoyé et aucune copie en cache n&apos;existe. Réessayez dans quelques minutes.</Empty></Card>;
}

function FormRow({ matches }: { matches: Match[] }) {
  const recent = matches.map((m) => ({ m, r: psgResult(m) })).filter((x): x is { m: Match; r: PsgResult } => x.r !== null).slice(-5);
  if (!recent.length) return <Empty title="Forme non calculable">Aucun match terminé avec score n&apos;a été obtenu du fournisseur.</Empty>;
  return (
    <div className="px-5 pt-3">
      <div className="flex gap-2" aria-label={`Forme : ${recent.map((x) => RESULT_META[x.r].label).join(", ")}`}>
        {recent.map(({ m, r }) => (
          <Link key={m.id} href={`/psg/match/${m.id}`} className="pressable num grid size-[34px] place-items-center rounded-full text-[13px] font-bold text-white" style={{ background: RESULT_META[r].color }} title={`${m.home.name} ${m.score?.home} – ${m.score?.away} ${m.away.name}`}>{RESULT_META[r].short}</Link>
        ))}
      </div>
      <p className="mt-2 text-[12.5px] text-fg3">Calculée sur {recent.length === 1 ? "le dernier match terminé obtenu" : `les ${recent.length} derniers matchs terminés obtenus`}, du plus ancien au plus récent.</p>
    </div>
  );
}

function InjuryCounters({ injuries }: { injuries: Injury[] }) {
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
      {STATUS_ORDER.map((s) => (
        <li key={s} className="well min-w-0 px-3 py-2.5">
          <div className="num text-[26px] font-semibold leading-none tracking-tight">{injuries.filter((i) => i.status === s).length}</div>
          <div className="mt-1.5 flex items-center gap-1.5 text-[12.5px] text-fg2">
            <span className="dot !size-[8px]" style={{ color: INJURY_STATUS[s].color }} aria-hidden />
            <span className="min-w-0 leading-tight">{INJURY_STATUS[s].label}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}

function originNote(m: Match | SeasonMatch): string | undefined {
  if (!("origins" in m)) return undefined;
  if (m.origins.length === 1 && m.origins[0] === "briefing") return `Publié dans le briefing${m.briefingSource ? ` (${m.briefingSource.name})` : ""}`;
  return undefined;
}

function MatchGrid({ matches, results }: { matches: Array<Match | SeasonMatch>; results?: boolean }) {
  const months: Array<{ label: string; matches: Array<Match | SeasonMatch> }> = [];
  for (const m of matches) {
    const label = parisMonth(m.kickoff);
    const current = months[months.length - 1];
    if (current?.label === label) current.matches.push(m);
    else months.push({ label, matches: [m] });
  }
  return (
    <div className="space-y-6">
      {months.map((month) => (
        <section key={month.label} aria-label={month.label}>
          <SectionTitle icon={<CalendarDays size={18} />} count={month.matches.length}>{month.label}</SectionTitle>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {month.matches.map((m, i) => <MatchCard key={m.id} match={m} result={results ? psgResult(m) : null} index={i} note={originNote(m)} />)}
          </div>
        </section>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------ Vue d'ensemble */

async function OverviewView({ briefing, archiveDate, info }: { briefing: Briefing | null; archiveDate: string | null; info: Info }) {
  const psg = briefing?.psg ?? null;
  const date = briefing?.date ?? null;
  const [overview, table, mercato] = await Promise.all([psgOverview(), standings(TRACKED[0].id), loadMercato(briefing, archiveDate)]);
  const recentTransfers = byRecent(mercato.transfers).slice(0, 2);
  const all = dedupe([...overview.next.value, ...overview.last.value]).sort(byKickoff);
  const live = all.find(isLive);
  const next = live ?? all.find((m) => m.status === "scheduled");
  const finished = all.filter((m) => m.status === "finished");
  // Dernier résultat réconcilié avec le briefing : le plus récent gagne, une divergence est signalée.
  const lastResult = reconcileLastResult(finished, psg?.matches ?? []);
  const last = lastResult?.match;
  const lead = psg ? (psg.news.find((a) => a.importance === "lead") ?? psg.news[0]) : undefined;
  const otherNews = psg ? psg.news.filter((a) => a !== lead).slice(0, 2) : [];
  const concerned = psg ? psg.injuries.filter((i) => i.status !== "available") : [];

  return (
    <div className="space-y-4">
      <Sync data={overview.next} info={info} className="px-1" />
      <div className="grid gap-4 lg:grid-cols-12">
        <section className="flex flex-col lg:col-span-7" aria-label="Prochain match">
          <SectionTitle icon={live ? <Radio size={18} /> : <CalendarDays size={18} />}>{live ? "Match en cours" : "Prochain match"}</SectionTitle>
          {next ? <Scoreboard match={next} href={`/psg/match/${next.id}`} /> : <Card tone="psg" className="flex-1"><Empty icon={<CalendarDays size={26} />} title="Aucun match à venir">Le fournisseur ne renvoie aucun match programmé pour le moment.</Empty></Card>}
        </section>
        <section className="flex flex-col lg:col-span-5" aria-label="Dernier résultat">
          <SectionTitle icon={<Trophy size={18} />}>Dernier résultat</SectionTitle>
          {last ? <Scoreboard match={last} href={lastResult?.origin === "provider" ? `/psg/match/${last.id}` : undefined} compact /> : <Card tone="psg" className="flex-1"><Empty icon={<Trophy size={26} />} title="Aucun résultat">Ni le fournisseur ni le briefing ne contiennent de match terminé.</Empty></Card>}
          {lastResult ? (
            <p className="mt-2 flex items-start gap-1.5 px-1 text-[12.5px] text-fg3" role={lastResult.divergence ? "note" : undefined}>
              {lastResult.divergence ? <TriangleAlert size={14} className="mt-px flex-none" style={{ color: "var(--warn)" }} aria-hidden /> : null}
              <span>
                Source : {lastResult.origin === "provider" ? info.attribution.name : "briefing quotidien"}
                {lastResult.confirmedByBoth ? ", confirmé par le briefing" : ""}
                {lastResult.divergence ? `. ${lastResult.divergence.message}` : ""}
              </span>
            </p>
          ) : null}
        </section>

        <Card tone="psg" className="pb-4 lg:col-span-5" label="Forme récente">
          <CardHeader icon={<Activity size={17} />} title="Forme récente" href={viewHref("resultats", archiveDate)} />
          <FormRow matches={finished} />
        </Card>

        <Card tone="psg" className="overflow-hidden lg:col-span-7" label="Classement Ligue 1">
          <CardHeader icon={<ListOrdered size={17} />} title={table.value?.competition.name ?? TRACKED[0].name} href={viewHref("classements", archiveDate)} />
          {table.value ? <div className="pt-2"><StandingTable standing={table.value} limit={5} linkTeams /></div> : <Empty icon={<ListOrdered size={26} />} title="Classement non disponible">Le fournisseur n&apos;a pas renvoyé le classement de la saison {currentSeason()}.</Empty>}
        </Card>

        <Card tone="psg" className="pb-4 lg:col-span-12" label="Infirmerie">
          <CardHeader icon={<HeartPulse size={17} />} title="Infirmerie" href={viewHref("infirmerie", archiveDate)} meta={psg?.injuries.length ? <span className="num">{concerned.length} joueur{concerned.length > 1 ? "s" : ""} concerné{concerned.length > 1 ? "s" : ""}</span> : null} />
          {!psg ? (
            <Empty title="Aucun briefing disponible">Les informations médicales viennent du briefing quotidien.</Empty>
          ) : concerned.length ? (
            <div className="grid gap-2 px-5 pt-3 md:grid-cols-2 xl:grid-cols-3">
              {[...concerned].sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status)).slice(0, 3).map((i) => <InjuryCard key={i.id} injury={i} compact />)}
            </div>
          ) : (
            <Empty icon={<HeartPulse size={26} />} title="Aucune alerte médicale">Le briefing ne signale aucun joueur indisponible. Cela ne garantit pas que l&apos;effectif soit au complet.</Empty>
          )}
        </Card>

        <Card tone="psg" className="pb-4 lg:col-span-12" label="Mercato">
          <CardHeader icon={<ArrowRightLeft size={17} />} title="Mercato" href={viewHref("mercato", archiveDate)} meta={mercato.transfers.length ? <span className="num">{mercato.transfers.length} dossier{mercato.transfers.length > 1 ? "s" : ""}</span> : null} />
          {recentTransfers.length ? (
            <div className="space-y-3 px-5 pt-3">
              <div className="grid gap-2 md:grid-cols-2">{recentTransfers.map((t) => <TransferCard key={t.id} transfer={t} compact />)}</div>
              <p className="text-[12.5px] text-fg3">{MERCATO_WARNING}</p>
            </div>
          ) : (
            <Empty icon={<ArrowRightLeft size={26} />} title="Aucun dossier publié">Aucune rumeur ni officialisation n&apos;a été publiée dans les dernières éditions du briefing.</Empty>
          )}
        </Card>

        <section className="lg:col-span-12" aria-label="À la une">
          <SectionTitle icon={<Newspaper size={18} />}>À la une</SectionTitle>
          {lead && date ? (
            <div className="space-y-4">
              <ArticleHero article={lead} section="psg" date={date} />
              {otherNews.length ? <div className="grid gap-4 sm:grid-cols-2">{otherNews.map((a) => <ArticleCard key={a.id} article={a} section="psg" date={date} />)}</div> : null}
            </div>
          ) : (
            <Card tone="psg"><Empty icon={<Newspaper size={26} />} title="Aucun article">Aucune actualité du club n&apos;a été fournie dans le briefing.</Empty></Card>
          )}
        </section>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------- Direct */

async function DirectView({ info }: { info: Info }) {
  const overview: Overview = await psgOverview();
  const all = dedupe([...overview.next.value, ...overview.last.value]).sort(byKickoff);
  const live = all.find(isLive);
  const next = all.find((m) => m.status === "scheduled");
  const detail = live ? await matchDetail(live.id, live) : null;
  const shown = detail?.value ?? live;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <Sync data={detail ?? overview.next} info={info} />
        <LiveRefresher intervalMs={overview.ttl} />
      </div>
      {shown ? (
        <>
          <Scoreboard match={shown} href={`/psg/match/${shown.id}`} />
          <p className="px-1 text-[12.5px] text-fg3">Relevé périodique du fournisseur : le score et les événements peuvent avoir quelques minutes de retard.</p>
          {detail?.value ? (
            <div className="grid gap-4 lg:grid-cols-2">
              <Card tone="psg" className="p-5" label="Chronologie"><h2 className="title mb-3 text-[15px]">Chronologie</h2><Timeline match={detail.value} partial={info.partial} /></Card>
              <Card tone="psg" className="p-5" label="Statistiques"><h2 className="title mb-3 text-[15px]">Statistiques</h2><StatsCompare stats={detail.value.stats} home={detail.value.home} away={detail.value.away} /></Card>
            </div>
          ) : null}
          <Link href={`/psg/match/${shown.id}`} className="pressable glass-clear inline-flex items-center gap-2 rounded-full px-4 py-2 text-[14px] font-semibold">Ouvrir le Match Center</Link>
        </>
      ) : (
        <>
          <Card tone="psg" className="p-5" label="Aucun match en cours">
            <h2 className="title text-[17px]">Aucun match en cours</h2>
            <p className="mt-1 text-[13.5px] text-fg2">Le PSG ne joue pas en ce moment. Cette page se relit toute seule : le score apparaîtra ici dès que le fournisseur signalera le coup d&apos;envoi.</p>
          </Card>
          {next ? <Scoreboard match={next} href={`/psg/match/${next.id}`} /> : <Card tone="psg"><Empty icon={<CalendarDays size={26} />} title="Aucun match programmé">Le fournisseur ne renvoie aucun prochain match.</Empty></Card>}
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------ Calendrier, résultats */

type SeasonMode = "calendrier" | "resultats" | "historique";

function seasonFilters(params: Params): SeasonFilters {
  const venue = param(params, "lieu");
  const res = param(params, "res");
  return {
    comp: /^[a-z0-9:\s-]{1,60}$/.test(param(params, "comp")) ? param(params, "comp") : "",
    venue: venue === "domicile" || venue === "exterieur" ? venue : "",
    res: res === "v" || res === "n" || res === "d" ? res : "",
  };
}

/** Compétitions réellement présentes dans les matchs obtenus, pour le filtre. */
function competitionOptions(matches: SeasonMatch[]): Array<{ key: string; name: string }> {
  const out = new Map<string, string>();
  for (const c of COMPETITIONS) if (matches.some((m) => competitionKey(m) === c.key)) out.set(c.key, c.name);
  for (const m of matches) {
    const k = competitionKey(m);
    if (!out.has(k)) out.set(k, m.competition.name);
  }
  return [...out].map(([key, name]) => ({ key, name }));
}

function Coverage({ data, info, shown }: { data: PsgSeason; info: Info; shown: number }) {
  const n = data.matches.length;
  const fromBriefing = data.matches.filter((m) => m.origins.length === 1 && m.origins[0] === "briefing").length;
  return (
    <Card tone="psg" className="p-4" label="Matchs disponibles">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="flex min-w-0 items-start gap-2 text-[14px]">
          <span className="mt-0.5 flex-none" style={{ color: data.truncated ? "var(--warn)" : "var(--tone)" }} aria-hidden>{data.truncated ? <TriangleAlert size={16} /> : <InfoIcon size={16} />}</span>
          <span>
            <span className="num font-semibold">{n}</span> match{n > 1 ? "s" : ""} disponible{n > 1 ? "s" : ""} sur la saison {data.season.replace("-", " - ")}
            {data.truncated ? ", liste incomplète avec l'offre gratuite" : ""}
            {shown !== n ? <span className="text-fg3"> · {shown} après filtres</span> : null}
          </span>
        </p>
        <Sync data={data.freshness} info={info} />
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-fg3">
        {data.sources.map((s) => (
          <li key={s.key}>
            {s.name} : <span className="num">{s.psg}</span> match{s.psg > 1 ? "s" : ""} du PSG
            {s.rounds ? ` · ${s.rounds.loaded} journée${s.rounds.loaded > 1 ? "s" : ""} sur ${s.rounds.total} chargée${s.rounds.loaded > 1 ? "s" : ""}` : s.truncated ? ` · liste coupée à ${s.returned} rencontres` : ""}
            {s.stale ? " · fournisseur indisponible" : ""}
          </li>
        ))}
        {fromBriefing ? <li>Briefing quotidien : <span className="num">{fromBriefing}</span> match{fromBriefing > 1 ? "s" : ""} absent{fromBriefing > 1 ? "s" : ""} du fournisseur</li> : null}
      </ul>
      {data.truncated ? (
        <p className="mt-2 text-[12.5px] text-fg3">
          L&apos;offre gratuite de {info.attribution.name} renvoie au plus 15 rencontres par compétition et par saison ; le championnat est complété journée par journée au fil des affichages. Aucun match manquant n&apos;est reconstitué ni deviné.
        </p>
      ) : null}
    </Card>
  );
}

function SeasonFilterForm({ mode, season, seasons, filters, options, archiveDate }: { mode: SeasonMode; season: string; seasons?: string[]; filters: SeasonFilters; options: Array<{ key: string; name: string }>; archiveDate: string | null }) {
  const active = Boolean(filters.comp || filters.venue || filters.res || (seasons && season !== seasons[0]));
  return (
    <Card tone="psg" className="p-4" label="Filtres">
      <form method="get" action="/psg" className={`grid gap-3 sm:grid-cols-2 lg:items-end ${seasons ? "lg:grid-cols-[repeat(4,minmax(0,1fr))_auto]" : "lg:grid-cols-[repeat(3,minmax(0,1fr))_auto]"}`}>
        <input type="hidden" name="vue" value={mode} />
        {archiveDate ? <input type="hidden" name="d" value={archiveDate} /> : null}
        {seasons ? (
          <label className="flex min-w-0 flex-col gap-1 text-[12.5px] text-fg3">Saison
            <select name="saison" defaultValue={season} className={SELECT}>{seasons.map((s) => <option key={s} value={s}>{s.replace("-", " - ")}</option>)}</select>
          </label>
        ) : null}
        <label className="flex min-w-0 flex-col gap-1 text-[12.5px] text-fg3">Compétition
          <select name="comp" defaultValue={filters.comp} className={SELECT}><option value="">Toutes</option>{options.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}</select>
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-[12.5px] text-fg3">Lieu
          <select name="lieu" defaultValue={filters.venue} className={SELECT}><option value="">Domicile et extérieur</option><option value="domicile">Domicile</option><option value="exterieur">Extérieur</option></select>
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-[12.5px] text-fg3">Résultat
          <select name="res" defaultValue={filters.res} className={SELECT}><option value="">Tous</option><option value="v">Victoire</option><option value="n">Nul</option><option value="d">Défaite</option></select>
        </label>
        <button type="submit" className="pressable inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2 text-[14px] font-semibold text-white" style={{ background: "var(--tone)" }}><Search size={15} aria-hidden />Filtrer</button>
      </form>
      {active ? <Link href={viewHref(mode, archiveDate)} className="mt-3 inline-block text-[12.5px] text-fg3 underline underline-offset-2">Réinitialiser les filtres</Link> : null}
    </Card>
  );
}

function SeasonRecord({ matches }: { matches: SeasonMatch[] }) {
  const s = summarize(matches);
  if (!s.played) return <Card tone="psg"><Empty icon={<Trophy size={26} />} title="Aucun match terminé">Aucun match terminé avec score ne correspond : le bilan n&apos;est pas calculé.</Empty></Card>;
  const diff = s.goalsFor - s.goalsAgainst;
  const streak = s.streak ? `${s.streak.count} ${s.streak.outcome === "W" ? `victoire${s.streak.count > 1 ? "s" : ""}` : s.streak.outcome === "D" ? `nul${s.streak.count > 1 ? "s" : ""}` : `défaite${s.streak.count > 1 ? "s" : ""}`}` : "–";
  return (
    <Card tone="psg" className="p-4" label="Bilan">
      <h2 className="title flex items-center gap-2 text-[15px]"><Activity size={17} style={{ color: "var(--tone)" }} aria-hidden />Bilan sur les matchs disponibles</h2>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-8">
        <Stat label="Joués" value={s.played} />
        <Stat label="Victoires" value={s.won} />
        <Stat label="Nuls" value={s.drawn} />
        <Stat label="Défaites" value={s.lost} />
        <Stat label="Buts pour" value={s.goalsFor} />
        <Stat label="Buts contre" value={s.goalsAgainst} />
        <Stat label="Différence" value={diff > 0 ? `+${diff}` : diff} />
        <Stat label="Série en cours" value={streak} hint={s.unbeaten ? `${s.unbeaten} sans défaite` : "Dernier match perdu"} />
      </div>
      <p className="mt-3 text-[12.5px] text-fg3">Calcul sur {s.played} match{s.played > 1 ? "s" : ""} terminé{s.played > 1 ? "s" : ""} réellement disponible{s.played > 1 ? "s" : ""}{s.first && s.last ? `, du ${parisDate(s.first)} au ${parisDate(s.last)}` : ""}. Les matchs absents de la liste ne sont pas comptés.</p>
    </Card>
  );
}

function SeasonCharts({ matches, info, asOf }: { matches: SeasonMatch[]; info: Info; asOf: string }) {
  const rows = matches
    .map((m) => ({ m, r: psgResult(m), side: psgSide(m) }))
    .filter((x): x is { m: SeasonMatch; r: PsgResult; side: "home" | "away" } => x.r !== null && x.side !== null)
    .sort((a, b) => byKickoff(a.m, b.m));
  if (rows.length < 2) return null;
  const source = { name: info.attribution.name, url: info.attribution.url };
  const cumulative = rows.reduce<number[]>((acc, { r }) => [...acc, (acc[acc.length - 1] ?? 0) + (r === "W" ? 3 : r === "D" ? 1 : 0)], []);
  const charts: Chart[] = [
    {
      id: "psg-saison-buts",
      type: "bar",
      title: "Buts marqués et encaissés par match",
      unit: "buts",
      series: [
        { key: "scored", label: "Buts marqués", color: "var(--ok)" },
        { key: "conceded", label: "Buts encaissés", color: "var(--bad)" },
      ],
      data: rows.map(({ m, side }) => {
        const other = side === "home" ? m.away : m.home;
        return { label: `${parisShortDay(m.kickoff)} · ${other.short ?? other.name}`, scored: m.score![side], conceded: m.score![side === "home" ? "away" : "home"] };
      }),
      source,
      asOf,
    },
    {
      id: "psg-saison-points",
      type: "line",
      title: "Points cumulés (3 par victoire, 1 par nul)",
      unit: "points",
      series: [{ key: "points", label: "Points cumulés", color: "var(--tone)" }],
      data: rows.map(({ m }, i) => ({ label: parisShortDay(m.kickoff), points: cumulative[i] })),
      source,
      asOf,
    },
    {
      id: "psg-saison-resultats",
      type: "pie",
      title: "Répartition des résultats",
      series: [{ key: "value", label: "Matchs" }],
      data: [
        { label: "Victoires", value: rows.filter((x) => x.r === "W").length },
        { label: "Nuls", value: rows.filter((x) => x.r === "D").length },
        { label: "Défaites", value: rows.filter((x) => x.r === "L").length },
      ].filter((d) => d.value > 0),
      source,
      asOf,
    },
  ];
  return (
    <section aria-label="Graphiques de la saison">
      <SectionTitle icon={<BarChart3 size={18} />}>Graphiques</SectionTitle>
      <p className="mb-3 px-1 text-[12.5px] text-fg3">Calculés uniquement sur les {rows.length} matchs terminés disponibles ci-dessous{info.partial ? " (liste partielle avec l'offre gratuite)" : ""}. Les points cumulés comptent toutes compétitions confondues et ne remplacent pas le classement officiel.</p>
      <div className="grid gap-4 lg:grid-cols-2">
        {charts.map((c, i) => <Card key={c.id} tone="psg" as="div" className={`min-w-0 p-4 ${c.type === "bar" ? "lg:col-span-2" : ""}`} index={i}><ChartEngine chart={c} bare /></Card>)}
      </div>
    </section>
  );
}

async function SeasonView({ mode, psg, params, archiveDate, info }: { mode: SeasonMode; psg: Psg | null; params: Params; archiveDate: string | null; info: Info }) {
  const seasons = mode === "historique" ? recentSeasons(4).slice(1) : undefined;
  const season = seasons ? (seasons.includes(param(params, "saison")) ? param(params, "saison") : seasons[0]) : currentSeason();
  const filters = seasonFilters(params);
  const data = await psgSeasonMatches(season, psg?.matches ?? []);
  const filtered = filterSeason(data.matches, filters);
  const list = mode === "calendrier" ? filtered : [...filtered].reverse();
  const shown = mode === "resultats" ? list.filter((m) => m.status === "finished") : list;
  const upcoming = mode === "calendrier" ? shown.filter((m) => m.status !== "finished").length : 0;

  return (
    <div className="space-y-5">
      <SeasonFilterForm mode={mode} season={season} seasons={seasons} filters={filters} options={competitionOptions(data.matches)} archiveDate={archiveDate} />
      <Coverage data={data} info={info} shown={filtered.length} />
      <SeasonRecord matches={filtered} />
      {mode !== "calendrier" ? <SeasonCharts matches={filtered} info={info} asOf={parisDate(data.freshness.fetchedAt)} /> : null}
      {shown.length ? (
        <>
          {mode === "calendrier" ? <p className="px-1 text-[13px] text-fg2">{shown.length - upcoming} match{shown.length - upcoming > 1 ? "s" : ""} joué{shown.length - upcoming > 1 ? "s" : ""}, {upcoming} à venir, du plus ancien au plus récent.</p> : null}
          <MatchGrid matches={shown} results />
        </>
      ) : data.freshness.stale && !data.matches.length ? (
        <ProviderDown what={mode === "calendrier" ? "Calendrier" : mode === "resultats" ? "Résultats" : "Historique"} />
      ) : (
        <Card tone="psg"><Empty icon={mode === "historique" ? <History size={26} /> : <CalendarDays size={26} />} title="Aucun match trouvé">{data.matches.length ? "Aucun match disponible ne correspond à ces filtres." : `Aucun match du PSG n'a été obtenu pour la saison ${season}.`}</Empty></Card>
      )}
      {mode === "resultats" && psg?.matches.length ? (
        <section aria-label="Matchs publiés dans le briefing">
          <SectionTitle icon={<Newspaper size={18} />} count={psg.matches.length}>Détails publiés dans le briefing</SectionTitle>
          <BriefingMatches matches={psg.matches} />
        </section>
      ) : null}
      {mode !== "historique" ? <p className="px-1 text-[12.5px] text-fg3">Les trois saisons précédentes sont consultables dans l&apos;onglet Historique. Origine des matchs : {Object.values(ORIGIN_LABEL).join(", ").toLowerCase()}.</p> : null}
    </div>
  );
}

function BriefingMatches({ matches }: { matches: BriefingMatch[] }) {
  const sorted = [...matches].sort((a, b) => Date.parse(a.kickoff) - Date.parse(b.kickoff));
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      {sorted.map((m) => {
        const hasStats = Boolean(m.stats?.length);
        const hasLineup = Boolean(m.lineup?.players.length);
        if (!hasStats && !hasLineup) return <BriefingMatchCard key={m.id} match={m} />;
        return (
          <div key={m.id} className="grid gap-4 lg:grid-cols-12 xl:col-span-2">
            <div className="flex flex-col lg:col-span-5 [&>article]:flex-1"><BriefingMatchCard match={m} /></div>
            <Card tone="psg" className="p-5 lg:col-span-7" label={`Détails du match ${m.home.name} – ${m.away.name}`}>
              <div className={`grid gap-6 ${hasStats && hasLineup ? "md:grid-cols-2" : ""}`}>
                {hasStats ? <div><h3 className="title mb-3 text-[15px]">Statistiques du match</h3><MatchStats match={m} /></div> : null}
                {hasLineup ? <div><h3 className="title mb-3 text-[15px]">Composition</h3><Pitch lineup={m.lineup} /></div> : null}
              </div>
            </Card>
          </div>
        );
      })}
    </div>
  );
}

/* ---------------------------------------------------------------- Classements */

async function StandingsView({ psg, info }: { psg: Psg | null; info: Info }) {
  const tables = await Promise.all(TRACKED.map(async (c) => ({ c, t: await standings(c.id) })));
  return (
    <div className="space-y-8">
      <Link href="/football" className="pressable glass-clear inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[14px] font-semibold text-fg2">
        <Trophy size={15} aria-hidden />Voir tous les championnats<ChevronRight size={15} aria-hidden />
      </Link>
      <div className="grid gap-4 min-[1800px]:grid-cols-2">
        {tables.map(({ c, t }, i) => (
          <Card key={c.key} tone="psg" className="overflow-hidden" index={i} label={`Classement, ${c.name}`}>
            <CardHeader icon={<Trophy size={17} />} title={c.name} meta={t.value ? <span className="num">Saison {t.value.season}</span> : null} />
            {t.value ? (
              <div className="pt-2"><StandingTable standing={t.value} full linkTeams /></div>
            ) : (
              <Empty icon={<ListOrdered size={26} />} title="Classement non disponible">{t.stale ? "Le fournisseur ne répond pas et aucune copie en cache n'existe." : `Le fournisseur ne publie pas de classement pour ${c.name} sur la saison ${currentSeason()}.`}</Empty>
            )}
            <Sync data={t} info={t.full ? { ...info, attribution: { ...TABLE_SOURCE }, partial: false } : info} className="border-t border-line px-4 py-3" />
          </Card>
        ))}
      </div>
      {psg?.standings.length && tables.some(({ t }) => !t.value) ? (
        <section aria-label="Classements publiés dans le briefing">
          <SectionTitle icon={<Newspaper size={18} />}>Classements publiés dans le briefing</SectionTitle>
          <div className={`grid gap-4 ${psg.standings.length > 1 ? "2xl:grid-cols-2" : ""}`}>
            {psg.standings.map((s, i) => (
              <Card key={`${s.competition}-${i}`} tone="psg" className="overflow-hidden" index={i} label={`Classement, ${s.competition}`}>
                <CardHeader icon={<Trophy size={17} />} title={s.competition} meta={<span className="num">{s.rows.length} équipes</span>} />
                <div className="pt-2"><BriefingStandingsTable standing={s} /></div>
              </Card>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------- Effectif */

const GROUPS: Array<{ key: string; label: string; test: (p: string) => boolean }> = [
  { key: "g", label: "Gardiens", test: (p) => /goal|keeper/.test(p) },
  { key: "d", label: "Défenseurs", test: (p) => /back|defen/.test(p) && !/mid/.test(p) },
  { key: "m", label: "Milieux", test: (p) => /mid/.test(p) },
  { key: "a", label: "Attaquants", test: (p) => /wing|forward|striker|attack/.test(p) },
];

const POSITION_FR: Record<string, string> = {
  goalkeeper: "Gardien",
  "centre-back": "Défenseur central",
  "left-back": "Latéral gauche",
  "right-back": "Latéral droit",
  defender: "Défenseur",
  "defensive midfield": "Milieu défensif",
  "central midfield": "Milieu central",
  "attacking midfield": "Milieu offensif",
  midfielder: "Milieu",
  "left winger": "Ailier gauche",
  "right winger": "Ailier droit",
  "centre-forward": "Avant-centre",
  forward: "Attaquant",
  manager: "Entraîneur",
};

function positionFr(p?: string): string {
  if (!p) return "Poste non fourni";
  return POSITION_FR[p.toLowerCase()] ?? p;
}

function SquadCard({ p, index }: { p: SquadPlayer; index: number }) {
  return (
    <Link href={`/psg/joueur/${p.id}`} data-tone="psg" className="glass lift materialize pressable flex items-center gap-3.5 p-4" style={{ "--i": index } as React.CSSProperties}>
      <PlayerFace name={p.name} photo={p.photo} size={64} />
      <span className="min-w-0 flex-1">
        <span className="title block min-w-0 break-words text-[16px]">{p.name}</span>
        <span className="block min-w-0 break-words text-[13px] text-fg2">{positionFr(p.position)}</span>
        {p.nationality ? <span className="block min-w-0 break-words text-[12px] text-fg3">{p.nationality}</span> : null}
      </span>
      {p.number !== undefined ? <span className="num display flex-none text-[30px]" style={{ color: "color-mix(in srgb, var(--tone) 70%, var(--fg))" }} aria-label={`Numéro ${p.number}`}>{p.number}</span> : null}
    </Link>
  );
}

async function SquadView({ psg, info }: { psg: Psg | null; info: Info }) {
  const result = await squad();
  const players = result.value.filter((p) => !/manager|coach/i.test(p.position ?? ""));
  const groups = GROUPS.map((g) => ({ ...g, players: players.filter((p) => g.test((p.position ?? "").toLowerCase())) }));
  const placed = new Set(groups.flatMap((g) => g.players.map((p) => p.id)));
  const others = players.filter((p) => !placed.has(p.id));
  return (
    <div className="space-y-6">
      <Sync data={result} info={info} className="px-1" />
      {players.length ? (
        <>
          {[...groups, { key: "x", label: "Poste non précisé", players: others }].filter((g) => g.players.length).map((g) => (
            <section key={g.key} aria-label={g.label}>
              <SectionTitle icon={<Users size={18} />} count={g.players.length}>{g.label}</SectionTitle>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{g.players.map((p, i) => <SquadCard key={p.id} p={p} index={i} />)}</div>
            </section>
          ))}
          {providerInfo().partial ? <p className="px-1 text-[12.5px] text-fg3">Effectif partiel : l&apos;offre gratuite du fournisseur ne renvoie qu&apos;une partie des joueurs ({players.length} ici).</p> : null}
        </>
      ) : result.stale ? (
        <ProviderDown what="Effectif" />
      ) : (
        <Card tone="psg"><Empty icon={<Shirt size={26} />} title="Effectif non fourni">Le fournisseur ne renvoie aucun joueur pour le club.</Empty></Card>
      )}
      {psg?.players.length ? (
        <section aria-label="Fiches publiées dans le briefing">
          <SectionTitle icon={<Newspaper size={18} />} count={psg.players.length}>Fiches publiées dans le briefing</SectionTitle>
          <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">{psg.players.map((p) => <PlayerCard key={p.id} player={p} />)}</div>
        </section>
      ) : null}
    </div>
  );
}

/* --------------------------------------------------------------- Statistiques */

async function StatsView({ psg, info }: { psg: Psg | null; info: Info }) {
  const [overview, season] = await Promise.all([psgOverview(), seasonMatches(TRACKED[0].id, currentSeason())]);
  const played = dedupe([...overview.last.value, ...season.value.filter((m) => psgSide(m) !== null)])
    .filter((m) => m.status === "finished" && m.score && psgSide(m))
    .sort(byKickoff);
  const source = { name: info.attribution.name, url: info.attribution.url };
  const asOf = parisDate(overview.last.fetchedAt);
  const rows = played.map((m) => {
    const side = psgSide(m)!;
    const other = side === "home" ? m.away : m.home;
    return { m, scored: m.score![side], conceded: m.score![side === "home" ? "away" : "home"], label: `${parisShortDay(m.kickoff)} · ${other.short ?? other.name}`, r: psgResult(m)! };
  });
  const count = (r: PsgResult) => rows.filter((x) => x.r === r).length;
  const scored = rows.reduce((s, x) => s + x.scored, 0);
  const conceded = rows.reduce((s, x) => s + x.conceded, 0);
  const charts: Chart[] = rows.length
    ? [
        {
          id: "psg-bilan",
          type: "stat-cards",
          title: "Bilan des matchs obtenus",
          data: [
            { label: "Matchs", value: rows.length },
            { label: "Victoires", value: count("W") },
            { label: "Nuls", value: count("D") },
            { label: "Défaites", value: count("L") },
            { label: "Buts marqués", value: scored },
            { label: "Buts encaissés", value: conceded },
          ],
          source,
          asOf,
        },
        {
          id: "psg-buts",
          type: "bar",
          title: "Buts marqués et encaissés par match",
          unit: "buts",
          series: [
            { key: "scored", label: "Buts marqués", color: "var(--ok)" },
            { key: "conceded", label: "Buts encaissés", color: "var(--bad)" },
          ],
          data: rows.map((x) => ({ label: x.label, scored: x.scored, conceded: x.conceded })),
          source,
          asOf,
        },
        {
          id: "psg-resultats",
          type: "pie",
          title: "Répartition des résultats",
          series: [{ key: "value", label: "Matchs" }],
          data: [
            { label: "Victoires", value: count("W") },
            { label: "Nuls", value: count("D") },
            { label: "Défaites", value: count("L") },
          ].filter((d) => d.value > 0),
          source,
          asOf,
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      <section aria-label="Statistiques calculées">
        <SectionTitle icon={<BarChart3 size={18} />}>Calculées à partir des matchs obtenus</SectionTitle>
        <Sync data={overview.last} info={info} className="mb-3 px-1" />
        {rows.length ? (
          <>
            <p className="mb-3 px-1 text-[13.5px] text-fg2">
              Calcul sur {rows.length} match{rows.length > 1 ? "s" : ""} terminé{rows.length > 1 ? "s" : ""} renvoyé{rows.length > 1 ? "s" : ""} par le fournisseur, du {parisDate(rows[0].m.kickoff)} au {parisDate(rows[rows.length - 1].m.kickoff)}
              {info.partial ? " (offre gratuite : tous les matchs de la saison ne sont pas fournis)" : ""}. Aucun chiffre n&apos;est extrapolé.
            </p>
            <div className="grid gap-4 lg:grid-cols-2">
              {charts.map((c, i) => <Card key={c.id} tone="psg" as="div" className={`min-w-0 p-4 ${c.type === "bar" ? "lg:col-span-2" : ""}`} index={i}><ChartEngine chart={c} bare /></Card>)}
            </div>
          </>
        ) : (
          <Card tone="psg"><Empty icon={<BarChart3 size={26} />} title="Aucun match exploitable">Le fournisseur n&apos;a renvoyé aucun match terminé avec score : aucune statistique n&apos;est calculée.</Empty></Card>
        )}
      </section>
      <section aria-label="Statistiques du briefing">
        <SectionTitle icon={<Newspaper size={18} />} count={psg?.statistics.length || undefined}>Publiées dans le briefing</SectionTitle>
        {psg?.statistics.length ? (
          <div className="grid gap-4 lg:grid-cols-2">{psg.statistics.map((c, i) => <Card key={c.id} tone="psg" as="div" className="min-w-0 p-4" index={i}><ChartEngine chart={c} bare /></Card>)}</div>
        ) : (
          <Card tone="psg"><Empty icon={<BarChart3 size={26} />} title="Aucune statistique">Aucun graphique sourcé n&apos;a été fourni dans le briefing.</Empty></Card>
        )}
      </section>
    </div>
  );
}

/* ----------------------------------------------------------------- Infirmerie */

function Infirmary({ psg }: { psg: Psg }) {
  const sorted = [...psg.injuries].sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status));
  return (
    <div className="space-y-4">
      <Card tone="psg" className="p-5" label="État de l'effectif">
        <h2 className="title flex items-center gap-2 text-[15px]"><span style={{ color: "var(--tone)" }} aria-hidden><HeartPulse size={17} /></span>État de l&apos;effectif</h2>
        <div className="mt-3"><InjuryCounters injuries={psg.injuries} /></div>
        <p className="mt-3 text-[12.5px] text-fg3">Légende : rouge, indisponible. Orange, incertain. Bleu, reprise progressive. Vert, disponible. Gris, information insuffisante. Une mise au repos, une suspension ou une maladie ne sont jamais présentées comme une blessure.</p>
      </Card>
      {sorted.length ? (
        <div className="grid items-start gap-4 md:grid-cols-2 2xl:grid-cols-3">{sorted.map((i) => <InjuryCard key={i.id} injury={i} />)}</div>
      ) : (
        <Card tone="psg"><Empty icon={<HeartPulse size={26} />} title="Aucune information médicale">Le briefing ne signale aucun joueur à l&apos;infirmerie. Cela ne garantit pas que l&apos;effectif soit au complet.</Empty></Card>
      )}
      <Card tone="psg" className="p-5" label="Fiabilité des informations">
        <h2 className="title text-[15px]">Fiabilité des informations</h2>
        <p className="mt-1 text-[13.5px] text-fg2">Chaque fiche indique d&apos;où vient l&apos;information. Une date de retour n&apos;apparaît que si une source la donne.</p>
        <ul className="mt-3 grid gap-2 text-[13px] text-fg2 sm:grid-cols-2">
          <li className="well flex items-start gap-2.5 px-3 py-2.5"><ConfirmationBadge value="official" /><span>Communiqué ou point médical du club.</span></li>
          <li className="well flex items-start gap-2.5 px-3 py-2.5"><ConfirmationBadge value="press" /><span>Information d&apos;un journaliste fiable, non confirmée par le club.</span></li>
          <li className="well flex items-start gap-2.5 px-3 py-2.5"><ConfirmationBadge value="rumor" /><span>Bruit non recoupé, à prendre avec prudence.</span></li>
          <li className="well flex items-start gap-2.5 px-3 py-2.5"><ConfirmationBadge value="unconfirmed" /><span>Information que rien ne permet encore de confirmer.</span></li>
        </ul>
      </Card>
    </div>
  );
}

/* ----------------------------------------------------------------- Actualités */

function News({ psg, date }: { psg: Psg; date: string }) {
  const lead = psg.news.find((a) => a.importance === "lead") ?? psg.news[0];
  const others = psg.news.filter((a) => a !== lead);
  return (
    <div className="space-y-6">
      <section aria-label="Articles">
        {lead ? (
          <div className="space-y-4">
            <ArticleHero article={lead} section="psg" date={date} priority />
            {others.length ? <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">{others.map((a) => <ArticleCard key={a.id} article={a} section="psg" date={date} />)}</div> : null}
          </div>
        ) : (
          <Card tone="psg"><Empty icon={<Newspaper size={26} />} title="Aucun article">Aucune actualité du club n&apos;a été fournie dans ce briefing.</Empty></Card>
        )}
      </section>
      <section aria-label="Conférences et déclarations">
        <SectionTitle icon={<Mic size={18} />} count={psg.press.length || undefined}>Conférences et déclarations</SectionTitle>
        {psg.press.length ? (
          <Card tone="psg" as="div" className="p-2">
            <ul>
              {psg.press.map((p) => (
                <li key={p.id}>
                  <a href={p.url} target="_blank" rel="noopener noreferrer" className="pressable hover-fill flex items-center gap-3 rounded-[var(--radius-sm)] px-3 py-3">
                    <span className="grid size-9 flex-none place-items-center rounded-full bg-fill" style={{ color: "var(--tone)" }} aria-hidden><Mic size={16} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14.5px] font-semibold leading-snug">{p.title}</span>
                      <span className="mt-0.5 block min-w-0 break-words text-[12.5px] text-fg3">{[p.kind ? PRESS_KIND[p.kind] : null, p.speaker, p.date].filter(Boolean).join(" · ") || "Lien externe"}</span>
                    </span>
                    <ExternalLink size={15} className="flex-none text-fg3" aria-hidden />
                    <span className="sr-only">(lien externe, nouvel onglet)</span>
                  </a>
                </li>
              ))}
            </ul>
          </Card>
        ) : (
          <Card tone="psg"><Empty icon={<Mic size={26} />} title="Aucune déclaration">Aucune conférence de presse ni déclaration n&apos;a été fournie dans ce briefing.</Empty></Card>
        )}
      </section>
    </div>
  );
}

/* -------------------------------------------------------------------- Mercato */

const MERCATO_WARNING = "Rumeurs et informations de presse : rien n'est officiel tant que le club ne l'a pas annoncé.";

function MercatoWarning() {
  return (
    <p className="flex items-start gap-2 rounded-[var(--radius-sm)] px-3 py-2.5 text-[13px]" style={{ background: "color-mix(in srgb, var(--warn) 14%, transparent)", boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--warn) 30%, transparent)" }} role="note">
      <TriangleAlert size={15} className="mt-0.5 flex-none" style={{ color: "var(--warn)" }} aria-hidden />
      <span>{MERCATO_WARNING}</span>
    </p>
  );
}

async function MercatoView({ briefing, archiveDate }: { briefing: Briefing | null; archiveDate: string | null }) {
  const mercato = await loadMercato(briefing, archiveDate);
  const incoming = sortByProgress(mercato.transfers.filter((t) => t.direction === "in"));
  const outgoing = sortByProgress(mercato.transfers.filter((t) => t.direction === "out"));
  const columns = [
    { key: "in", label: "Arrivées", icon: <ArrowDownLeft size={18} />, list: incoming, empty: "Aucune arrivée n'a été évoquée dans les éditions lues." },
    { key: "out", label: "Départs", icon: <ArrowUpRight size={18} />, list: outgoing, empty: "Aucun départ n'a été évoqué dans les éditions lues." },
  ];
  return (
    <div className="space-y-5">
      <MercatoWarning />
      {mercato.transfers.length ? (
        <>
          <div className="grid items-start gap-6 xl:grid-cols-2">
            {columns.map((c) => (
              <section key={c.key} aria-label={c.label}>
                <SectionTitle icon={c.icon} count={c.list.length}>{c.label}</SectionTitle>
                {c.list.length ? (
                  <div className="grid gap-4">{c.list.map((t, i) => <TransferCard key={t.id} transfer={t} index={i} latestEdition={mercato.to} />)}</div>
                ) : (
                  <Card tone="psg"><Empty icon={<ArrowRightLeft size={26} />} title={`Aucun dossier : ${c.label.toLowerCase()}`}>{c.empty}</Empty></Card>
                )}
              </section>
            ))}
          </div>
          <p className="px-1 text-[12.5px] text-fg3">
            Dossiers classés du plus avancé au moins avancé. Reconstitués à partir de {mercato.editionsRead} édition{mercato.editionsRead > 1 ? "s" : ""} du briefing
            {mercato.from && mercato.to && mercato.from !== mercato.to ? ` (du ${formatDay(mercato.from)} au ${formatDay(mercato.to)})` : mercato.to ? ` (${formatDay(mercato.to)})` : ""} : pour chaque dossier, la version la plus récente est affichée et sa chronologie est conservée.
          </p>
        </>
      ) : (
        <Card tone="psg"><Empty icon={<ArrowRightLeft size={26} />} title="Aucun dossier publié">Aucun transfert, prêt ou prolongation n&apos;a été publié dans les {mercato.editionsRead || ""} dernières éditions du briefing. Rien n&apos;est affiché tant qu&apos;aucune source n&apos;en parle.</Empty></Card>
      )}
      {mercato.error ? <p className="px-1 text-[12.5px] text-fg3">Les éditions précédentes n&apos;ont pas toutes pu être relues ({mercato.error}) : seule l&apos;édition affichée est prise en compte.</p> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ Outils */

function param(p: Params, key: string): string {
  const v = p[key];
  return typeof v === "string" ? v.trim() : "";
}

const SELECT = "well min-w-0 rounded-[var(--radius-sm)] px-3 py-2 text-[14px] text-fg outline-none focus-visible:ring-2 focus-visible:ring-[var(--tone)]";

/* ----------------------------------------------------------------------- Page */

export default async function PsgPage({ searchParams }: { searchParams: PageSearch }) {
  const { briefing, archiveDate, params } = await pageEdition(searchParams);
  const requested = typeof params.vue === "string" ? params.vue : "apercu";
  const view: View = VIEWS.find((v) => v.key === requested)?.key ?? LEGACY[requested] ?? "apercu";
  const info = { ...providerInfo(), attribution: { name: "ESPN et TheSportsDB", url: ESPN_SOURCE.url }, partial: false };
  const psg = briefing?.psg ?? null;

  return (
    <div data-tone="psg">
      <PageTitle title="PSG" subtitle="Matchs, direct, classements, effectif et infirmerie du Paris Saint-Germain." tone="psg">
        <DataStateBadge {...briefingSectionState(briefing, "psg", { present: Boolean(psg && (psg.news.length || psg.matches.length || psg.injuries.length)) })} />
      </PageTitle>

      <nav aria-label="Rubriques PSG" className="scroll-x no-scrollbar -mx-3 mb-5 flex gap-2 px-3 py-1 md:mx-0 md:px-0">
        {VIEWS.map((v) => {
          const active = v.key === view;
          return (
            <Link
              key={v.key}
              href={viewHref(v.key, archiveDate)}
              aria-current={active ? "page" : undefined}
              className={`pressable flex-none whitespace-nowrap rounded-full px-4 py-2 text-[14px] font-semibold ${active ? "text-white" : "glass-clear text-fg2"}`}
              style={active ? { background: "var(--tone)", boxShadow: "0 6px 18px -6px var(--tone)" } : undefined}
            >
              {v.label}
            </Link>
          );
        })}
      </nav>

      {view === "direct" ? (
        <DirectView info={info} />
      ) : view === "calendrier" || view === "resultats" || view === "historique" ? (
        <SeasonView mode={view} psg={psg} params={params} archiveDate={archiveDate} info={info} />
      ) : view === "classements" ? (
        <StandingsView psg={psg} info={info} />
      ) : view === "effectif" ? (
        <SquadView psg={psg} info={info} />
      ) : view === "statistiques" ? (
        <StatsView psg={psg} info={info} />
      ) : view === "infirmerie" ? (
        psg ? <Infirmary psg={psg} /> : <NoBriefing />
      ) : view === "actualites" ? (
        psg && briefing ? <News psg={psg} date={briefing.date} /> : <NoBriefing />
      ) : view === "mercato" ? (
        <MercatoView briefing={briefing} archiveDate={archiveDate} />
      ) : (
        <OverviewView briefing={briefing} archiveDate={archiveDate} info={info} />
      )}
    </div>
  );
}
