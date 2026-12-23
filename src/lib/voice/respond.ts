import { NextResponse } from "next/server";
import { byteRange } from "./range";

/** Réponse son avec lecture partielle, exigée par Safari. */
export function soundResponse(request: Request, data: Buffer, type: string): NextResponse {
  const headers = { "Cache-Control": "private, max-age=86400" };
  const size = data.length;
  const range = byteRange(request.headers.get("range"), size);
  if (range === "invalid") return new NextResponse(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  const body = new Uint8Array(range ? data.subarray(range.start, range.end + 1) : data);
  return new NextResponse(body, {
    status: range ? 206 : 200,
    headers: { ...headers, "Content-Type": type, "Accept-Ranges": "bytes", "Content-Length": String(body.length), ...(range ? { "Content-Range": `bytes ${range.start}-${range.end}/${size}` } : {}) },
  });
}
