import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, CloudOff, Info, ListOrdered, Trophy } from "lucide-react";
import { Card, CardHeader, Empty, PageTitle } from "@/components/ui/Card";
import { MatchCard } from "@/components/sections/football/MatchCard";
import { StandingTable } from "@/components/sections/football/StandingTable";
import { SyncBadge } from "@/components/sections/football/SyncBadge";
import { parisShortDay } from "@/components/sections/football/format";
import { currentSeason, isPsg, providerInfo } from "@/lib/football";
import { ESPN_SOURCE, espnSeason } from "@/lib/football/espn";
import { leagueData, type LeagueData } from "@/lib/football/explore";
import { FOOTBALL_TABS, cupByKey, groupByDay, groupByRound, type CupDef, leagueByKey, teamInjuryState, unavailableCount, type RoundGroup } from "@/lib/football/leagues";
import type { Match, Standing } from "@/lib/football/types";
import { withEdition } from "@/lib/nav";
import { pageEdition, type PageSearch } from "@/lib/page";
import type { Briefing } from "@/lib/schema/briefing";

export const metadata: Metadata = { title: "Football" };

const TONE = "motivation" as const;

const VIEWS = [
  { key: "classement", label: "Classement" },
  { key: "resultats", label: "Résultats" },
  { key: "calendrier", label: "Calendrier" },
] as const;
type View = (typeof VIEWS)[number]["key"];

function href(ligue: string, vue: View, date: string | null, extra?: Record<string, string>): string {
  const q = new URLSearchParams({ ligue });
  if (vue !== "classement") q.set("vue", vue);
  for (const [k, v] of Object.entries(extra ?? {})) q.set(k, v);
  return withEdition(`/football?${q.toString()}`, date);
}

function Pill({ to, active, children }: { to: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={to}
      aria-current={active ? "page" : undefined}
      className={`pressable flex-none whitespace-nowrap rounded-full px-4 py-2 text-[14px] font-semibold ${active ? "text-white" : "glass-clear text-fg2"}`}
      style={active ? { background: "var(--tone)", boxShadow: "0 6px 18px -6px var(--tone)" } : undefined}
    >
      {children}
    </Link>
  );
}

/** Blessés ou incertains publiés dans le briefing, par identifiant d'équipe du classement. */
function injuredByTeam(standing: Standing | null, briefing: Briefing | null): Record<string, number> {
  const out: Record<string, number> = {};
  if (!standing || !briefing) return out;
  for (const r of standing.rows) {
    const s = teamInjuryState(r.team, briefing);
    const n = s.kind === "psg" ? unavailableCount(s.injuries) : s.kind === "published" ? unavailableCount(s.entry.injuries) : 0;
    if (n) out[r.team.id] = n;
  }
  return out;
}

function Note({ children, warn }: { children: React.ReactNode; warn?: boolean }) {
  return (
    <p className="flex items-start gap-2 border-t border-line px-4 py-3 text-[12.5px] text-fg2" style={warn ? { color: "color-mix(in srgb, var(--warn) 80%, var(--fg))" } : undefined}>
      {warn ? <CloudOff size={14} className="mt-px flex-none" aria-hidden /> : <Info size={14} className="mt-px flex-none text-fg3" aria-hidden />}
      <span>{children}</span>
    </p>
  );
}

