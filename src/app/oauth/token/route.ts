import { clientIp, rateLimit } from "@/lib/auth/ratelimit";
import { publicOrigin } from "@/lib/public-origin";
import { exchange } from "@/lib/oauth/server";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store", Pragma: "no-cache" };

export async function POST(request: Request) {
  if (!rateLimit(`oauth:token:${clientIp(request.headers)}`, 60, 10 * 60_000).allowed) return Response.json({ error: "temporarily_unavailable" }, { status: 429, headers });
  const form = new URLSearchParams((await request.text()).slice(0, 20_000));
  try {
    const answer = await exchange(Object.fromEntries(form), publicOrigin(request));
    return Response.json(answer.ok ? answer.body : { error: answer.error }, { status: answer.ok ? 200 : 400, headers });
  } catch {
    // Panne passagère de la base : surtout pas « invalid_grant », qui ferait oublier la connexion à ChatGPT.
    return Response.json({ error: "temporarily_unavailable" }, { status: 503, headers });
  }
}
