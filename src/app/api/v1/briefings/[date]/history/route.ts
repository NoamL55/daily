import { NextResponse } from "next/server";
import { authorizeApi, jsonError, readJsonBody } from "@/lib/auth/guard";
import { restoreVersion } from "@/lib/publish";
import { getStore } from "@/lib/store";
import { storeFailure } from "@/lib/api";

export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "private, no-store" };
type Ctx = { params: Promise<{ date: string }> };

export async function GET(request: Request, { params }: Ctx) {
  const auth = await authorizeApi(request, "read");
  if (!auth.ok) return auth.response;
  const { date } = await params;
  try {
    return NextResponse.json({ date, versions: await getStore().history(date) }, { headers: noStore });
  } catch (error) {
    return storeFailure(error);
  }
}

/** Restaure une version précédente : { "version": "<identifiant>" }. */
export async function POST(request: Request, { params }: Ctx) {
  const auth = await authorizeApi(request, "write");
  if (!auth.ok) return auth.response;
  const { date } = await params;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const version = (body.data as { version?: unknown } | null)?.version;
  if (typeof version !== "string") return jsonError(400, "Champ version attendu");
  try {
    const result = await restoreVersion(date, version, auth.actor);
    if (!result.ok) return jsonError(result.status === "not-found" ? 404 : 422, "Restauration refusée", result.errors);
    return NextResponse.json(result, { headers: noStore });
  } catch (error) {
    return storeFailure(error);
  }
}
