import { NextResponse } from "next/server";
import { authorizeApi, jsonError, readJsonBody } from "@/lib/auth/guard";
import { checkAuthorize, issueCode, returnUrl } from "@/lib/oauth/server";
import { publicOrigin } from "@/lib/public-origin";

export const dynamic = "force-dynamic";

/** Réponse du propriétaire à la demande de ChatGPT. Session obligatoire : un jeton machine ne peut pas s'accorder un accès. */
export async function POST(request: Request) {
  const auth = await authorizeApi(request, "write");
  if (!auth.ok) return auth.response;
  if (auth.actor !== "session") return jsonError(403, "Réservé au propriétaire connecté");
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const data = body.data as { accept?: unknown; params?: Record<string, string> } | null;
  const params = Object.fromEntries(Object.entries(data?.params ?? {}).filter(([, v]) => typeof v === "string"));
  const origin = publicOrigin(request);
  const check = await checkAuthorize(params, origin);
  if (!check.ok) return jsonError(400, check.error);
  try {
    const answer = data?.accept === true ? { code: await issueCode(check.request) } : { error: "access_denied" };
    return NextResponse.json({ redirect: returnUrl(check.request, origin, answer) }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return jsonError(503, "La base de DAILY ne répond pas. Réessaie dans un instant.");
  }
}
