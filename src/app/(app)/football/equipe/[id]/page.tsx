import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, ChevronLeft, ChevronRight, HeartPulse, History, MapPin, Shield, Trophy } from "lucide-react";
import { Card, CardHeader, Chip, Empty } from "@/components/ui/Card";
import { InjuryCard } from "@/components/sections/Psg";
import { Crest } from "@/components/sections/football/Crest";
import { MatchCard } from "@/components/sections/football/MatchCard";
import { SyncBadge } from "@/components/sections/football/SyncBadge";
import { RESULT_META, parisDate, parisShortDay, parisTime, resultFor } from "@/components/sections/football/format";
import { providerInfo } from "@/lib/football";
import { teamData } from "@/lib/football/explore";
import { CATEGORY_LABEL, competitionName, lastFinished, leagueById, playsIn, teamInjuryState, type CompetitionGroup, type TeamInjuryState } from "@/lib/football/leagues";
import type { Match } from "@/lib/football/types";
import { withEdition } from "@/lib/nav";
import { pageEdition, type PageSearch } from "@/lib/page";

export const metadata: Metadata = { title: "Équipe" };

const TONE = "motivation" as const;

type Props = { params: Promise<{ id: string }>; searchParams: PageSearch };

function MatchRow({ m, teamId }: { m: Match; teamId: string }) {
  const side = playsIn(m, teamId);
  const opponent = side === "home" ? m.away : m.home;
  const r = resultFor(m, side);
  const s = m.score && m.status !== "scheduled" ? m.score : undefined;
  const label = `${side === "home" ? "Domicile" : "Extérieur"} contre ${opponent.name}, ${parisShortDay(m.kickoff)}${s ? `, ${s.home} à ${s.away}` : ""}`;
  return (
    <li>
      <Link href={`/psg/match/${m.id}`} className="pressable hover-fill group flex items-center gap-3 rounded-[var(--radius-sm)] px-2 py-2" aria-label={`${label}. Ouvrir le Match Center`}>
        <span className="w-[76px] flex-none text-[12px] leading-tight text-fg3">
          <span className="block first-letter:uppercase">{parisShortDay(m.kickoff)}</span>
          <span className="num">{parisTime(m.kickoff)}</span>
        </span>
        <span className="w-8 flex-none text-[11.5px] font-semibold text-fg3">{side === "home" ? "Dom." : "Ext."}</span>
        <Crest team={opponent} size={22} />
        <span className="min-w-0 flex-1 break-words text-[14px] font-medium">{opponent.name}</span>
        {s ? <span className="num flex-none text-[14px] font-semibold">{s.home} – {s.away}</span> : null}
        {r ? (
          <span className="num grid size-[22px] flex-none place-items-center rounded-full text-[11px] font-bold text-white" style={{ background: RESULT_META[r].color }} title={RESULT_META[r].label}>{RESULT_META[r].short}</span>
        ) : null}
        <ChevronRight size={15} className="flex-none text-fg3" aria-hidden />
      </Link>
    </li>
  );
}

function CompetitionCard({ g, teamId, index }: { g: CompetitionGroup; teamId: string; index: number }) {
  const known = g.results.length + g.upcoming.length;
  return (
    <Card tone={TONE} className="pb-3" index={index} label={g.name}>
      <CardHeader icon={<Trophy size={17} />} title={g.name} meta={<><Chip color="var(--fg-3)">{CATEGORY_LABEL[g.category]}</Chip><span className="num">{known} match{known > 1 ? "s" : ""} connu{known > 1 ? "s" : ""}</span></>} />
      <div className="grid gap-x-6 gap-y-3 px-3 pt-2 lg:grid-cols-2">
        <section aria-label={`Résultats, ${g.name}`}>
          <h3 className="mb-1 flex items-center gap-1.5 px-2 text-[13px] font-semibold text-fg2"><History size={14} aria-hidden />Résultats</h3>
          {g.results.length ? <ul>{g.results.map((m) => <MatchRow key={m.id} m={m} teamId={teamId} />)}</ul> : <p className="px-2 py-2 text-[13px] text-fg3">Aucun résultat connu dans cette compétition.</p>}
        </section>
        <section aria-label={`Prochains matchs, ${g.name}`}>
          <h3 className="mb-1 flex items-center gap-1.5 px-2 text-[13px] font-semibold text-fg2"><CalendarDays size={14} aria-hidden />Prochains matchs</h3>
          {g.upcoming.length ? <ul>{g.upcoming.map((m) => <MatchRow key={m.id} m={m} teamId={teamId} />)}</ul> : <p className="px-2 py-2 text-[13px] text-fg3">Aucun match à venir connu dans cette compétition.</p>}
        </section>
      </div>
    </Card>
  );
}

