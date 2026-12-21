import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Route publique : ne révèle que la disponibilité du service, aucune donnée personnelle. */
export function GET() {
  return NextResponse.json({ status: "ok", service: "daily", time: new Date().toISOString() }, { headers: { "Cache-Control": "no-store" } });
}
