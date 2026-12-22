import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Award, BarChart3, ChevronLeft, ExternalLink, ListOrdered, PlayCircle, Shirt, Video } from "lucide-react";
import { Card, CardHeader, Empty } from "@/components/ui/Card";
import { LineupPitch } from "@/components/sections/football/LineupPitch";
import { LiveRefresher } from "@/components/sections/football/LiveRefresher";
import { Scoreboard } from "@/components/sections/football/Scoreboard";
import { StatsCompare } from "@/components/sections/football/StatsCompare";
import { SyncBadge } from "@/components/sections/football/SyncBadge";
import { Timeline } from "@/components/sections/football/Timeline";
import { isGoal, isLive } from "@/components/sections/football/format";
import { MatchVideo } from "@/components/sections/video/MatchVideo";
import { teamHref } from "@/components/sections/football/StandingTable";
import { isPsg, matchDetail, providerInfo, ttlFor, type MatchDetail } from "@/lib/football";
import { ESPN_SOURCE } from "@/lib/football/espn";
import { cupById, leagueById } from "@/lib/football/leagues";

export async function generateMetadata(): Promise<Metadata> {
  return { title: "Match" };
}

const TABS = [
  { key: "resume", label: "Résumé" },
  { key: "compositions", label: "Compositions" },
  { key: "statistiques", label: "Statistiques" },
  { key: "evenements", label: "Événements" },
  { key: "video", label: "Vidéo" },
] as const;
type Tab = (typeof TABS)[number]["key"];

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

function nowMs(): number {
  return Date.now();
}

/** Un match en cours, ou qui commence (ou vient de commencer) dans les trois heures, se rafraîchit. */
function needsRefresh(m: MatchDetail): boolean {
  if (isLive(m)) return true;
  const gap = Date.parse(m.kickoff) - nowMs();
  if (m.status === "scheduled") return gap < 3 * 3600_000;
  return m.status === "unknown" && Math.abs(gap) < 3 * 3600_000;
}

function tabHref(id: string, tab: Tab): string {
  return tab === "resume" ? `/psg/match/${id}` : `/psg/match/${id}?onglet=${tab}`;
}

function Summary({ match, partial }: { match: MatchDetail; partial: boolean }) {
  const key = match.events.filter((e) => isGoal(e.kind) || e.kind === "red" || e.kind === "second-yellow" || e.kind === "penalty-missed");
  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <Card tone="psg" className="pb-5 lg:col-span-7" label="Faits marquants">
        <CardHeader icon={<ListOrdered size={17} />} title="Faits marquants" href={tabHref(match.id, "evenements")} />
        <div className="px-5 pt-3">
          {key.length ? <Timeline match={{ ...match, events: key }} /> : <Empty title="Aucun fait marquant fourni">{match.status === "scheduled" ? "Le match n'a pas encore commencé." : "Le fournisseur n'a publié ni but ni exclusion pour ce match."}</Empty>}
          {partial && key.length ? <p className="mt-3 text-[12.5px] text-fg3">Liste possiblement incomplète : offre gratuite du fournisseur.</p> : null}
        </div>
      </Card>
      <div className="flex flex-col gap-4 lg:col-span-5">
        <Card tone="psg" className="pb-5" label="Homme du match">
          <CardHeader icon={<Award size={17} />} title="Homme du match" />
          {match.playerOfTheMatch ? <p className="title px-5 pt-3 text-[20px]">{match.playerOfTheMatch}</p> : <p className="px-5 pt-3 text-[13.5px] text-fg3">Non fourni par le fournisseur.</p>}
        </Card>
        <Card tone="psg" className="pb-5" label="Résumé vidéo">
          <CardHeader icon={<Video size={17} />} title="Résumé vidéo" href={`${tabHref(match.id, "video")}#video`} />
          {match.video ? (
            <a href={match.video} target="_blank" rel="noopener noreferrer" className="pressable hover-fill mx-5 mt-3 flex items-center gap-3 rounded-[var(--radius-sm)] bg-fill px-3 py-3 text-[14px] font-semibold">
              <PlayCircle size={20} style={{ color: "var(--tone)" }} aria-hidden />
              <span className="min-w-0 flex-1">Résumé publié par le fournisseur</span>
              <ExternalLink size={14} className="text-fg3" aria-hidden />
              <span className="sr-only">(lien externe, nouvel onglet)</span>
            </a>
          ) : (
            <p className="px-5 pt-3 text-[13.5px] text-fg3">Aucun résumé vidéo fourni pour ce match.</p>
          )}
        </Card>
        <Card tone="psg" className="pb-5" label="Statistiques principales">
          <CardHeader icon={<BarChart3 size={17} />} title="Statistiques" href={tabHref(match.id, "statistiques")} />
          <div className="px-5 pt-3"><StatsCompare stats={match.stats.slice(0, 5)} home={match.home} away={match.away} /></div>
        </Card>
      </div>
    </div>
  );
}