function Injuries({ state, team }: { state: TeamInjuryState; team: string }) {
  const header = <CardHeader icon={<HeartPulse size={17} />} title="Blessés" />;
  if (state.kind === "none") {
    return (
      <Card tone={TONE} label="Blessés">
        {header}
        <Empty icon={<HeartPulse size={26} />} title="Blessures non publiées pour cette équipe aujourd'hui">
          Aucune source gratuite ne fournit les blessures des équipes, et le briefing du jour n&apos;en publie pas pour {team}. Cela ne veut pas dire que l&apos;effectif est au complet.
        </Empty>
      </Card>
    );
  }
  const injuries = state.kind === "psg" ? state.injuries : state.entry.injuries;
  const checkedAt = state.kind === "psg" ? state.checkedAt : state.entry.checkedAt;
  return (
    <Card tone={TONE} className="pb-4" label="Blessés">
      {header}
      <p className="px-5 pb-3 text-[12.5px] text-fg3">
        Publié dans le briefing{checkedAt ? <> · Vérifié le <span className="num">{parisDate(checkedAt)}</span> à <span className="num">{parisTime(checkedAt)}</span></> : null}
        {state.kind === "psg" ? <> · <Link href="/psg?vue=infirmerie" className="underline underline-offset-2">Infirmerie détaillée</Link></> : null}
      </p>
      {injuries.length ? (
        <div className="grid gap-2 px-4 md:grid-cols-2">{injuries.map((i) => <InjuryCard key={i.id} injury={i} compact />)}</div>
      ) : (
        <p className="px-5 text-[13.5px] text-fg2">Aucun absent connu à la date de vérification.</p>
      )}
    </Card>
  );
}

export default async function TeamPage({ params, searchParams }: Props) {
  const { id } = await params;
  const [{ briefing, archiveDate }, data] = await Promise.all([pageEdition(searchParams), teamData(id)]);
  if (!data) notFound();
  const info = providerInfo();
  const { team, league } = data;
  const backKey = league?.def.key ?? (team?.leagues.map((l) => leagueById(l.id)).find(Boolean)?.key);
  const back = withEdition(backKey ? `/football?ligue=${backKey}` : "/football", archiveDate);

  return (
    <div data-tone={TONE}>
      <div className="mb-4 mt-2 flex flex-wrap items-center justify-between gap-3 px-1">
        <Link href={back} className="pressable inline-flex items-center gap-1 rounded-full px-1 text-[14px] font-semibold text-fg2"><ChevronLeft size={17} aria-hidden />{league?.def.name ?? "Football"}</Link>
        <SyncBadge source={info.attribution} fetchedAt={data.freshness.fetchedAt} stale={data.freshness.stale} error={data.freshness.error} partial={data.partial} />
      </div>

      {!team ? (
        <Card tone={TONE}><Empty icon={<Shield size={26} />} title="Équipe indisponible">Le fournisseur ne répond pas (ou la limite de requêtes est atteinte) et aucune copie en cache n&apos;existe pour cette équipe. Réessayez dans quelques minutes.</Empty></Card>
      ) : (
        <TeamBody data={data} team={team} briefing={briefing} />
      )}
    </div>
  );
}

