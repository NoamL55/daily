import type { Metadata } from "next";
import Link from "next/link";
import { Activity, ChevronLeft } from "lucide-react";
import { NotificationSettings } from "@/components/sections/notifications/NotificationSettings";
import { Card, CardHeader, Empty, PageTitle } from "@/components/ui/Card";
import { requireSession } from "@/lib/auth/guard";
import { databaseConfigured } from "@/lib/db/client";
import { shabbatCoverage } from "@/lib/notifications/policy";
import { readScheduler, schedulerEnabled } from "@/lib/notifications/scheduler";
import { readShabbat } from "@/lib/notifications/shabbat";
import { delayStats, getPrefs, getState } from "@/lib/notifications/store";
import { formatDateTime, formatDay } from "@/lib/time";

export const metadata: Metadata = { title: "Réglages des notifications" };
export const dynamic = "force-dynamic";

const seconds = (s: number | null) => (s === null ? "aucune mesure" : s < 90 ? `${s} s` : `${Math.round(s / 60)} min`);

async function load() {
  const [prefs, shabbat, scheduler, delays, briefing, github] = await Promise.all([
    getPrefs(), readShabbat(), readScheduler(), delayStats(),
    getState<{ invalid: { date: string; errors: number; at: string } | null }>("briefing"),
    getState<Record<string, { error: string | null }>>("github"),
  ]);
  const now = new Date();
  const late = Boolean(scheduler && now.getTime() > Date.parse(scheduler.nextAt) + 10 * 60_000);
  return { prefs, shabbat, scheduler, delays, invalid: briefing?.invalid ?? null, github: github ?? {}, late, coverage: shabbatCoverage(prefs, shabbat.windows, now), next: shabbat.windows.find((w) => Date.parse(w.end) > now.getTime()) ?? null };
}

export default async function NotificationSettingsPage() {
  await requireSession();
  const data = databaseConfigured() ? await load().catch(() => null) : null;
  const errors = data
    ? [
        data.scheduler?.lastError,
        data.invalid ? `Briefing du ${formatDay(data.invalid.date)} refusé (${data.invalid.errors} erreur${data.invalid.errors > 1 ? "s" : ""}) : aucune alerte envoyée.` : null,
        data.shabbat.error ? `Horaires de Chabbat : ${data.shabbat.error}. Les derniers horaires valides sont gardés.` : null,
        ...data.prefs.repos.map((r) => (data.github[r]?.error ? `${r} : ${data.github[r].error}` : null)),
      ].filter((x): x is string => Boolean(x))
    : [];
  return (
    <div>
      <PageTitle title="Réglages des notifications">
        <Link href="/reglages" className="pressable inline-flex items-center gap-1 rounded-full bg-fill2 px-3.5 py-1.5 text-[13.5px] font-semibold"><ChevronLeft size={14} aria-hidden />Réglages</Link>
      </PageTitle>
      {data ? (
        <>
          <NotificationSettings initialPrefs={data.prefs} shabbat={{ coverage: data.coverage, next: data.next }} />
          <Card className="mt-4 pb-5" index={4} label="Surveillance">
            <CardHeader icon={<Activity size={17} />} title="Surveillance" />
            <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 px-5 text-[13.5px]">
              <dt className="text-fg3">État</dt>
              <dd>{!schedulerEnabled() ? "Arrêtée : active seulement sur le site en ligne" : !data.scheduler ? "Démarrage en cours" : data.late ? "En retard : relance automatique en cours" : "Active, même quand DAILY est fermé"}</dd>
              <dt className="text-fg3">Dernier passage</dt>
              <dd className="num">{data.scheduler?.lastTickAt ? formatDateTime(data.scheduler.lastTickAt) : "aucun"}</dd>
              <dt className="text-fg3">Prochain passage</dt>
              <dd className="num">{data.scheduler ? `${formatDateTime(data.scheduler.nextAt)} au plus tard` : "inconnu"}</dd>
              <dt className="text-fg3">Retard mesuré</dt>
              <dd className="num">{data.delays.count ? `médiane ${seconds(data.delays.medianSeconds)}, maximum ${seconds(data.delays.maxSeconds)} (${data.delays.count} envoi${data.delays.count > 1 ? "s" : ""} sur 30 jours)` : "aucune mesure"}</dd>
            </dl>
            {errors.length ? <ul role="alert" className="mt-3 space-y-1 px-5 text-[13.5px] text-bad">{errors.map((e) => <li key={e} className="break-words">{e}</li>)}</ul> : null}
          </Card>
        </>
      ) : (
        <Card><Empty title="Notifications indisponibles">{databaseConfigured() ? "La base de données ne répond pas. Réessaie dans un instant." : "Base de données non configurée."}</Empty></Card>
      )}
    </div>
  );
}
