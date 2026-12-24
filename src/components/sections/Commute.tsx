"use client";

import { ArrowRight, Clock, Footprints, House, RefreshCw, TrainFront } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Chip } from "@/components/ui/Card";
import { awayLabel, parisMoment, toClock, type CommuteSnapshot, type LegSnapshot } from "@/lib/commute";
import { LINE8_COLOR } from "@/lib/line8";
import { formatTime } from "@/lib/time";

/** Impact des perturbations du briefing sur un sens (calculé côté serveur). */
export type LegImpact = { label: string; color: string };

const POLL_MS = 60_000;
/** Au-delà, l'actualisation automatique s'arrête pour ménager le quota PRIM (reprise au prochain retour sur l'onglet). */
const MAX_AUTO_POLLS = 20;

/**
 * Garde le trajet à jour : horloge locale toutes les 15 s, nouvelle lecture des passages toutes les 60 s,
 * seulement si l'onglet est visible et si une clé PRIM est configurée.
 */
function useCommute(initial: CommuteSnapshot) {
  const [snap, setSnap] = useState(initial);
  const [now, setNow] = useState(() => new Date(initial.generatedAt));
  const [loading, setLoading] = useState(false);
  const polls = useRef(0);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/v1/transports/commute", { cache: "no-store" });
      if (res.ok) setSnap((await res.json()) as CommuteSnapshot);
    } catch {
      // Hors ligne : on garde le dernier relevé, son heure reste affichée.
    } finally {
      setLoading(false);
      setNow(new Date());
    }
  }, []);

  useEffect(() => {
    // Première mise à l'heure juste après l'hydratation (le rendu serveur utilise l'heure du relevé).
    const first = setTimeout(() => setNow(new Date()), 0);
    const tick = setInterval(() => setNow(new Date()), 15_000);
    if (!initial.settings.primKey) {
      return () => {
        clearTimeout(first);
        clearInterval(tick);
      };
    }
    const poll = setInterval(() => {
      if (document.visibilityState !== "visible" || polls.current >= MAX_AUTO_POLLS) return;
      polls.current += 1;
      void refresh();
    }, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      polls.current = 0;
      void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(first);
      clearInterval(tick);
      clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [initial.settings.primKey, refresh]);

  return { snap, now, loading, refresh };
}

function Departures({ leg, now, compact }: { leg: LegSnapshot; now: Date; compact?: boolean }) {
  const upcoming = leg.departures.filter((d) => Date.parse(d.at) >= now.getTime() - 30_000);
  if (!leg.live.ok) return <p className="text-[13px] text-fg3">{leg.live.message}</p>;
  if (!upcoming.length) return <p className="text-[13px] text-fg3">Aucun passage annoncé dans ce sens pour le moment.</p>;
  const [next, ...after] = upcoming.slice(0, 3);
  return (
    <div className={`flex flex-wrap items-baseline ${compact ? "gap-x-3" : "gap-x-5"} gap-y-1`}>
      <span className="flex items-baseline gap-2">
        <span className={`num font-semibold tracking-tight ${compact ? "text-[18px]" : "text-[26px]"}`}>{awayLabel(next.at, now)}</span>
        <span className="num text-[13px] text-fg2">{formatTime(next.at)}{next.realtime ? "" : " (théorique)"}</span>
      </span>
      {after.map((d, i) => (
        <span key={d.at} className="flex items-baseline gap-1.5 text-fg2">
          <span className="text-[12.5px] text-fg3">{i ? "et" : "puis"}</span>
          <span className={`num font-medium ${compact ? "text-[14px]" : "text-[16px]"}`}>{awayLabel(d.at, now)}</span>
          <span className="num text-[12.5px] text-fg3">{formatTime(d.at)}</span>
        </span>
      ))}
    </div>
  );
}

function LegCard({ leg, now, impact }: { leg: LegSnapshot; now: Date; impact?: LegImpact }) {
  return (
    <div className="well flex min-w-0 flex-col gap-2.5 px-4 py-3.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="title text-[14.5px]">{leg.label}</span>
        {impact ? <Chip color={impact.color}>{impact.label}</Chip> : null}
      </div>
      <div className="flex min-w-0 items-center gap-1.5 text-[13.5px]">
        <span className="min-w-0 break-words font-medium">{leg.from}</span>
        <ArrowRight size={14} className="flex-none text-fg3" aria-hidden />
        <span className="min-w-0 break-words font-medium">{leg.to}</span>
      </div>
      <div className="flex items-center gap-2 text-[13px] text-fg2">
        <span className="num grid size-5 flex-none place-items-center rounded-full text-[11px] font-bold text-[#1b1024]" style={{ background: LINE8_COLOR }} aria-label="Ligne 8">8</span>
        Direction {leg.terminus}
        <span className="text-fg3">· {leg.stops} station{leg.stops > 1 ? "s" : ""}, ~{leg.rideMinutes} min (estimation)</span>
      </div>
      <Departures leg={leg} now={now} />
      {leg.live.ok ? <p className="text-[11.5px] text-fg3">Vérifié à {formatTime(leg.live.fetchedAt)}</p> : null}
    </div>
  );
}

function Advice({ snap, now }: { snap: CommuteSnapshot; now: Date }) {
  const { advice, settings, day } = snap;
  if (!snap.configured) return null;
  if (day.kind !== "work") {
    return <p className="text-[14px] text-fg2">Aujourd&apos;hui : {day.label.toLowerCase()}. Pas de conseil de départ pour le travail.</p>;
  }
  if (!advice) {
    return (
      <p className="text-[14px] text-fg2">
        Heure de départ non calculée : il manque des temps de trajet. <Link href="/reglages#trajets" className="underline underline-offset-2">Les compléter</Link>
      </p>
    );
  }
  const { planned, real, passed } = advice;
  const aller = snap.legs[0];
  const leave = real?.kind === "train" ? real.leaveHome : planned.leaveHome;
  const train = real?.kind === "train" ? real.trainAt : planned.latestTrain;
  const late = real?.kind === "late" ? real.message : null;
  const leaveIn = leave - (parisMoment(now)?.minutes ?? 0);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
        <div>
          <div className="flex items-center gap-1.5 text-[12.5px] text-fg3"><House size={13} aria-hidden />Partir de la maison à</div>
          <div className="num display text-[34px] leading-none" style={late ? { color: "var(--bad)" } : undefined}>{toClock(leave)}</div>
        </div>
        <div>
          <div className="flex items-center gap-1.5 text-[12.5px] text-fg3"><TrainFront size={13} aria-hidden />Métro au plus tard</div>
          <div className="num text-[22px] font-semibold">{toClock(train)}</div>
        </div>
        <div>
          <div className="flex items-center gap-1.5 text-[12.5px] text-fg3"><Clock size={13} aria-hidden />Arrivée visée</div>
          <div className="num text-[22px] font-semibold">{toClock(planned.arrival)}</div>
        </div>
      </div>
      {passed ? (
        <p className="text-[13px] text-fg3">L&apos;heure d&apos;arrivée de ce matin est passée : conseil donné pour mémoire.</p>
      ) : late ? (
        <p className="text-[13px]" style={{ color: "var(--bad)" }}>{late}</p>
      ) : real?.kind === "train" ? (
        <p className="text-[13px] text-fg2">D&apos;après les prochains passages réels : métro de {formatTime(real.train.at)} direction {aller?.terminus}{leaveIn > 0 ? `, départ de la maison dans ${leaveIn} min` : ", départ de la maison maintenant"}.</p>
      ) : (
        <p className="text-[13px] text-fg3">{real?.kind === "beyond" ? real.message : "Estimation sans passages réels."}</p>
      )}
      <p className="flex flex-wrap items-center gap-x-1.5 text-[12px] text-fg3">
        <Footprints size={12} aria-hidden />
        {settings.homeWalk} min de marche + métro ~{planned.ride} min ({aller?.stops} × {String(settings.minutesPerStop).replace(".", ",")} min, estimation) + marge {settings.margin} min + {settings.workWalk} min de marche
      </p>
    </div>
  );
}

