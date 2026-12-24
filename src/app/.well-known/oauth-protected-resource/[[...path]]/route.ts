import { publicOrigin } from "@/lib/public-origin";
import { resourceMetadata } from "@/lib/oauth/server";

export const dynamic = "force-dynamic";
/** À la racine et sous /mcp : les deux adresses prévues par la norme (RFC 9728). */
export async function GET(request: Request, { params }: { params: Promise<{ path?: string[] }> }) {
  const path = (await params).path?.join("/") ?? "";
  if (path && path !== "mcp") return new Response(null, { status: 404 });
  return Response.json(resourceMetadata(publicOrigin(request)), { headers: { "Cache-Control": "no-store" } });
}
