import { AlarmClock, BedDouble, House, TrainFront } from "lucide-react";
import Link from "next/link";
import { formatTime } from "@/lib/time";
import type { DayPlan } from "@/lib/trips/plan";

function Figure({ icon, label, value, strong }: { icon: React.ReactNode; label: string; value: string; strong?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1.5 text-[12.5px] text-fg3">{icon}{label}</dt>
      <dd className={`num font-semibold ${strong ? "text-[28px] leading-tight" : "text-[19px]"}`}>{value}</dd>
    </div>
  );
}

/** Une journée : réveil et départ conseillés, ou pourquoi il n'y en a pas. */
export function DayPlanBlock({ title, plan }: { title: string; plan: DayPlan }) {
  return (
    <div className="well flex min-w-0 flex-col gap-2.5 px-4 py-3.5">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <h3 className="title text-[14.5px]">{title}</h3>
        <span className="text-[13px] text-fg3">{plan.dayLabel}</span>
      </div>
      {plan.start && plan.status !== "free" ? <p className="text-[14px] text-fg2">{plan.title} à <span className="num font-medium text-fg">{formatTime(plan.start)}</span>{plan.confirmed ? "" : " (horaire habituel)"}</p> : null}
      {plan.status === "ready" ? (
        <dl className="flex flex-wrap items-end gap-x-6 gap-y-2">
          {plan.wakeAt ? <Figure strong icon={<AlarmClock size={13} aria-hidden />} label="Réveil conseillé" value={formatTime(plan.wakeAt)} /> : null}
          {plan.leaveAt ? <Figure icon={<House size={13} aria-hidden />} label="Départ" value={formatTime(plan.leaveAt)} /> : null}
          {plan.trainAt ? <Figure icon={<TrainFront size={13} aria-hidden />} label="Métro au plus tard" value={formatTime(plan.trainAt)} /> : null}
          {plan.bedAt ? <Figure icon={<BedDouble size={13} aria-hidden />} label="Coucher" value={formatTime(plan.bedAt)} /> : null}
          {plan.homeAt ? <Figure icon={<House size={13} aria-hidden />} label="Retour, hors attente" value={formatTime(plan.homeAt)} /> : null}
        </dl>
      ) : (
        <p className="text-[14px]">{plan.message}{plan.missing.length ? <> <Link href="/reglages#trajets" className="underline underline-offset-2">Compléter</Link></> : null}</p>
      )}
      {plan.impact.text ? <p className="text-[13px]" style={{ color: "var(--warn)" }}>{plan.impact.text}{plan.impact.extra ? ` : ${plan.impact.extra} min ajoutées` : ""}</p> : null}
      {plan.appointments.length && plan.status !== "free" ? <p className="text-[13px] text-fg3">Rendez-vous : {plan.appointments.map((a) => `${formatTime(a.start)} ${a.title}`).join(", ")}</p> : null}
      {plan.status === "ready" ? <p className="text-[12px] text-fg3">Estimation, avec {plan.prep} min de préparation. DAILY ne règle pas le réveil du téléphone.</p> : null}
    </div>
  );
}
