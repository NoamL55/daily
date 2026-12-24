import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, ChevronLeft, ChevronRight, FileText, Shirt, UserRound } from "lucide-react";
import { Card, CardHeader, Empty } from "@/components/ui/Card";
import { PlayerFace } from "@/components/sections/football/Crest";
import { SyncBadge } from "@/components/sections/football/SyncBadge";
import { isGoal, parisDate, substitution } from "@/components/sections/football/format";
import { matchDetail, player, providerInfo, psgOverview, type MatchDetail, type SquadPlayer } from "@/lib/football";

export async function generateMetadata(): Promise<Metadata> {
  return { title: "Joueur" };
}

type Props = { params: Promise<{ id: string }> };

/** Nombre de derniers matchs dont le détail est consulté pour les apparitions (quota du fournisseur). */
const RECENT = 3;

function ageFrom(birthDate?: string): number | null {
  if (!birthDate) return null;
  const b = new Date(`${birthDate.slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(b.getTime())) return null;
  const now = new Date();
  let age = now.getUTCFullYear() - b.getUTCFullYear();
  const m = now.getUTCMonth() - b.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < b.getUTCDate())) age -= 1;
  return age >= 0 && age < 80 ? age : null;
}

/** Texte brut : on retire tout balisage éventuel et on découpe en paragraphes. */
function paragraphs(text: string): string[] {
  return text
    .replace(/<[^>]*>/g, "")
    .split(/\r?\n\s*\r?\n|\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

type Appearance = { match: MatchDetail; starter: boolean; subIn?: number; goals: number; cards: string[] };

function appearanceIn(match: MatchDetail, p: SquadPlayer): Appearance | null {
  const same = (id?: string, name?: string) => (id ? id === p.id : Boolean(name) && name!.trim().toLowerCase() === p.name.trim().toLowerCase());
  const entry = match.lineups.flatMap((l) => l.players).find((x) => same(x.id, x.name));
  const goals = match.events.filter((e) => isGoal(e.kind) && e.kind !== "own-goal" && same(e.playerId, e.player)).length;
  const cards = match.events.filter((e) => (e.kind === "yellow" || e.kind === "red" || e.kind === "second-yellow") && same(e.playerId, e.player)).map((e) => (e.kind === "yellow" ? "Carton jaune" : "Carton rouge"));
  const subEvent = match.events.find((e) => e.kind === "substitution" && same(undefined, substitution(e, match.provider).in));
  if (!entry && !goals && !cards.length && !subEvent) return null;
  return { match, starter: entry ? !entry.substitute : false, subIn: subEvent?.minute, goals, cards };
}

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="well min-w-0 px-3.5 py-3">
      <dt className="min-w-0 break-words text-[12.5px] text-fg3">{label}</dt>
      <dd className="mt-0.5 min-w-0 break-words text-[16px] font-semibold">{value ?? <span className="text-[13.5px] font-normal text-fg3">Non fourni</span>}</dd>
    </div>
  );
}

export default async function PlayerPage({ params }: Props) {
  const { id } = await params;
  const result = await player(id);
  const info = providerInfo();
  const p = result.value;
  if (!p && !result.stale) notFound();

  let appearances: Appearance[] = [];
  let considered = 0;
  if (p) {
    const overview = await psgOverview();
    const recent = [...overview.last.value].filter((m) => m.status === "finished").sort((a, b) => Date.parse(b.kickoff) - Date.parse(a.kickoff)).slice(0, RECENT);
    const details = await Promise.all(recent.map((m) => matchDetail(m.id, m)));
    const loaded = details.map((d) => d.value).filter((d): d is MatchDetail => d !== null);
    considered = loaded.length;
    appearances = loaded.map((m) => appearanceIn(m, p)).filter((a): a is Appearance => a !== null);
  }

  const age = ageFrom(p?.birthDate);
  const license = (p as (SquadPlayer & { photoLicense?: string; photoCredit?: string }) | null)?.photoLicense;
  const credit = (p as (SquadPlayer & { photoLicense?: string; photoCredit?: string }) | null)?.photoCredit;

  return (
    <div data-tone="psg">
      <div className="mb-4 mt-2 flex flex-wrap items-center justify-between gap-3 px-1">
        <Link href="/psg?vue=effectif" className="pressable inline-flex items-center gap-1 rounded-full px-1 text-[14px] font-semibold text-fg2"><ChevronLeft size={17} aria-hidden />Effectif</Link>
        <SyncBadge source={info.attribution} fetchedAt={result.fetchedAt} stale={result.stale} error={result.error} partial={info.partial} />
      </div>

      {!p ? (
        <Card tone="psg"><Empty icon={<UserRound size={26} />} title="Fiche indisponible">Le fournisseur de données ne répond pas et aucune copie en cache n'existe pour ce joueur.</Empty></Card>
      ) : (
        <div className="space-y-4">
          <Card tone="psg" className="p-5 md:p-7" label="Identité">
            <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-end">
              <div className="flex flex-col items-center gap-1.5">
                <PlayerFace name={p.name} photo={p.photo} size={132} />
                {p.photo ? <p className="max-w-[200px] text-center text-[11px] text-fg3">Photo : {credit ?? info.attribution.name}{license ? ` · ${license}` : " · licence non précisée par le fournisseur"}</p> : <p className="text-[11px] text-fg3">Aucune photo fournie</p>}
              </div>
              <div className="min-w-0 flex-1 text-center sm:text-left">
                <h1 className="display text-[32px] md:text-[42px]">{p.name}</h1>
                <p className="mt-1 text-[15px] text-fg2">{p.position ?? "Poste non fourni"}</p>
              </div>
              {p.number !== undefined ? <span className="num display flex-none text-[64px]" style={{ color: "color-mix(in srgb, var(--tone) 70%, var(--fg))" }} aria-label={`Numéro ${p.number}`}>{p.number}</span> : null}
            </div>
            <dl className="mt-6 grid grid-cols-2 gap-2 md:grid-cols-4">
              <Fact label="Âge" value={age !== null ? `${age} ans` : null} />
              <Fact label="Date de naissance" value={p.birthDate ? parisDate(`${p.birthDate.slice(0, 10)}T12:00:00Z`) : null} />
              <Fact label="Nationalité" value={p.nationality ?? null} />
              <Fact label="Taille" value={p.height ?? null} />
            </dl>
          </Card>

          <Card tone="psg" className="pb-5" label="Présentation">
            <CardHeader icon={<FileText size={17} />} title="Présentation" />
            {p.description ? (
              <div className="max-w-3xl space-y-3 px-5 pt-3 text-[14.5px] leading-relaxed text-fg2">{paragraphs(p.description).map((t, i) => <p key={i}>{t}</p>)}</div>
            ) : (
              <p className="px-5 pt-3 text-[13.5px] text-fg3">Aucune présentation fournie par le fournisseur.</p>
            )}
          </Card>

          <Card tone="psg" className="pb-5" label="Apparitions récentes">
            <CardHeader icon={<Shirt size={17} />} title="Apparitions récentes" meta={considered ? <span>sur les {considered} derniers matchs chargés</span> : null} />
            {appearances.length ? (
              <ul className="space-y-2 px-5 pt-3">
                {appearances.map(({ match: m, starter, subIn, goals, cards }) => (
                  <li key={m.id}>
                    <Link href={`/psg/match/${m.id}`} className="pressable well hover-fill flex items-center gap-3 px-3 py-2.5 text-[13.5px]">
                      <CalendarDays size={14} className="flex-none text-fg3" aria-hidden />
                      <span className="min-w-0 flex-1 break-words">
                        {m.home.name} {m.score ? <span className="num font-bold">{m.score.home} – {m.score.away}</span> : "–"} {m.away.name}
                        <span className="text-fg3"> · {m.competition.name}</span>
                      </span>
                      <span className="hidden flex-none text-[12.5px] text-fg2 sm:inline">
                        {[starter ? "Titulaire" : subIn !== undefined ? `Entré à la ${subIn}e minute` : "Sur la feuille de match", goals ? `${goals} but${goals > 1 ? "s" : ""}` : null, ...cards].filter(Boolean).join(" · ")}
                      </span>
                      <span className="num flex-none text-[12px] text-fg3">{parisDate(m.kickoff)}</span>
                      <ChevronRight size={14} className="flex-none text-fg3" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty title="Aucune apparition trouvée">
                {considered
                  ? `Ce joueur n'apparaît pas dans les données fournies pour les ${considered} derniers matchs chargés${info.partial ? " (compositions partielles : offre gratuite du fournisseur)" : ""}.`
                  : "Aucun détail de match récent n'a pu être chargé."}
              </Empty>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
