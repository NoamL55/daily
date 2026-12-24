import { ArrowDownLeft, ArrowUpRight, CircleDot, Flag, MonitorPlay, RefreshCw, Square, XCircle } from "lucide-react";
import type { MatchDetail, MatchEvent } from "@/lib/football/types";
import { Empty } from "@/components/ui/Card";
import { PlayerFace } from "./Crest";
import { EVENT_LABEL, minuteLabel, substitution } from "./format";

function EventIcon({ e }: { e: MatchEvent }) {
  const size = 15;
  switch (e.kind) {
    case "goal":
    case "penalty-goal":
      return <CircleDot size={size} style={{ color: "var(--ok)" }} aria-hidden />;
    case "own-goal":
      return <CircleDot size={size} style={{ color: "var(--bad)" }} aria-hidden />;
    case "penalty-missed":
      return <XCircle size={size} style={{ color: "var(--bad)" }} aria-hidden />;
    case "yellow":
      return <Square size={size} fill="#facc15" stroke="#ca8a04" aria-hidden />;
    case "second-yellow":
    case "red":
      return <Square size={size} fill="#ef4444" stroke="#b91c1c" aria-hidden />;
    case "substitution":
      return <RefreshCw size={size} style={{ color: "var(--info)" }} aria-hidden />;
    case "var":
      return <MonitorPlay size={size} style={{ color: "var(--accent-2)" }} aria-hidden />;
    default:
      return <Flag size={size} className="text-fg3" aria-hidden />;
  }
}

function EventBody({ e, match, right }: { e: MatchEvent; match: MatchDetail; right: boolean }) {
  if (e.kind === "substitution") {
    const s = substitution(e, match.provider);
    return (
      <div className="min-w-0 text-[13.5px]">
        <div className="font-semibold">{EVENT_LABEL.substitution}</div>
        {s.in ? <div className={`flex items-center gap-1 text-fg2${right ? " md:justify-end" : ""}`}><ArrowUpRight size={13} style={{ color: "var(--ok)" }} aria-hidden /><span className="sr-only">Entrée :</span><span className="min-w-0 break-words">{s.in}</span></div> : null}
        {s.out ? <div className={`flex items-center gap-1 text-fg3${right ? " md:justify-end" : ""}`}><ArrowDownLeft size={13} style={{ color: "var(--bad)" }} aria-hidden /><span className="sr-only">Sortie :</span><span className="min-w-0 break-words">{s.out}</span></div> : null}
        {s.players?.length ? <div className={`text-fg2${right ? " md:text-right" : ""}`}><span className="min-w-0 break-words">{s.players.join(" et ")}</span><span className="block text-[11.5px] text-fg3">Sens non précisé par le fournisseur</span></div> : null}
      </div>
    );
  }
  const assist = e.related && (e.kind === "goal" || e.kind === "penalty-goal") ? e.related : null;
  return (
    <div className="min-w-0 text-[13.5px]">
      <div className="font-semibold">{EVENT_LABEL[e.kind]}</div>
      {e.player ? <div className="min-w-0 break-words text-fg2">{e.player}</div> : null}
      {assist ? <div className="min-w-0 break-words text-[12.5px] text-fg3">Passe décisive : {assist}</div> : null}
      {e.detail ? <div className="text-[12.5px] text-fg3">{e.detail}</div> : null}
    </div>
  );
}

/**
 * Chronologie verticale des événements fournis. Sur ordinateur, le domicile est à gauche et
 * l'extérieur à droite ; sur mobile, une liste simple indique l'équipe concernée.
 */
export function Timeline({ match, partial }: { match: MatchDetail; partial?: boolean }) {
  const events = [...match.events].sort((a, b) => (a.minute ?? 0) - (b.minute ?? 0) || (a.extraMinute ?? 0) - (b.extraMinute ?? 0));
  if (!events.length) {
    return <Empty title="Aucun événement fourni">{match.status === "scheduled" ? "Le match n'a pas encore commencé." : "Le fournisseur n'a publié aucun événement pour ce match."}</Empty>;
  }
  return (
    <div>
      <div className="mb-3 hidden grid-cols-[1fr_4rem_1fr] text-[12.5px] font-semibold text-fg3 md:grid">
        <span className="min-w-0 break-words text-right">{match.home.name}</span>
        <span />
        <span className="min-w-0 break-words">{match.away.name}</span>
      </div>
      <ol className="relative space-y-2 md:before:absolute md:before:inset-y-0 md:before:left-1/2 md:before:w-px md:before:-translate-x-1/2 md:before:bg-[var(--line)]">
        {events.map((e) => {
          const home = e.side === "home";
          const team = home ? match.home : match.away;
          return (
            <li key={e.id} className="relative flex items-start gap-3 md:grid md:grid-cols-[1fr_4rem_1fr] md:items-center md:gap-0">
              <span className="num well flex-none px-2 py-1 text-center text-[12.5px] font-semibold md:col-start-2 md:row-start-1 md:justify-self-center" style={{ minWidth: "3.2rem" }}>{minuteLabel(e)}</span>
              <div className={`well flex min-w-0 flex-1 items-center gap-2.5 px-3 py-2 md:row-start-1 ${home ? "md:col-start-1 md:mr-2 md:flex-row-reverse md:text-right" : "md:col-start-3 md:ml-2"}`}>
                <span className="grid size-7 flex-none place-items-center rounded-full bg-fill">
                  <EventIcon e={e} />
                </span>
                {e.photo ? <PlayerFace name={e.player ?? "Joueur"} photo={e.photo} size={34} /> : null}
                <div className="min-w-0 flex-1">
                  <EventBody e={e} match={match} right={home} />
                  <div className="min-w-0 break-words text-[11.5px] text-fg3 md:hidden">{team.name}</div>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      {partial ? <p className="mt-3 text-[12.5px] text-fg3">Chronologie possiblement incomplète : offre gratuite du fournisseur.</p> : null}
    </div>
  );
}
