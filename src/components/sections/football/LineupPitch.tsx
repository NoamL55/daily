"use client";

import Link from "next/link";
import { BadgeCheck, CircleDashed, UserRound } from "lucide-react";
import type { Lineup, LineupPlayer, MatchEvent, ProviderId, TeamRef } from "@/lib/football/types";
import { Crest, PlayerFace } from "./Crest";
import { isGoal, substitution } from "./format";

/* ------------------------------------------------------------- Placement */

/** Ligne tactique déduite du poste fourni (1 = gardien, 6 = attaque). null = poste inconnu. */
function lineOf(position?: string): number | null {
  if (!position) return null;
  const p = position.toLowerCase();
  if (/goal|keeper|gardien|^g$|^gk$/.test(p)) return 1;
  if (/defensive mid|holding|^dm$|^cdm$/.test(p)) return 3;
  if (/back|defen|défen|^d$|^cb$|^lb$|^rb$/.test(p)) return 2;
  if (/attacking mid|^am$|^cam$/.test(p)) return 5;
  if (/wing|forward|striker|attack|centre-forward|center forward|^f$|^st$|^cf$|^lw$|^rw$/.test(p)) return 6;
  if (/mid|^m$|^cm$/.test(p)) return 4;
  return null;
}

/** Ordre de gauche à droite dans une ligne, vu depuis le but de l'équipe. */
function sideOf(position?: string): number {
  const p = (position ?? "").toLowerCase();
  if (/left|gauche|^l/.test(p)) return 0;
  if (/right|droit|^r/.test(p)) return 2;
  return 1;
}

type Placed = { player: LineupPlayer; x: number; y: number };

/**
 * Coordonnées en pourcentage du terrain (0 = haut). Le domicile occupe la moitié basse,
 * l'extérieur la moitié haute. `grid` est prioritaire ; sinon le poste fourni décide de la ligne.
 */
function place(lineup: Lineup): { placed: Placed[]; unplaced: LineupPlayer[] } {
  const starters = lineup.players.filter((p) => !p.substitute);
  const rows = new Map<number, LineupPlayer[]>();
  const unplaced: LineupPlayer[] = [];
  const useGrid = starters.length > 0 && starters.every((p) => p.grid);
  for (const p of starters) {
    const row = useGrid ? p.grid!.row : lineOf(p.position);
    if (row === null) unplaced.push(p);
    else rows.set(row, [...(rows.get(row) ?? []), p]);
  }
  const ordered = [...rows.keys()].sort((a, b) => a - b);
  const placed: Placed[] = [];
  const home = lineup.side === "home";
  ordered.forEach((row, i) => {
    const members = [...(rows.get(row) ?? [])].sort((a, b) => (useGrid ? a.grid!.col - b.grid!.col : sideOf(a.position) - sideOf(b.position)));
    // Profondeur : du but (≈ 6 %) jusqu'au rond central (≈ 44 %) dans la moitié de l'équipe.
    const depth = ordered.length === 1 ? 6 : 6 + (i * 38) / (ordered.length - 1);
    const y = home ? 100 - depth : depth;
    members.forEach((player, j) => {
      const share = (j + 1) / (members.length + 1);
      // Vue de face : la gauche du domicile est à gauche de l'écran ; celle de l'extérieur, à droite.
      const x = home ? share * 100 : 100 - share * 100;
      placed.push({ player, x, y });
    });
  });
  return { placed, unplaced };
}

/* ------------------------------------------------------------- Événements */

type Marks = { goals: number; ownGoals: number; yellow: boolean; red: boolean; subIn?: string; subOut?: string };

function sameAs(p: LineupPlayer, id?: string, name?: string): boolean {
  if (p.id && id) return p.id === id;
  return Boolean(name) && p.name.trim().toLowerCase() === name!.trim().toLowerCase();
}