export default async function MatchPage({ params, searchParams }: Props) {
  const { id } = await params;
  const query = await searchParams;
  const requested = typeof query.onglet === "string" ? query.onglet : "resume";
  const tab: Tab = TABS.find((t) => t.key === requested)?.key ?? "resume";

  const result = await matchDetail(id);
  const match = result.value;
  const info = id.startsWith("espn-") ? { attribution: ESPN_SOURCE, partial: false } : providerInfo();
  if (!match && !result.stale) notFound();

  // Retour vers la rubrique d'origine : PSG pour ses matchs, Football (sur la bonne compétition) pour les autres.
  const psgMatch = !match || isPsg(match.home) || isPsg(match.away);
  const league = match ? (cupById(match.competition.id) ?? leagueById(match.competition.id)) : undefined;
  const back = psgMatch ? { href: "/psg", label: "PSG" } : { href: league ? `/football?ligue=${league.key}` : "/football", label: "Football" };
  const teams = match ? [match.home, match.away].map((t) => ({ t, href: teamHref(t) })).filter((x): x is { t: MatchDetail["home"]; href: string } => x.href !== null) : [];

  return (
    <div data-tone="psg">
      <div className="mb-4 mt-2 flex flex-wrap items-center justify-between gap-3 px-1">
        <Link href={back.href} className="pressable inline-flex items-center gap-1 rounded-full px-1 text-[14px] font-semibold text-fg2"><ChevronLeft size={17} aria-hidden />{back.label}</Link>
        <SyncBadge source={info.attribution} fetchedAt={result.fetchedAt} stale={result.stale} error={result.error} partial={info.partial} />
      </div>

      {!match ? (
        <Card tone="psg"><Empty icon={<Shirt size={26} />} title="Match indisponible">Le fournisseur de données ne répond pas et aucune copie en cache n'existe pour ce match. Réessayez dans quelques minutes.</Empty></Card>
      ) : (
        <>
          <h1 className="sr-only">{match.home.name} contre {match.away.name}</h1>
          <Scoreboard match={match} />
          {teams.length ? (
            <nav aria-label="Fiches des équipes" className="mt-3 flex flex-wrap justify-center gap-2">
              {teams.map(({ t, href }) => (
                <Link key={t.id} href={href} className="pressable glass-clear rounded-full px-3 py-1.5 text-[12.5px] font-semibold text-fg2">Fiche de {t.name}</Link>
              ))}
            </nav>
          ) : null}
          {needsRefresh(match) ? (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[12.5px] text-fg3">Relevé périodique du fournisseur, avec quelques minutes de retard possibles.</p>
              <LiveRefresher intervalMs={ttlFor([match])} />
            </div>
          ) : null}

          <nav aria-label="Rubriques du match" className="scroll-x no-scrollbar -mx-3 my-5 flex gap-2 px-3 py-1 md:mx-0 md:px-0">
            {TABS.map((t) => {
              const active = t.key === tab;
              return (
                <Link
                  key={t.key}
                  href={tabHref(match.id, t.key)}
                  scroll={false}
                  aria-current={active ? "page" : undefined}
                  className={`pressable flex-none whitespace-nowrap rounded-full px-4 py-2 text-[14px] font-semibold ${active ? "text-white" : "glass-clear text-fg2"}`}
                  style={active ? { background: "var(--tone)", boxShadow: "0 6px 18px -6px var(--tone)" } : undefined}
                >
                  {t.label}
                </Link>
              );
            })}
          </nav>

          {tab === "compositions" ? (
            <Card tone="psg" className="p-5" label="Compositions">
              <LineupPitch lineups={match.lineups} events={match.events} provider={match.provider} home={match.home} away={match.away} partial={info.partial} />
            </Card>
          ) : tab === "statistiques" ? (
            <Card tone="psg" className="p-5" label="Statistiques du match">
              <StatsCompare stats={match.stats} home={match.home} away={match.away} />
              {info.partial && match.stats.length ? <p className="mt-4 text-[12.5px] text-fg3">Données partielles : offre gratuite du fournisseur.</p> : null}
            </Card>
          ) : tab === "evenements" ? (
            <Card tone="psg" className="p-5" label="Chronologie du match">
              <Timeline match={match} partial={info.partial} />
            </Card>
          ) : tab === "video" ? (
            <section id="video" aria-label="Vidéo du match" className="scroll-mt-24">
              <MatchVideo match={match} />
            </section>
          ) : (
            <Summary match={match} partial={info.partial} />
          )}
        </>
      )}
    </div>
  );
}
