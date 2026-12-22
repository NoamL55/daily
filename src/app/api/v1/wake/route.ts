import { NextResponse } from "next/server";
import { authorizeContext, jsonError } from "@/lib/auth/guard";
import { addDays, formatTime, todayParis } from "@/lib/time";
import { loadPlan } from "@/lib/trips/load";

export const dynamic = "force-dynamic";

/** Réveil conseillé du lendemain, pour un raccourci iPhone. `heure` est vide quand aucun réveil n'est conseillé. */
export async function GET(request: Request) {
  const denied = await authorizeContext(request);
  if (denied) return denied;
  try {
    const p = await loadPlan(addDays(todayParis(), 1));
    return NextResponse.json({ date: p.date, reveil: Boolean(p.wakeAt), heure: p.wakeAt ? formatTime(p.wakeAt) : "", depart: p.leaveAt ? formatTime(p.leaveAt) : "", message: p.message, confirme: p.confirmed }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return jsonError(503, "Calcul indisponible pour le moment");
  }
}
