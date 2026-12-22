import { after, NextResponse } from "next/server";
import { rateLimit } from "@/lib/auth/ratelimit";
import { ensureLoop } from "@/lib/notifications/loop";

export const dynamic = "force-dynamic";

/**
 * Filet de sécurité quotidien (Vercel Cron) : relance la boucle si elle s'est arrêtée.
 * Publique mais sans effet autre : aucune donnée renvoyée, aucune alerte créée, appels limités.
 */
export function GET() {
  if (rateLimit("cron-notifications", 4, 10 * 60_000).allowed) after(() => ensureLoop(true));
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
