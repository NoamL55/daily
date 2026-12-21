import { readJsonBody } from "@/lib/auth/guard";
import { setGlobalWeighting } from "@/lib/grades/repo";
import { ownerOnly, respond } from "@/lib/school/api";

export const dynamic = "force-dynamic";

/** Pondération par défaut : { weighting: { mode: "cc-exam", ccPercent } | { mode: "equal" } | { mode: "custom", percents } }. */
export async function PUT(request: Request) {
  const denied = await ownerOnly(request, "write");
  if (denied) return denied;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  return respond(() => setGlobalWeighting(body.data));
}
