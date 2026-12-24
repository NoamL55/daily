import { clientIp, rateLimit } from "@/lib/auth/ratelimit";
import { registerClient } from "@/lib/oauth/clients";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  if (!rateLimit(`oauth:register:${clientIp(request.headers)}`, 10, 10 * 60_000).allowed) return Response.json({ error: "temporarily_unavailable" }, { status: 429, headers });
  const body = (await request.text().then((t) => JSON.parse(t.slice(0, 20_000))).catch(() => null)) as { redirect_uris?: unknown } | null;
  const id = await registerClient(body?.redirect_uris);
  if (!id) return Response.json({ error: "invalid_redirect_uri", error_description: "Seules les adresses de rappel de ChatGPT sont admises" }, { status: 400, headers });
  return Response.json({ client_id: id, client_id_issued_at: Math.floor(Date.now() / 1000), redirect_uris: body!.redirect_uris, token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"], response_types: ["code"] }, { status: 201, headers });
}