function StandingView({ data, briefing }: { data: LeagueData; briefing: Briefing | null }) {
  const { def, table } = data;
  const standing = table.standing;
  const injured = injuredByTeam(standing, briefing);
  return (
    <Card tone={TONE} className="overflow-hidden" label={`Classement, ${def.name}`}>
      <CardHeader icon={<ListOrdered size={17} />} title={def.kind === "cup" ? `${def.name} : phase de ligue` : def.name} meta={<span className="num">Saison {data.season}</span>} />
      {standing ? (
        <div className="pt-2"><StandingTable standing={standing} full linkTeams injured={injured} /></div>
      ) : (
        <Empty icon={<ListOrdered size={26} />} title="Classement pas encore disponible">
          {def.kind === "cup"
            ? `Le fournisseur ne publie pas de classement pour la ${def.name}. Il sera calculé dès que toutes les journées jouées de la phase de ligue seront chargées.`
            : `Le fournisseur n'a renvoyé aucune ligne pour ${def.name}.`}
        </Empty>
      )}
      {table.kind === "provider" && table.source ? (
        <Note>Classement complet publié par <a href={table.source.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{table.source.name}</a>. La forme vient des journées déjà chargées.</Note>
      ) : table.kind === "computed" ? (
        <>
          <Note>
            Classement calculé à partir des {table.computed.rounds} journées chargées ({table.computed.matches} matchs terminés). Départage simplifié : points, différence de buts, puis buts marqués. Une éventuelle pénalité de points décidée hors du terrain n&apos;y figure pas.
          </Note>
          {table.check.compared ? (
            table.check.mismatches.length ? (
              <Note warn>
                Écart avec les {table.check.compared} premières places publiées par le fournisseur :{" "}
                {table.check.mismatches.map((m) => `${m.team} (fournisseur : ${m.provider.points} pts en ${m.provider.played} matchs ; calcul : ${m.computed ? `${m.computed.points} pts en ${m.computed.played} matchs` : "absente"})`).join(" ; ")}.
              </Note>
            ) : (
              <Note>Concorde avec les {table.check.compared} premières places publiées par le fournisseur (points et matchs joués).</Note>
            )
          ) : null}
        </>
      ) : table.kind === "partial" ? (
        <Note>
          {standing ? `Le fournisseur ne publie que les ${standing.rows.length} premières places avec l'offre gratuite. ` : ""}
          Classement complet en préparation : {table.loaded} journée{table.loaded > 1 ? "s" : ""} sur {table.needed} chargée{table.loaded > 1 ? "s" : ""}. Les suivantes arrivent aux prochains affichages, pour respecter le quota du fournisseur.
        </Note>
      ) : null}
      {Object.keys(injured).length ? <Note>La pastille rouge indique les joueurs blessés ou incertains publiés dans le briefing du jour.</Note> : null}
    </Card>
  );
}

function dateRange(g: RoundGroup): string {
  const a = parisShortDay(g.matches[0].kickoff);
  const b = parisShortDay(g.matches[g.matches.length - 1].kickoff);
  return a === b ? a : `${a} au ${b}`;
}

function Rounds({ groups, empty }: { groups: RoundGroup[]; empty: string }) {
  if (!groups.length) return <Card tone={TONE}><Empty icon={<CalendarDays size={26} />} title="Aucun match à afficher">{empty}</Empty></Card>;
  return (
    <div className="space-y-7">
      {groups.map((g) => (
        <section key={g.key} aria-label={g.label}>
          <h2 className="mb-3 flex flex-wrap items-baseline gap-x-2 px-1">
            <span className="title text-[18px] first-letter:uppercase">{g.label}</span>
            <span className="text-[12.5px] text-fg3 first-letter:uppercase">{/^\d{4}-/.test(g.key) ? null : <>{dateRange(g)} · </>}<span className="num">{g.matches.length}</span> match{g.matches.length > 1 ? "s" : ""}</span>
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {g.matches.map((m, i) => <MatchCard key={m.id} match={m} index={i} tone={TONE} />)}
          </div>
        </section>
      ))}
    </div>
  );
}

const isDone = (m: Match) => m.status === "finished" || m.status === "cancelled";

function ResultsView({ data, journee, date }: { data: LeagueData; journee: string; date: string | null }) {
  const done = data.matches.filter(isDone);
  const groups = data.complete ? groupByDay(done, "desc") : groupByRound(done, "desc");
  const picked = journee ? groups.filter((g) => g.key === journee) : groups.slice(0, 3);
  return (
    <div className="space-y-5">
      {groups.length > 3 ? (
        <nav aria-label="Choisir une journée" className="scroll-x no-scrollbar -mx-3 flex gap-2 px-3 py-1 md:mx-0 md:px-0">
          <Pill to={href(data.def.key, "resultats", date)} active={!journee}>{data.complete ? "Derniers jours" : "Dernières journées"}</Pill>
          {groups.slice(0, 40).map((g) => <Pill key={g.key} to={href(data.def.key, "resultats", date, { journee: g.key })} active={journee === g.key}>{g.label}</Pill>)}
        </nav>
      ) : null}
      <Rounds groups={picked.length ? picked : groups.slice(0, 3)} empty={`Aucun résultat de ${data.def.name} n'a encore été obtenu du fournisseur.`} />
    </div>
  );
}

function CalendarView({ data, journee, date }: { data: LeagueData; journee: string; date: string | null }) {
  const coming = data.matches.filter((m) => !isDone(m));
  const groups = data.complete ? groupByDay(coming, "asc") : groupByRound(coming, "asc");
  const picked = groups.filter((g) => g.key === journee);
  return (
    <div className="space-y-5">
      {data.complete && groups.length > 5 ? (
        <nav aria-label="Choisir un jour" className="scroll-x no-scrollbar -mx-3 flex gap-2 px-3 py-1 md:mx-0 md:px-0">
          <Pill to={href(data.def.key, "calendrier", date)} active={!picked.length}>Prochains jours</Pill>
          {groups.map((g) => <Pill key={g.key} to={href(data.def.key, "calendrier", date, { journee: g.key })} active={journee === g.key}>{g.label}</Pill>)}
        </nav>
      ) : null}
      <Rounds groups={picked.length ? picked : data.complete ? groups.slice(0, 5) : groups} empty={`Aucun match à venir de ${data.def.name} n'est connu du fournisseur pour l'instant.`} />
    </div>
  );
}

/** Coupe à élimination directe : résultats et calendrier par tour, matchs du PSG en tête. */
async function CupPage({ cup, view, journee, date }: { cup: CupDef; view: View; journee: string; date: string | null }) {
  const season = currentSeason();
  const r = await espnSeason(cup, season);
  const past = view !== "calendrier";
  const list = r.value.filter((m) => isDone(m) === past);
  const groups = groupByRound(list, past ? "desc" : "asc");
  const psg = list.filter((m) => isPsg(m.home) || isPsg(m.away));
  const picked = groups.filter((g) => g.key === journee);
  return (
    <div className="space-y-6">
      {psg.length && !picked.length ? (
        <section aria-label="Matchs du PSG">
          <h2 className="title mb-3 px-1 text-[18px]">Le PSG</h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{(past ? [...psg].reverse() : psg).map((m, i) => <MatchCard key={m.id} match={m} index={i} />)}</div>
        </section>
      ) : null}
      {groups.length > 1 ? (
        <nav aria-label="Choisir un tour" className="scroll-x no-scrollbar -mx-3 flex gap-2 px-3 py-1 md:mx-0 md:px-0">
          {groups.map((g, i) => <Pill key={g.key} to={href(cup.key, view, date, { journee: g.key })} active={picked.length ? journee === g.key : i === 0}>{g.label}</Pill>)}
        </nav>
      ) : null}
      {r.stale && !r.value.length ? (
        <Card tone={TONE}><Empty icon={<CloudOff size={26} />} title="Matchs indisponibles">Le fournisseur ne répond pas pour l&apos;instant. Aucun résultat n&apos;est inventé.</Empty></Card>
      ) : (
        <Rounds groups={picked.length ? picked : groups.slice(0, 1)} empty={past ? `Aucun match de ${cup.name} joué cette saison.` : `Aucun match à venir publié pour ${cup.name}. Le prochain tour apparaîtra ici après le tirage.`} />
      )}
      <div className="px-1"><SyncBadge source={ESPN_SOURCE} fetchedAt={r.fetchedAt} stale={r.stale} error={r.error} partial={false} /></div>
    </div>
  );
}

export default async function FootballPage({ searchParams }: { searchParams: PageSearch }) {
  const { briefing, archiveDate, params } = await pageEdition(searchParams);
  const cup = cupByKey(typeof params.ligue === "string" ? params.ligue : null);
  const def = leagueByKey(typeof params.ligue === "string" ? params.ligue : null);
  const shown = cup ?? def;
  const requested = typeof params.vue === "string" ? params.vue : "classement";
  // Une coupe n'a pas de classement : elle s'ouvre sur ses résultats.
  const views = VIEWS.filter((v) => !cup || v.key !== "classement");
  const view: View = views.find((v) => v.key === requested)?.key ?? views[0].key;
  const journee = typeof params.journee === "string" ? params.journee : "";
  const info = providerInfo();
  const data = cup ? null : await leagueData(def);

  return (
    <div data-tone={TONE}>
      <PageTitle title="Football" subtitle="Classements, résultats et calendrier des grands championnats et des coupes." tone={TONE} />

      <nav aria-label="Compétitions" className="scroll-x no-scrollbar -mx-3 mb-3 flex gap-2 px-3 py-1 md:mx-0 md:px-0">
        {FOOTBALL_TABS.map((l) => <Pill key={l.key} to={href(l.key, view, archiveDate)} active={l.key === shown.key}>{l.name}</Pill>)}
      </nav>
      <nav aria-label={`Rubriques, ${shown.name}`} className="mb-5 flex gap-2 px-0 py-1">
        {views.map((v) => (
          <Link
            key={v.key}
            href={href(shown.key, v.key, archiveDate)}
            aria-current={v.key === view ? "page" : undefined}
            className={`pressable rounded-[var(--radius-sm)] px-3 py-1.5 text-[13.5px] font-semibold ${v.key === view ? "bg-fill2 text-fg" : "text-fg2 hover-fill"}`}
          >
            {v.label}
          </Link>
        ))}
      </nav>

      {cup ? <CupPage cup={cup} view={view} journee={journee} date={archiveDate} /> : data ? <>
      {view === "resultats" ? <ResultsView data={data} journee={journee} date={archiveDate} /> : view === "calendrier" ? <CalendarView data={data} journee={journee} date={archiveDate} /> : <StandingView data={data} briefing={briefing} />}

      <div className="mt-6 space-y-2 px-1">
        <SyncBadge source={data.complete ? ESPN_SOURCE : info.attribution} fetchedAt={data.freshness.fetchedAt} stale={data.freshness.stale} error={data.freshness.error} partial={data.partial} />
        {data.freshness.stale ? (
          <p className="text-[12.5px] text-fg3">Limite de requêtes du fournisseur atteinte ou service injoignable : les données en cache sont affichées.</p>
        ) : null}
        <p className="flex items-start gap-1.5 text-[12.5px] text-fg3">
          <Trophy size={13} className="mt-px flex-none" aria-hidden />
          <span>
            {data.complete ? <>Saison complète : <span className="num">{data.matches.length}</span> matchs, dont <span className="num">{data.matches.filter(isDone).length}</span> joués.</> : <>
            Journées lues : <span className="num">{data.rounds.rounds.size}</span>
            {data.rounds.deferred ? <>, <span className="num">{data.rounds.deferred}</span> en attente (lecture par petits lots pour respecter le quota)</> : null}. Journée en cours : <span className="num">{data.currentRound}</span>.
            {data.partial ? " L'offre gratuite ne renvoie qu'un dernier et un prochain match par compétition : le reste vient des journées complètes." : ""}
            </>}
          </span>
        </p>
      </div>
      </> : null}
    </div>
  );
}
