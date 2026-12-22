import Link from "next/link";
import { ArrowRight, CalendarX2, Clock3, History, MapPin, Pencil, RotateCcw } from "lucide-react";
import { Card, CardHeader, Chip, Empty } from "@/components/ui/Card";
import type { ChangeEntry } from "@/lib/myges/history";
import { formatDateTime, formatLongDate, formatTime, todayParis } from "@/lib/time";
import { SourceLine } from "./shared";

const KIND = {
  annulé: { label: "Cours annulé", color: "var(--bad)", icon: CalendarX2 },
  rétabli: { label: "Cours rétabli", color: "var(--ok)", icon: RotateCcw },
  horaire: { label: "Horaire modifié", color: "var(--warn)", icon: Clock3 },
  salle: { label: "Lieu modifié", color: "var(--info)", icon: MapPin },
  autre: { label: "Détail modifié", color: "var(--fg-3)", icon: Pencil },
} as const;

const value = (field: string, v: string | null) => (v === null ? "non précisé" : field.startsWith("horaire") && !Number.isNaN(Date.parse(v)) ? formatDateTime(v) : v);

/** Historique des changements de cours, groupé par jour de détection. */
export function ChangesView({ entries, syncedAt }: { entries: ChangeEntry[]; syncedAt: string | null }) {
  if (!entries.length) {
    return (
      <Card tone="planning">
        <Empty icon={<History size={28} />} title="Aucun changement relevé">DAILY compare ton emploi du temps à chaque synchronisation MyGES. Une salle, un horaire ou une annulation qui change apparaîtra ici.{syncedAt ? ` Dernière synchronisation le ${formatDateTime(syncedAt)}.` : ""}</Empty>
      </Card>
    );
  }
  const days = new Map<string, ChangeEntry[]>();
  for (const e of entries) {
    const d = todayParis(new Date(e.at));
    days.set(d, [...(days.get(d) ?? []), e]);
  }
  return (
    <Card tone="planning" className="pb-5">
      <CardHeader icon={<History size={17} />} title="Changements de cours" meta={<span className="num">{entries.length}</span>} />
      <div className="space-y-5 px-4 pt-3">
        {[...days].map(([d, list]) => (
          <section key={d} aria-label={formatLongDate(d)}>
            <h3 className="px-1 text-[13px] font-semibold text-fg2 first-letter:uppercase">Relevés le {formatLongDate(d)}</h3>
            <ul className="mt-2 space-y-2">
              {list.map((e) => {
                const k = KIND[e.kind];
                const Icon = k.icon;
                return (
                  <li key={e.key} className="well px-3.5 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Chip color={k.color}><Icon size={12} aria-hidden />{k.label}</Chip>
                      <span className="num ml-auto text-[12px] text-fg3">{formatTime(e.at)}</span>
                    </div>
                    <Link href={`/ecole?vue=planning&date=${todayParis(new Date(e.courseStart))}`} className="pressable mt-1.5 block rounded-lg">
                      <span className="block font-semibold [overflow-wrap:anywhere]">{e.course}</span>
                      <span className="block text-[13px] text-fg2">Cours du {formatDateTime(e.courseStart)}</span>
                    </Link>
                    <dl className="mt-1.5 space-y-0.5 text-[13.5px]">
                      {e.changes.filter((c) => c.field !== "statut").map((c, i) => (
                        <div key={i} className="flex flex-wrap items-center gap-x-1.5">
                          <dt className="text-fg3 first-letter:uppercase">{c.field}</dt>
                          <dd className="flex min-w-0 flex-wrap items-center gap-x-1.5"><span className="text-fg3 line-through">{value(c.field, c.from)}</span><ArrowRight size={13} className="text-fg3" aria-label="devient" /><span className="font-medium">{value(c.field, c.to)}</span></dd>
                        </div>
                      ))}
                    </dl>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      <SourceLine source="comparaison des synchronisations MyGES" at={syncedAt} />
    </Card>
  );
}
