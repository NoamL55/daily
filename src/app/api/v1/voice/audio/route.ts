import { NextResponse } from "next/server";
import { jsonError } from "@/lib/auth/guard";
import { databaseConfigured } from "@/lib/db/client";
import { ownerOnly } from "@/lib/notifications/api";
import { byteRange } from "@/lib/voice/range";
import { speak, voiceInstalled } from "@/lib/voice/engine";
import { voiceAudio } from "@/lib/voice/store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

/** ?cle=… : MP3 du chapitre (lecture partielle acceptée, exigée par Safari). &reperes=1 : début et fin de chaque phrase. */
export async function GET(request: Request) {
  const denied = await ownerOnly(request, "read");
  if (denied) return denied;
  const params = new URL(request.url).searchParams;
  const key = params.get("cle") ?? "";
  if (!/^[0-9a-f]{40}$/.test(key)) return jsonError(400, "Chapitre inconnu");
  if (!databaseConfigured() || !voiceInstalled()) return jsonError(503, "La voix n'est pas installée sur ce serveur");
  let voice;
  try {
    voice = await voiceAudio(key, speak);
  } catch (error) {
    console.error("Voix :", error instanceof Error ? error.message : "erreur");
    return jsonError(500, "La voix n'a pas pu être préparée");
  }
  if (!voice) return jsonError(404, "Ce chapitre a expiré. Recharge la page.");
  const headers = { "Cache-Control": "private, max-age=86400" };
  if (params.get("reperes")) return NextResponse.json({ marks: voice.marks }, { headers });
  const size = voice.mp3.length;
  const range = byteRange(request.headers.get("range"), size);
  if (range === "invalid") return new NextResponse(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  const body = new Uint8Array(range ? voice.mp3.subarray(range.start, range.end + 1) : voice.mp3);
  return new NextResponse(body, {
    status: range ? 206 : 200,
    headers: { ...headers, "Content-Type": "audio/mpeg", "Accept-Ranges": "bytes", "Content-Length": String(body.length), ...(range ? { "Content-Range": `bytes ${range.start}-${range.end}/${size}` } : {}) },
  });
}