function TeamBody({ data, team, briefing }: { data: NonNullable<Awaited<ReturnType<typeof teamData>>>; team: NonNullable<NonNullable<Awaited<ReturnType<typeof teamData>>>["team"]>; briefing: Awaited<ReturnType<typeof pageEdition>>["briefing"] }) {
  const last = lastFinished(data.groups);
  const injuries = teamInjuryState(team, briefing);
  const pos = data.position;
  return (
    <div className="space-y-5">
      <Card tone={TONE} className="p-5" label={team.name}>
        <div className="flex items-center gap-4">
          <Crest team={team} size={72} />
          <div className="min-w-0 flex-1">
            <h1 className="title text-[24px] leading-tight md:text-[28px]">{team.name}</h1>
            <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-fg2">
              {team.stadium ? <li className="inline-flex items-center gap-1.5"><MapPin size={13} aria-hidden className="text-fg3" />{team.stadium}{team.location ? <span className="text-fg3"> · {team.location}</span> : null}</li> : null}
              {team.leagues.length ? <li className="inline-flex items-center gap-1.5"><Trophy size={13} aria-hidden className="text-fg3" />{team.leagues.map((l) => competitionName(l.name)).join(", ")}</li> : null}
            </ul>
          </div>
          {pos && data.league ? (
            <Link href={`/football?ligue=${data.league.def.key}`} className="pressable well flex-none px-4 py-2.5 text-center" aria-label={`${pos.rank}e sur ${pos.of} en ${data.league.def.name}`}>
              <span className="num block text-[28px] font-semibold leading-none">{pos.rank}<sup className="text-[13px]">{pos.rank === 1 ? "er" : "e"}</sup></span>
              <span className="mt-1 block text-[11.5px] text-fg3">sur {pos.of} · {data.league.def.name}</span>
            </Link>
          ) : null}
        </div>
        {pos?.source === "computed" ? <p className="mt-3 text-[12px] text-fg3">Position d&apos;après le classement calculé à partir des journées chargées.</p> : null}
        {!pos && data.league ? <p className="mt-3 text-[12px] text-fg3">Position au classement pas encore connue : le classement complet de {data.league.def.name} est en cours de chargement.</p> : null}
      </Card>

      <div className="grid items-start gap-5 lg:grid-cols-12">
        <section aria-label="Dernier match" className="lg:col-span-5">
          <h2 className="title mb-3 px-1 text-[18px]">Dernier match</h2>
          {last ? <MatchCard match={last} tone={TONE} /> : <Card tone={TONE}><Empty icon={<History size={26} />} title="Aucun match terminé connu">Le fournisseur n&apos;a renvoyé aucun match terminé pour cette équipe.</Empty></Card>}
        </section>
        <div className="lg:col-span-7"><Injuries state={injuries} team={team.name} /></div>
      </div>

      <section aria-label="Matchs par compétition" className="space-y-4">
        <h2 className="title px-1 text-[18px]">Résultats et prochains matchs par compétition</h2>
        <p className="px-1 text-[12.5px] text-fg3">
          <span className="num">{data.known}</span> match{data.known > 1 ? "s" : ""} connu{data.known > 1 ? "s" : ""} cette saison : journées du championnat lues chez le fournisseur, son dernier et son prochain match, et les journées de coupe déjà en cache.
          {data.partial ? " L'offre gratuite ne donne pas tous les matchs de coupe : la liste peut être incomplète." : ""}
        </p>
        {data.groups.length ? data.groups.map((g, i) => <CompetitionCard key={g.id || g.name} g={g} teamId={team.id} index={i} />) : <Card tone={TONE}><Empty icon={<CalendarDays size={26} />} title="Aucun match connu">Le fournisseur n&apos;a renvoyé aucun match pour cette équipe.</Empty></Card>}
      </section>
    </div>
  );
}
