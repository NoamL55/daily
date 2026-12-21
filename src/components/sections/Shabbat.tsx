import { Flame, MoonStar, Sparkles } from "lucide-react";
import { Card, CardHeader, Empty } from "@/components/ui/Card";
import { Countdown } from "@/components/ui/Live";
import { withEdition } from "@/lib/nav";
import type { Shabbat } from "@/lib/schema/briefing";
import type { LiveShabbat } from "@/lib/services/hebcal";
import { addDays, formatTime, todayParis } from "@/lib/time";

export type ShabbatView = {
  parasha: string | null;
  /** Date du samedi, AAAA-MM-JJ. */
  date: string | null;
  candleLighting: string | null;
  havdalah: string | null;
  origin: "briefing" | "hebcal";
};

/** Date (Paris) du samedi couvert par les horaires Hebcal. */
export function liveShabbatDate(live: LiveShabbat | null): string | null {
  if (live?.havdalah && !Number.isNaN(Date.parse(live.havdalah))) return todayParis(new Date(live.havdalah));
  if (live?.candleLighting && !Number.isNaN(Date.parse(live.candleLighting))) return addDays(todayParis(new Date(live.candleLighting)), 1);
  return null;
}

/** Les données du briefing priment ; Hebcal ne sert que s'il n'y en a pas. Null si rien n'est connu. */
export function resolveShabbat(shabbat: Shabbat | null, live: LiveShabbat | null): ShabbatView | null {
  if (shabbat) return { parasha: shabbat.parasha, date: shabbat.date, candleLighting: shabbat.candleLighting, havdalah: shabbat.havdalah, origin: "briefing" };
  if (live && (live.parasha || live.candleLighting || live.havdalah)) return { parasha: live.parasha, date: liveShabbatDate(live), candleLighting: live.candleLighting, havdalah: live.havdalah, origin: "hebcal" };
  return null;
}

export type ShabbatGap = { label: string; briefing: string; hebcal: string; minutes: number };

/** Écarts de plus de `threshold` minutes entre le briefing et Hebcal, pour le même chabbat uniquement. */
export function shabbatDiscrepancies(shabbat: Shabbat | null, live: LiveShabbat | null, threshold = 2): ShabbatGap[] {
  if (!shabbat || !live || liveShabbatDate(live) !== shabbat.date) return [];
  const pairs: Array<[string, string, string | null]> = [["Entrée", shabbat.candleLighting, live.candleLighting], ["Sortie", shabbat.havdalah, live.havdalah]];
  const gaps: ShabbatGap[] = [];
  for (const [label, a, b] of pairs) {
    if (!b) continue;
    const minutes = Math.abs(Date.parse(a) - Date.parse(b)) / 60000;
    if (!Number.isNaN(minutes) && minutes > threshold) gaps.push({ label, briefing: formatTime(a), hebcal: formatTime(b), minutes: Math.round(minutes) });
  }
  return gaps;
}

export type ShabbatPhase = "before" | "during" | "after" | "unknown";

export function shabbatPhase(view: ShabbatView, now: Date = new Date()): ShabbatPhase {
  const start = view.candleLighting ? Date.parse(view.candleLighting) : NaN;
  const end = view.havdalah ? Date.parse(view.havdalah) : NaN;
  const t = now.getTime();
  if (!Number.isNaN(end) && t >= end) return "after";
  if (!Number.isNaN(start) && t >= start) return "during";
  if (!Number.isNaN(start)) return "before";
  return "unknown";
}

/** Compte à rebours adapté au moment : avant l'entrée, pendant le chabbat, ou après la sortie. */
export function ShabbatCountdown({ view, className = "", compact }: { view: ShabbatView; className?: string; compact?: boolean }) {
  const phase = shabbatPhase(view);
  if (phase === "before" && view.candleLighting) {
    return <div><div className="text-[12.5px] text-fg2">Entrée dans</div><Countdown to={view.candleLighting} done="Chabbat est entré" compact={compact} className={className} /></div>;
  }
  if (phase === "during" && view.havdalah) {
    return <div><div className="text-[12.5px] text-fg2">Chabbat en cours, sortie dans</div><Countdown to={view.havdalah} done="Chabbat est sorti" compact={compact} className={className} /></div>;
  }
  if (phase === "after") return <div className="text-[13.5px] text-fg2">Ce chabbat est terminé.</div>;
  return <div className="text-[13.5px] text-fg3">Heure d&apos;entrée inconnue</div>;
}

export function ShabbatTimes({ view, large }: { view: ShabbatView; large?: boolean }) {
  const size = large ? "text-[44px] md:text-[56px]" : "text-[28px]";
  const cell = (icon: React.ReactNode, label: string, day: string, iso: string | null) => (
    <div className="well min-w-0 px-4 py-3">
      <div className="flex items-center gap-1.5 text-[12.5px] text-fg2"><span className="text-gold" aria-hidden>{icon}</span>{label}<span className="text-fg3">{day}</span></div>
      <div className={`display num mt-1 ${size} ${iso ? "" : "text-fg3"}`}>{iso ? formatTime(iso) : "—"}</div>
      {iso ? null : <div className="text-[12px] text-fg3">Heure inconnue</div>}
    </div>
  );
  return (
    <div className="grid grid-cols-2 gap-2">
      {cell(<Flame size={14} />, "Entrée", "vendredi", view.candleLighting)}
      {cell(<MoonStar size={14} />, "Sortie", "samedi", view.havdalah)}
    </div>
  );
}

/** Carte Chabbat de l'accueil : paracha, entrée, sortie et compte à rebours avant l'entrée. */
export function ShabbatCard({ shabbat, live, compact }: { shabbat: Shabbat | null; live: LiveShabbat | null; compact?: boolean }) {
  const view = resolveShabbat(shabbat, live);
  return (
    <Card tone="shabbat" tinted label="Chabbat">
      <CardHeader icon={<Sparkles size={17} />} title="Chabbat" href={withEdition("/chabbat", null)} meta={view?.origin === "hebcal" ? "Hebcal" : undefined} />
      {view ? (
        <div className={compact ? "space-y-3 p-4 pt-3" : "space-y-4 p-5 pt-3"}>
          <div>
            <div className="text-[12.5px] text-fg2">Paracha</div>
            <div className={`editorial text-gold ${compact ? "text-[26px]" : "text-[34px]"}`}>{view.parasha ?? "Non communiquée"}</div>
          </div>
          <ShabbatTimes view={view} />
          <ShabbatCountdown view={view} compact={compact} className={compact ? "text-[18px] font-semibold" : "text-[30px]"} />
        </div>
      ) : (
        <Empty icon={<Sparkles size={24} />} title="Horaires de Chabbat indisponibles">Ni le briefing ni Hebcal ne fournissent d&apos;horaires pour le moment.</Empty>
      )}
    </Card>
  );
}
