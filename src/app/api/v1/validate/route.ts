import { NextResponse } from "next/server";
import { authorizeApi, readJsonBody } from "@/lib/auth/guard";
import { validateBriefing } from "@/lib/schema/validate";

export const dynamic = "force-dynamic";

/** Valide un briefing sans le publier (prévisualisation de l'administration, contrôle par ChatGPT). */
export async function POST(request: Request) {
  const auth = await authorizeApi(request, "write");
  if (!auth.ok) return auth.response;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const result = validateBriefing(body.data);
  return NextResponse.json(result.ok ? { valid: true, briefing: result.data } : { valid: false, errors: result.errors }, { headers: { "Cache-Control": "private, no-store" } });
}
