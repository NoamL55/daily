import Link from "next/link";
import { AlarmClock, ListChecks } from "lucide-react";
import { Card, CardHeader, Chip, EmptyCard } from "@/components/ui/Card";
import { wakeDay, type PriorityAction } from "@/lib/home-day";
import type { DayPlan } from "@/lib/trips/plan";
import { formatTime } from "@/lib/time";

function Hour({ label, at }: { label: string; at: string | null }) {
  return at ? <div className="well px-3.5 py-2.5"><dt className="text-[12.5px] text-fg3">{label}</dt><dd className="num mt-0.5 text-[17px] font-semibold">{formatTime(at)}</dd></div> : null;
}

/** Prochain réveil et prochain départ, avec ce qui est confirmé et ce qui est estimé. */
export function WakeCard({ today, tomorrow, now, className }: { today: DayPlan | null; tomorrow: DayPlan | null; now: Date; className: string }) {
  const next = wakeDay(today, tomorrow, now);
  if (!next) return <EmptyCard index={2} tone="transport" icon={<AlarmClock size={17} />} title="Réveil et départ" href="/transports" status="Indisponible" className={className}>Le planning ne répond pas : aucune heure n&apos;est affichée plutôt qu&apos;une heure fausse.</EmptyCard>;
  const { plan, when } = next;
  const back = when === "Demain" && today?.homeAt && Date.parse(today.homeAt) > now.getTime() ? today.homeAt : plan.homeAt;
  return (
    <Card index={2} tone="transport" className={`pb-5 ${className}`}>
      <CardHeader icon={<AlarmClock size={17} />} title="Réveil et départ" href="/transports" meta={<Chip color={plan.confirmed ? "var(--ok)" : "var(--fg-3)"}>{when}, {plan.dayLabel.charAt(0).toLowerCase() + plan.dayLabel.slice(1)}</Chip>} />
      <div className="px-5 pt-3">
        {plan.status === "ready" && plan.wakeAt ? (
          <>
            <p className="num display text-[52px] leading-none">{formatTime(plan.wakeAt)}</p>
            <p className="mt-1 text-[13.5px] text-fg2">Réveil conseillé, {plan.prep} minutes pour te préparer</p>
            <dl className="mt-3 grid grid-cols-2 gap-2">
              <Hour label="Départ" at={plan.leaveAt} />
              <Hour label="Métro au plus tard" at={plan.trainAt} />
              <Hour label={plan.title ?? "Début"} at={plan.start} />
              <Hour label="Retour à la maison" at={back} />
            </dl>
            <p className="mt-3 text-[12.5px] text-fg3">{plan.confirmed ? "Horaire confirmé par ton agenda" : "Horaire habituel, non confirmé"}. Trajet estimé d&apos;après tes réglages.</p>
          </>
        ) : (
          <p className="text-[15px] text-fg2">{plan.message}</p>
        )}
        {plan.status === "incomplete" || (plan.status === "unknown" && plan.destination === "work") ? <Link href="/reglages#trajets" className="mt-2 inline-block text-[14px] font-medium underline underline-offset-4">Compléter mes trajets</Link> : null}
        {plan.status === "ready" && plan.appointments.length ? <p className="mt-2 text-[13.5px] text-fg2">Rendez-vous à {formatTime(plan.appointments[0].start)} : {plan.appointments[0].title}</p> : null}
      </div>
    </Card>
  );
}

export function PriorityCard({ actions, className }: { actions: PriorityAction[]; className: string }) {
  if (!actions.length) return <EmptyCard index={3} tone="planning" icon={<ListChecks size={17} />} title="À faire en priorité" href="/taches" status="Rien d'urgent" className={className}>Aucune tâche en retard ou due d&apos;ici deux jours.</EmptyCard>;
  return (
    <Card index={3} tone="planning" className={`pb-4 ${className}`}>
      <CardHeader icon={<ListChecks size={17} />} title="À faire en priorité" href="/taches" meta={actions.some((a) => a.late) ? <Chip color="var(--bad)">En retard</Chip> : null} />
      <ul className="px-3 pt-2">
        {actions.map((a) => {
          const inner = <><span className="block text-[14.5px] font-semibold [overflow-wrap:anywhere]">{a.label}</span>{a.detail ? <span className={`block text-[13px] ${a.late ? "text-bad" : "text-fg2"}`}>{a.detail}</span> : null}</>;
          const cls = "pressable hover-fill block rounded-[var(--radius-xs)] px-2 py-2";
          return <li key={a.key}>{a.href.startsWith("/") ? <Link href={a.href} className={cls}>{inner}</Link> : <a href={a.href} target="_blank" rel="noopener noreferrer" className={cls}>{inner}</a>}</li>;
        })}
      </ul>
    </Card>
  );
}