/** Carte complète du trajet (page Transports) : conseil de départ, aller et retour, prochains passages. */
export function CommuteBoard({ initial, impacts }: { initial: CommuteSnapshot; impacts?: Partial<Record<LegSnapshot["id"], LegImpact>> }) {
  const { snap, now, loading, refresh } = useCommute(initial);
  if (!snap.configured) {
    return <p className="text-[14px] text-fg2">Trajet non réglé. <Link href="/reglages#trajets" className="underline underline-offset-2">Choisir mes stations</Link></p>;
  }
  return (
    <div className="flex flex-col gap-4">
      <Advice snap={snap} now={now} />
      <div className="grid gap-2.5 md:grid-cols-2">
        {snap.legs.map((leg) => <LegCard key={leg.id} leg={leg} now={now} impact={impacts?.[leg.id]} />)}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-fg3">
        <span>
          Source : <a href={snap.source.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{snap.source.name}</a>. Durées en métro estimées, non garanties.
        </span>
        {snap.settings.primKey ? (
          <button type="button" onClick={() => void refresh()} disabled={loading} className="pressable hover-fill inline-flex items-center gap-1.5 rounded-full bg-fill2 px-3 py-1.5 text-[12.5px] font-medium disabled:opacity-60">
            <RefreshCw size={12} className={loading ? "animate-spin" : ""} aria-hidden />Actualiser
          </button>
        ) : null}
      </div>
    </div>
  );
}

/** Résumé compact (accueil) : heure de départ conseillée et prochain métro dans chaque sens. */
export function CommuteSummary({ initial }: { initial: CommuteSnapshot }) {
  const { snap, now } = useCommute(initial);
  if (!snap.configured) return null;
  const a = snap.advice;
  const leave = a ? (a.real?.kind === "train" ? a.real.leaveHome : a.planned.leaveHome) : null;
  return (
    <div className="flex flex-col gap-2">
      {snap.day.kind === "work" && a && !a.passed && leave !== null ? (
        <div className="flex items-baseline gap-2">
          <House size={14} className="self-center text-fg3" aria-hidden />
          <span className="text-[13px] text-fg2">Partir à</span>
          <span className="num text-[20px] font-semibold">{toClock(leave)}</span>
          <span className="text-[12px] text-fg3">{a.real?.kind === "train" ? "d'après les passages réels" : "estimation"}</span>
        </div>
      ) : null}
      {snap.legs.map((leg) => (
        <div key={leg.id} className="flex min-w-0 flex-col gap-0.5">
          <span className="min-w-0 break-words text-[12px] text-fg3">{leg.label} · direction {leg.terminus}</span>
          <Departures leg={leg} now={now} compact />
        </div>
      ))}
    </div>
  );
}
