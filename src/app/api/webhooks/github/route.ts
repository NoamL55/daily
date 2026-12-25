import { after, NextResponse } from "next/server";
import { jsonError } from "@/lib/auth/guard";
import { clientIp, rateLimit } from "@/lib/auth/ratelimit";
import { signatureValid } from "@/lib/github-signal";
import { readBox } from "@/lib/mailbox/box";
import { poke } from "@/lib/notifications/loop";
import { noteRepoSync, reportPublication } from "@/lib/notifications/scheduler";
import { publicOrigin } from "@/lib/public-origin";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** GitHub prévient DAILY qu'un fichier vient d'arriver dans le dépôt privé : lecture immédiate et état réécrit aussitôt. */
export async function POST(request: Request) {
  if (!rateLimit(`signal:${clientIp(request.headers)}`, 120, 10 * 60_000).allowed) return jsonError(429, "Trop de requêtes");
  const body = await request.text();
  if (body.length > 2_000_000 || !signatureValid(body, request.headers.get("x-hub-signature-256"))) return jsonError(401, "Signature invalide");
  const event = request.headers.get("x-github-event");
  if (event === "ping") return NextResponse.json({ ok: true, recu: "ping" });
  if (event === "issue_comment") {
    after(async () => {
      if (await readBox(publicOrigin()).catch(() => 0)) await poke();
    });
    return NextResponse.json({ ok: true, lecture: true }, { status: 202 });
  }
  const push = JSON.parse(body) as { ref?: string; repository?: { full_name?: string }; commits?: Array<{ added?: string[]; modified?: string[]; removed?: string[] }> };
  const branch = process.env.DAILY_GITHUB_BRANCH || "main";
  if (event !== "push" || push.repository?.full_name !== process.env.DAILY_GITHUB_REPO || push.ref !== `refs/heads/${branch}`) return NextResponse.json({ ok: true, ignore: true }, { status: 202 });
  const paths = (push.commits ?? []).flatMap((c) => [...(c.added ?? []), ...(c.modified ?? []), ...(c.removed ?? [])]);
  // L'écriture de l'état et du contexte par DAILY déclenche aussi un signal : l'ignorer évite une boucle.
  if (!paths.some((p) => /^data\/(briefings|updates)\//.test(p))) return NextResponse.json({ ok: true, ignore: true }, { status: 202 });
  after(async () => {
    getStore().refresh?.();
    const now = new Date();
    await noteRepoSync(now, "signal", publicOrigin()).catch(() => {});
    await reportPublication(now).catch(() => {});
    await poke();
  });
  return NextResponse.json({ ok: true, lecture: true }, { status: 202 });
}
