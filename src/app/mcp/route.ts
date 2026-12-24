import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { clientIp, rateLimit } from "@/lib/auth/ratelimit";
import { connectorServer } from "@/lib/connector/tools";
import { verifyAccess } from "@/lib/oauth/server";
import { publicOrigin } from "@/lib/public-origin";

export const dynamic = "force-dynamic";
/** Une publication attend la preuve d'affichage : quelques secondes, jamais plus d'une minute. */
export const maxDuration = 60;
const MAX_BODY = 2_500_000;

const failure = (status: number, message: string, headers: Record<string, string> = {}) =>
  Response.json({ jsonrpc: "2.0", id: null, error: { code: -32000, message } }, { status, headers: { "Cache-Control": "no-store", ...headers } });

/** Connecteur de ChatGPT (MCP, HTTP sans session). Chaque requête porte et prouve son accès. */
async function handle(request: Request): Promise<Response> {
  const origin = publicOrigin(request);
  const ip = clientIp(request.headers);
  const token = /^Bearer (.+)$/i.exec(request.headers.get("authorization") ?? "")?.[1]?.trim();
  const challenge = { "WWW-Authenticate": `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource/mcp", scope="briefing:read briefing:publish"${token ? ', error="invalid_token"' : ""}` };
  if (token && !rateLimit(`mcp:${ip}`, 240, 10 * 60_000).allowed) return failure(429, "Trop de requêtes", { "Retry-After": "60" });
  let access;
  try {
    access = token ? await verifyAccess(token) : null;
  } catch {
    return failure(503, "La base de DAILY ne répond pas, réessaie dans une minute", { "Retry-After": "60" });
  }
  if (!access) return failure(401, "Autorisation requise", challenge);
  // Sans session, il n'y a pas de flux à ouvrir ni à fermer.
  if (request.method !== "POST") return failure(405, "Méthode non prise en charge", { Allow: "POST" });
  const text = await request.text();
  if (text.length > MAX_BODY) return failure(413, "Contenu trop volumineux (2 Mo maximum)");
  const server = connectorServer({ scopes: access.scopes, origin });
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  const response = await transport.handleRequest(new Request(request.url, { method: "POST", headers: request.headers, body: text }));
  response.headers.set("Cache-Control", "no-store");
  return response;
}

export { handle as GET, handle as POST, handle as DELETE };