function marksFor(p: LineupPlayer, events: MatchEvent[], provider: ProviderId): Marks {
  const m: Marks = { goals: 0, ownGoals: 0, yellow: false, red: false };
  for (const e of events) {
    if (e.kind === "substitution") {
      const s = substitution(e, provider);
      if (s.out && sameAs(p, provider === "thesportsdb" ? e.playerId : undefined, s.out)) m.subOut = e.minute !== undefined ? `${e.minute}′` : "oui";
      if (s.in && sameAs(p, undefined, s.in)) m.subIn = e.minute !== undefined ? `${e.minute}′` : "oui";
      continue;
    }
    if (!sameAs(p, e.playerId, e.player)) continue;
    if (e.kind === "own-goal") m.ownGoals += 1;
    else if (isGoal(e.kind)) m.goals += 1;
    else if (e.kind === "yellow") m.yellow = true;
    else if (e.kind === "red" || e.kind === "second-yellow") m.red = true;
  }
  return m;
}

/* ------------------------------------------------------------- Rendu */

function Marker({ player, marks, tone }: { player: LineupPlayer; marks: Marks; tone: string }) {
  const short = player.name.split(" ").slice(-1)[0] ?? player.name;
  const content = (
    <span className="flex w-[64px] flex-col items-center gap-0.5 text-center md:w-[76px]">
      <span className="relative">
        <span className="block rounded-full p-[2px]" style={{ background: tone }}>
          <PlayerFace name={player.name} photo={player.photo} size={38} />
        </span>
        {player.number !== undefined ? <span className="num absolute -bottom-1 -left-1.5 grid min-w-[18px] place-items-center rounded-full bg-black/75 px-1 text-[10px] font-bold text-white" aria-label={`Numéro ${player.number}`}>{player.number}</span> : null}
        {player.captain ? <span className="absolute -right-1.5 -top-1 grid size-[16px] place-items-center rounded-full bg-[#facc15] text-[9px] font-black text-black" title="Capitaine">C</span> : null}
        {marks.goals || marks.ownGoals ? <span className="num absolute -right-2 bottom-0 rounded-full bg-white px-1 text-[9.5px] font-bold text-black" title={`${marks.goals} but(s)${marks.ownGoals ? `, ${marks.ownGoals} contre son camp` : ""}`}>{marks.goals ? `⚽${marks.goals > 1 ? marks.goals : ""}` : "csc"}</span> : null}
        {marks.red ? <span className="absolute -left-1 top-0 h-[11px] w-[8px] rounded-[2px] bg-[#ef4444]" title="Carton rouge" /> : marks.yellow ? <span className="absolute -left-1 top-0 h-[11px] w-[8px] rounded-[2px] bg-[#facc15]" title="Carton jaune" /> : null}
      </span>
      <span className="mt-0.5 max-w-full truncate rounded bg-black/45 px-1 text-[10.5px] font-semibold leading-tight text-white">{short}</span>
      {player.rating !== undefined ? <span className="num rounded bg-white/85 px-1 text-[9.5px] font-bold text-black" title="Note">{player.rating.toFixed(1)}</span> : null}
      {marks.subOut ? <span className="text-[9.5px] text-white/85">sorti {marks.subOut}</span> : null}
    </span>
  );
  return player.id ? (
    <Link href={`/psg/joueur/${player.id}`} className="pressable block rounded-lg focus-visible:outline-2" aria-label={`Fiche de ${player.name}`}>{content}</Link>
  ) : (
    <span aria-label={player.name}>{content}</span>
  );
}

