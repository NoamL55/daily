"use client";

import { Navigation } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { awayLabel } from "@/lib/commute";
import { formatTime } from "@/lib/time";
import type { NowPlan } from "@/lib/trips/plan";

/** « Je pars maintenant » : heure d'arrivée selon les prochains métros qu'on peut encore attraper. */
export function TripNow({ routes, initial }: { routes: Array<{ id: string; label: string }>; initial: string }) {
  const [route, setRoute] = useState(initial);
  const [plan, setPlan] = useState<NowPlan | null>(null);
  const [asked, setAsked] = useState<Date | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");

  async function go(id: string) {
    setState("loading");
    try {
      const res = await fetch(`/api/v1/trips/now?trajet=${encodeURIComponent(id)}`, { cache: "no-store" });
      if (!res.ok) throw new Error();
      setPlan((await res.json()) as NowPlan);
      setAsked(new Date());
      setState("idle");
    } catch {
      setPlan(null);
      setState("error");
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Trajet">
        {routes.map((r) => (
          <button key={r.id} type="button" role="radio" aria-checked={r.id === route} onClick={() => { setRoute(r.id); setPlan(null); setState("idle"); }} className="pressable min-h-10 rounded-full px-3.5 text-[13.5px] font-medium" style={r.id === route ? { background: "color-mix(in srgb, var(--tone) 30%, transparent)", boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--tone) 55%, transparent)" } : { background: "var(--fill-2)" }}>
            {r.label}
          </button>
        ))}
      </div>
      <button type="button" onClick={() => void go(route)} disabled={state === "loading"} className="pressable inline-flex min-h-12 items-center justify-center gap-2 self-start rounded-full px-5 text-[15px] font-semibold text-white disabled:opacity-60" style={{ background: "var(--accent)" }}>
        <Navigation size={16} aria-hidden />{state === "loading" ? "Calcul en cours" : "Je pars maintenant"}
      </button>
      <div aria-live="polite">
        {state === "error" ? <p className="text-[13.5px] text-bad">Calcul impossible pour le moment. Réessaie dans un instant.</p> : null}
        {plan && !plan.ok ? <p className="text-[13.5px] text-fg2">Il manque : {plan.missing.join(", ")}. <Link href="/reglages#trajets" className="underline underline-offset-2">Compléter dans les réglages</Link></p> : null}
        {plan?.ok ? (
          <div className="space-y-2">
            {plan.impact.text ? <p className="text-[13.5px]" style={{ color: plan.impact.kind === "blocking" ? "var(--bad)" : "var(--warn)" }}>{plan.impact.text}{plan.impact.extra ? ` : ${plan.impact.extra} min ajoutées.` : ". L'heure d'arrivée n'est pas fiable."}</p> : null}
            <ol className="space-y-1.5">
              {plan.options.map((o, i) => (
                <li key={o.trainAt ?? i} className="well flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-4 py-2.5">
                  <span className="text-[14px]">{o.trainAt ? <>Métro de <span className="num font-semibold">{formatTime(o.trainAt)}</span>{o.realtime ? "" : " (théorique)"} <span className="text-fg3">{asked ? awayLabel(o.trainAt, asked) : ""}</span></> : "Sans horaire réel"}</span>
                  <span className="text-[14px] text-fg2">Arrivée vers <span className="num text-[17px] font-semibold text-fg">{formatTime(o.arriveAt)}</span></span>
                </li>
              ))}
            </ol>
            <p className="text-[12px] text-fg3">{asked ? `Calculé à ${formatTime(asked)}. ` : ""}{plan.note}</p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
