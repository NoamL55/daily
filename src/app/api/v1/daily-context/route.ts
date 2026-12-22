import { NextResponse } from "next/server";
import { authorizeContext, jsonError } from "@/lib/auth/guard";
import { buildContext } from "@/lib/context";

export const dynamic = "force-dynamic";

/** Contexte personnel en lecture seule pour préparer le briefing (docs/DAILY-CONTEXT-API.md). */
export async function GET(request: Request) {
  const denied = await authorizeContext(request);
  if (denied) return denied;
  try {
    return NextResponse.json(await buildContext(), { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return jsonError(503, "Contexte indisponible pour le moment");
  }
}