function PitchLines() {
  return (
    <svg viewBox="0 0 68 105" className="absolute inset-0 size-full" aria-hidden preserveAspectRatio="none">
      <defs>
        <pattern id="lineup-stripes" width="68" height="15" patternUnits="userSpaceOnUse">
          <rect width="68" height="7.5" fill="rgba(255,255,255,0.035)" />
        </pattern>
      </defs>
      <rect width="68" height="105" fill="#1f6b3a" />
      <rect width="68" height="105" fill="url(#lineup-stripes)" />
      <g fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="0.35">
        <rect x="1.5" y="1.5" width="65" height="102" />
        <line x1="1.5" y1="52.5" x2="66.5" y2="52.5" />
        <circle cx="34" cy="52.5" r="9.15" />
        <rect x="13.85" y="1.5" width="40.3" height="16.5" />
        <rect x="24.84" y="1.5" width="18.32" height="5.5" />
        <rect x="13.85" y="87" width="40.3" height="16.5" />
        <rect x="24.84" y="98" width="18.32" height="5.5" />
        <path d="M 26.7 18 A 9.15 9.15 0 0 0 41.3 18" />
        <path d="M 26.7 87 A 9.15 9.15 0 0 1 41.3 87" />
      </g>
      <circle cx="34" cy="52.5" r="0.5" fill="rgba(255,255,255,0.7)" />
    </svg>
  );
}

function Bench({ lineup, events, provider }: { lineup: Lineup; events: MatchEvent[]; provider: ProviderId }) {
  const subs = lineup.players.filter((p) => p.substitute);
  const unplaced = place(lineup).unplaced;
  return (
    <div className="well min-w-0 p-3">
      <div className="flex items-center gap-2">
        <Crest team={lineup.team} size={24} />
        <h4 className="title min-w-0 flex-1 truncate text-[14px]">{lineup.team.name}</h4>
        {lineup.formation ? <span className="num text-[12.5px] text-fg3">{lineup.formation}</span> : null}
      </div>
      <p className="mt-2 flex items-center gap-1.5 text-[12.5px] text-fg2"><UserRound size={13} aria-hidden className="text-fg3" />Entraîneur : {lineup.coach ?? <span className="text-fg3">non fourni</span>}</p>
      {unplaced.length ? (
        <div className="mt-3">
          <h5 className="text-[12px] font-semibold text-fg3">Titulaires sans poste fourni</h5>
          <ul className="mt-1 space-y-1">{unplaced.map((p, i) => <BenchRow key={p.id ?? `${p.name}-${i}`} player={p} marks={marksFor(p, events, provider)} />)}</ul>
        </div>
      ) : null}
      <div className="mt-3">
        <h5 className="text-[12px] font-semibold text-fg3">Remplaçants</h5>
        {subs.length ? <ul className="mt-1 space-y-1">{subs.map((p, i) => <BenchRow key={p.id ?? `${p.name}-${i}`} player={p} marks={marksFor(p, events, provider)} />)}</ul> : <p className="mt-1 text-[12.5px] text-fg3">Non fournis.</p>}
      </div>
    </div>
  );
}

function BenchRow({ player, marks }: { player: LineupPlayer; marks: Marks }) {
  const inner = (
    <>
      <PlayerFace name={player.name} photo={player.photo} size={26} />
      <span className="num w-6 flex-none text-right text-[12px] text-fg3">{player.number ?? ""}</span>
      <span className="min-w-0 flex-1 truncate text-[13px]">{player.name}{player.captain ? " (C)" : ""}</span>
      {player.position ? <span className="hidden truncate text-[11.5px] text-fg3 sm:inline">{player.position}</span> : null}
      {marks.subIn ? <span className="num flex-none text-[11.5px]" style={{ color: "var(--ok)" }}>entré {marks.subIn}</span> : null}
      {marks.goals ? <span className="flex-none text-[11.5px]">⚽{marks.goals > 1 ? marks.goals : ""}</span> : null}
      {marks.red ? <span className="h-[11px] w-[8px] flex-none rounded-[2px] bg-[#ef4444]" title="Carton rouge" /> : marks.yellow ? <span className="h-[11px] w-[8px] flex-none rounded-[2px] bg-[#facc15]" title="Carton jaune" /> : null}
    </>
  );
  return (
    <li>
      {player.id ? <Link href={`/psg/joueur/${player.id}`} className="pressable hover-fill flex items-center gap-2 rounded-md px-1 py-0.5">{inner}</Link> : <span className="flex items-center gap-2 px-1 py-0.5">{inner}</span>}
    </li>
  );
}

