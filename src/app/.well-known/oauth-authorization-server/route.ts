import { publicOrigin } from "@/lib/public-origin";
import { serverMetadata } from "@/lib/oauth/server";

export const dynamic = "force-dynamic";
export const GET = (request: Request) => Response.json(serverMetadata(publicOrigin(request)), { headers: { "Cache-Control": "no-store" } });
