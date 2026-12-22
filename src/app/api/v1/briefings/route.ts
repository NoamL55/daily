import { NextResponse } from "next/server";
import { authorizeApi, jsonError, readJsonBody } from "@/lib/auth/guard";
import { listEditions } from "@/lib/briefings";
import { publishBriefing } from "@/lib/publish";
import { storeFailure } from "@/lib/api";
import { pokeSoon } from "@/lib/notifications/loop";

export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  const auth = await authorizeApi(request, "read");
  if (!auth.ok) return auth.response;
  try {
    return NextResponse.json({ editions: await listEditions() }, { headers: noStore });
  } catch (error) {
    return storeFailure(error);
  }
}

export async function POST(request: Request) {
  const auth = await authorizeApi(request, "write");
  if (!auth.ok) return auth.response;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  try {
    const result = await publishBriefing(body.data, auth.actor);
    if (!result.ok) return jsonError(422, "Briefing refusé : il ne respecte pas le schéma", result.errors);
    pokeSoon();
    return NextResponse.json(result, { status: result.status === "created" ? 201 : 200, headers: noStore });
  } catch (error) {
    return storeFailure(error);
  }
}
