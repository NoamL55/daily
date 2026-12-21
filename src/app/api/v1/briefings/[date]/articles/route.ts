import { NextResponse } from "next/server";
import { authorizeApi, jsonError, readJsonBody } from "@/lib/auth/guard";
import { isArticleTarget, publishArticle } from "@/lib/publish";
import { storeFailure } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ date: string }> }) {
  const auth = await authorizeApi(request, "write");
  if (!auth.ok) return auth.response;
  const { date } = await params;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const data = body.data as { section?: unknown; article?: unknown } | null;
  if (!data || !isArticleTarget(data.section)) return jsonError(400, "Champ section attendu : world, france, paris, technology, psg, gaming ou gameDevelopment");
  try {
    const result = await publishArticle(date, data.section, data.article, auth.actor);
    if (!result.ok) return jsonError(result.status === "not-found" ? 404 : 422, "Article refusé", result.errors);
    return NextResponse.json(result, { status: result.status === "created" ? 201 : 200, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return storeFailure(error);
  }
}