/**
 * Terrain vertical avec les deux compositions (domicile en bas, extérieur en haut).
 * Aucun joueur n'est placé sans donnée : un titulaire sans poste ni grille est listé à part.
 */
export function LineupPitch({ lineups, events, provider, home, away, partial }: { lineups: Lineup[]; events: MatchEvent[]; provider: ProviderId; home: TeamRef; away: TeamRef; partial?: boolean }) {
  const h = lineups.find((l) => l.side === "home");
  const a = lineups.find((l) => l.side === "away");
  if (!h && !a) {
    return <p className="well px-4 py-6 text-center text-[13.5px] text-fg3">Compositions non publiées par le fournisseur pour ce match.</p>;
  }
  const confirmed = [h, a].filter(Boolean).every((l) => l!.confirmed);
  const placedHome = h ? place(h).placed : [];
  const placedAway = a ? place(a).placed : [];
  const counts = [h, a].filter((l): l is Lineup => Boolean(l)).map((l) => ({ team: l.team.name, starters: l.players.filter((p) => !p.substitute).length }));
  const incomplete = counts.some((c) => c.starters < 11) || !h || !a;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {confirmed ? (
          <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-[3px] text-[12px] font-semibold" style={{ background: "color-mix(in srgb, var(--ok) 18%, transparent)", color: "color-mix(in srgb, var(--ok) 80%, var(--fg))" }}><BadgeCheck size={13} aria-hidden />Composition officielle</span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-[3px] text-[12px] font-semibold" style={{ background: "color-mix(in srgb, var(--warn) 18%, transparent)", color: "color-mix(in srgb, var(--warn) 80%, var(--fg))" }}><CircleDashed size={13} aria-hidden />Composition probable</span>
        )}
        {incomplete || partial ? (
          <span className="text-[12.5px] text-fg3">
            Composition incomplète : {counts.map((c) => `${c.starters} titulaire${c.starters > 1 ? "s" : ""} fourni${c.starters > 1 ? "s" : ""} pour ${c.team}`).join(", ")}{!h ? `, aucune donnée pour ${home.name}` : ""}{!a ? `, aucune donnée pour ${away.name}` : ""}{partial ? " (offre gratuite du fournisseur)" : ""}.
          </span>
        ) : null}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,460px)_1fr]">
        <div className="relative mx-auto w-full max-w-[460px] overflow-hidden rounded-[var(--radius-sm)] shadow-lg" style={{ aspectRatio: "68 / 105" }} role="img" aria-label={`Terrain : ${away.name} en haut, ${home.name} en bas`}>
          <PitchLines />
          <div className="absolute left-2 top-2 flex items-center gap-1.5 rounded-full bg-black/45 py-0.5 pl-0.5 pr-2 text-[11px] font-semibold text-white"><Crest team={away} size={18} />{a?.formation ?? away.short ?? away.name}</div>
          <div className="absolute bottom-2 left-2 flex items-center gap-1.5 rounded-full bg-black/45 py-0.5 pl-0.5 pr-2 text-[11px] font-semibold text-white"><Crest team={home} size={18} />{h?.formation ?? home.short ?? home.name}</div>
          {[...placedAway.map((p) => ({ ...p, tone: "#e2e8f0" })), ...placedHome.map((p) => ({ ...p, tone: "var(--tone)" }))].map(({ player, x, y, tone }, i) => (
            <div key={`${player.id ?? player.name}-${i}`} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${x}%`, top: `${y}%` }}>
              <Marker player={player} marks={marksFor(player, events, provider)} tone={tone} />
            </div>
          ))}
        </div>
        <div className="grid content-start gap-3 sm:grid-cols-2 lg:grid-cols-1">
          {h ? <Bench lineup={h} events={events} provider={provider} /> : null}
          {a ? <Bench lineup={a} events={events} provider={provider} /> : null}
        </div>
      </div>
    </div>
  );
}
