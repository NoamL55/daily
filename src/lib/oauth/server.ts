import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { db } from "@/lib/db/client";
import { clientAllows, isDesktopRedirect } from "./clients";

/**
 * Autorisation du connecteur ChatGPT : OAuth 2.1, code + PKCE S256, un seul propriétaire.
 * Deux accès au plus, indépendants : un pour ChatGPT dans le cloud, un pour l'application de l'ordinateur.
 * Seules les empreintes des codes et des jetons sont gardées : lire la base ne donne aucun accès.
 */
export const SCOPES = {
  "briefing:read": "Lire l'état des éditions et la liste des sujets déjà présentés",
  "briefing:publish": "Publier et compléter une édition",
  "profile:read": "Lire ta mémoire personnelle : goûts, projets, appareils, avis sur les innovations, titres des favoris",
  "profile:suggest": "Proposer des ajouts à ta mémoire, que toi seul peux confirmer",
} as const;
export type Scope = keyof typeof SCOPES;
/** Origine d'un accès. */
export const KINDS = { cloud: "ChatGPT dans le cloud", bureau: "Application sur l'ordinateur" } as const;
export type GrantKind = keyof typeof KINDS;
export const ACCESS_SECONDS = 3600;
const REFRESH_DAYS = 90;
const CODE_SECONDS = 300;
/** Un jeton de renouvellement remplacé reste accepté ce temps-là : deux demandes simultanées ne coupent pas l'accès. */
const GRACE_MS = 10 * 60_000;

const hash = (v: string) => createHash("sha256").update(v).digest("hex");
const secret = () => randomBytes(32).toString("base64url");
const later = (seconds: number, now: Date) => new Date(now.getTime() + seconds * 1000).toISOString();

export const resourceUrl = (origin: string) => `${origin}/mcp`;

export type AuthorizeRequest = { clientId: string; redirectUri: string; state: string | null; challenge: string; scopes: Scope[] };
export type AuthorizeCheck = { ok: true; request: AuthorizeRequest } | { ok: false; error: string };

/** Vérifie une demande d'autorisation. En cas de refus, rien n'est renvoyé vers l'adresse demandée : elle n'est pas de confiance. */
export async function checkAuthorize(params: Record<string, string | undefined>, origin: string): Promise<AuthorizeCheck> {
  const { client_id: clientId, redirect_uri: redirectUri, code_challenge: challenge } = params;
  if (!clientId || !redirectUri || clientId.length > 2000 || !(await clientAllows(clientId, redirectUri))) return { ok: false, error: "Cette demande ne vient pas de ChatGPT." };
  if (params.response_type !== "code") return { ok: false, error: "Type de demande non pris en charge." };
  if (!challenge || !/^[A-Za-z0-9_-]{43}$/.test(challenge) || params.code_challenge_method !== "S256") return { ok: false, error: "Protection PKCE absente ou invalide." };
  if (params.resource && !sameResource(params.resource, origin)) return { ok: false, error: "Cette demande vise un autre service." };
  const asked = (params.scope ?? "").split(/\s+/).filter((s): s is Scope => s in SCOPES);
  return { ok: true, request: { clientId, redirectUri, state: params.state ?? null, challenge, scopes: asked.length ? [...new Set(asked)] : (Object.keys(SCOPES) as Scope[]) } };
}

const sameResource = (value: string, origin: string) => [resourceUrl(origin), origin, `${origin}/`].includes(value);

/** Adresse de retour vers ChatGPT. `iss` est exigé par OpenAI dans toutes les réponses, refus compris (RFC 9207). */
export function returnUrl(request: AuthorizeRequest, origin: string, answer: { code: string } | { error: string }): string {
  const url = new URL(request.redirectUri);
  for (const [k, v] of Object.entries(answer)) url.searchParams.set(k, v);
  if (request.state !== null) url.searchParams.set("state", request.state);
  url.searchParams.set("iss", origin);
  return url.toString();
}

/** Après l'accord explicite du propriétaire : un code à usage unique, valable cinq minutes. */
export async function issueCode(request: AuthorizeRequest, now = new Date()): Promise<string> {
  const d = await db();
  const [grant, code] = [randomUUID(), secret()];
  await d.query(`INSERT INTO oauth_grants (id, client_id, scope, created_at, kind) VALUES ($1, $2, $3, $4, $5)`, [grant, request.clientId, request.scopes.join(" "), now.toISOString(), isDesktopRedirect(request.redirectUri) ? "bureau" : "cloud"]);
  await d.query(`INSERT INTO oauth_codes (hash, grant_id, redirect_uri, challenge, expires_at) VALUES ($1, $2, $3, $4, $5)`, [hash(code), grant, request.redirectUri, request.challenge, later(CODE_SECONDS, now)]);
  return code;
}

export type TokenAnswer = { ok: true; body: { access_token: string; token_type: "Bearer"; expires_in: number; refresh_token: string; scope: string } } | { ok: false; error: "invalid_grant" | "invalid_request" | "unsupported_grant_type" | "invalid_target" };

async function issueTokens(grant: string, scope: string, parent: string | null, now: Date): Promise<TokenAnswer> {
  const [access, refresh] = [secret(), secret()];
  await (await db()).query(`INSERT INTO oauth_tokens (hash, grant_id, kind, parent, expires_at, created_at) VALUES ($1, $3, 'access', $4, $5, $7), ($2, $3, 'refresh', $4, $6, $7)`, [
    hash(access), hash(refresh), grant, parent, later(ACCESS_SECONDS, now), later(REFRESH_DAYS * 86400, now), now.toISOString(),
  ]);
  return { ok: true, body: { access_token: access, token_type: "Bearer", expires_in: ACCESS_SECONDS, refresh_token: refresh, scope } };
}

export async function revokeGrant(id: string): Promise<void> {
  const d = await db();
  await d.query(`UPDATE oauth_grants SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL`, [id]);
  await d.query(`DELETE FROM oauth_tokens WHERE grant_id = $1`, [id]);
}

export async function revokeAll(kind?: GrantKind): Promise<number> {
  const rows = await (await db()).query(`SELECT id FROM oauth_grants WHERE revoked_at IS NULL AND ($1::text IS NULL OR kind = $1)`, [kind ?? null]);
  for (const r of rows) await revokeGrant(String(r.id));
  return rows.length;
}

/** Échange d'un code, ou renouvellement. */
export async function exchange(form: Record<string, string | undefined>, origin: string, now = new Date()): Promise<TokenAnswer> {
  if (form.resource && !sameResource(form.resource, origin)) return { ok: false, error: "invalid_target" };
  const d = await db();
  if (form.grant_type === "authorization_code") {
    if (!form.code || !form.code_verifier || !form.redirect_uri || !form.client_id) return { ok: false, error: "invalid_request" };
    // Le code est consommé avant tout contrôle : deux échanges simultanés ne peuvent pas réussir tous les deux.
    const [row] = await d.query(`UPDATE oauth_codes SET used_at = $2 WHERE hash = $1 AND used_at IS NULL RETURNING grant_id, redirect_uri, challenge, expires_at`, [hash(form.code), now.toISOString()]);
    if (!row) {
      // Code rejoué : l'accès qu'il a ouvert est coupé.
      const [reused] = await d.query(`SELECT grant_id FROM oauth_codes WHERE hash = $1`, [hash(form.code)]);
      if (reused) await revokeGrant(String(reused.grant_id));
      return { ok: false, error: "invalid_grant" };
    }
    const [grant] = await d.query(`SELECT client_id, scope, kind FROM oauth_grants WHERE id = $1 AND revoked_at IS NULL`, [row.grant_id]);
    const challenge = createHash("sha256").update(form.code_verifier).digest("base64url");
    if (!grant || grant.client_id !== form.client_id || row.redirect_uri !== form.redirect_uri || row.challenge !== challenge || new Date(row.expires_at as string) < now) return { ok: false, error: "invalid_grant" };
    // Une nouvelle connexion remplace la précédente de même origine : brancher le cloud ne coupe pas la tâche de l'ordinateur.
    const old = await d.query(`SELECT id FROM oauth_grants WHERE revoked_at IS NULL AND id <> $1 AND kind = $2`, [row.grant_id, grant.kind]);
    for (const g of old) await revokeGrant(String(g.id));
    return issueTokens(String(row.grant_id), String(grant.scope), null, now);
  }
  if (form.grant_type === "refresh_token") {
    if (!form.refresh_token) return { ok: false, error: "invalid_request" };
    const used = hash(form.refresh_token);
    const [row] = await d.query(
      `SELECT t.grant_id, t.expires_at, t.retired_at, g.scope, g.client_id FROM oauth_tokens t JOIN oauth_grants g ON g.id = t.grant_id WHERE t.hash = $1 AND t.kind = 'refresh' AND g.revoked_at IS NULL`,
      [used],
    );
    if (!row || new Date(row.expires_at as string) < now || (form.client_id && form.client_id !== row.client_id)) return { ok: false, error: "invalid_grant" };
    if (row.retired_at && now.getTime() - new Date(row.retired_at as string).getTime() > GRACE_MS) {
      // Ancien jeton rejoué après l'usage de son remplaçant : signe d'une copie, tout l'accès est coupé.
      await revokeGrant(String(row.grant_id));
      return { ok: false, error: "invalid_grant" };
    }
    await d.query(`DELETE FROM oauth_tokens WHERE expires_at < $1`, [now.toISOString()]);
    // L'ancien jeton n'est retiré qu'une fois le nouveau utilisé : une réponse perdue en route ne coupe pas la tâche de 8 h.
    await retireParent(used, now);
    return issueTokens(String(row.grant_id), String(row.scope), used, now);
  }
  return { ok: false, error: "unsupported_grant_type" };
}

/** Le jeton `used` vient de servir : celui qu'il remplaçait n'a plus lieu d'être. */
async function retireParent(used: string, now: Date) {
  await (await db()).query(`UPDATE oauth_tokens SET retired_at = $2 WHERE hash = (SELECT parent FROM oauth_tokens WHERE hash = $1) AND retired_at IS NULL`, [used, now.toISOString()]);
}

export type Access = { grant: string; kind: GrantKind; scopes: Scope[] };

export async function verifyAccess(token: string, now = new Date()): Promise<Access | null> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const h = hash(token);
  const d = await db();
  const [row] = await d.query(`SELECT t.grant_id, t.expires_at, g.scope, g.kind FROM oauth_tokens t JOIN oauth_grants g ON g.id = t.grant_id WHERE t.hash = $1 AND t.kind = 'access' AND g.revoked_at IS NULL`, [h]);
  if (!row || new Date(row.expires_at as string) < now) return null;
  await d.query(`UPDATE oauth_grants SET last_used_at = $2 WHERE id = $1`, [row.grant_id, now.toISOString()]);
  await retireParent(h, now);
  return { grant: String(row.grant_id), kind: row.kind === "cloud" ? "cloud" : "bureau", scopes: String(row.scope).split(" ") as Scope[] };
}

export type Connection = { kind: GrantKind; since: string; lastUsedAt: string | null; canPublish: boolean; canReadProfile: boolean };

/** Connexions actives, pour l'administration : une par origine au plus. */
export async function connections(): Promise<Connection[]> {
  const rows = await (await db()).query(`SELECT DISTINCT ON (g.kind) g.kind, g.created_at, g.last_used_at, g.scope FROM oauth_grants g WHERE g.revoked_at IS NULL AND EXISTS (SELECT 1 FROM oauth_tokens t WHERE t.grant_id = g.id AND t.expires_at > now()) ORDER BY g.kind DESC, g.created_at DESC`);
  return rows.map((r) => ({
    kind: r.kind === "cloud" ? "cloud" : "bureau", since: new Date(r.created_at as string).toISOString(), lastUsedAt: r.last_used_at ? new Date(r.last_used_at as string).toISOString() : null,
    canPublish: String(r.scope).includes("briefing:publish"), canReadProfile: String(r.scope).includes("profile:read"),
  }));
}

export function serverMetadata(origin: string) {
  return {
    issuer: origin,
    authorization_endpoint: `${origin}/oauth/authorize`,
    token_endpoint: `${origin}/oauth/token`,
    registration_endpoint: `${origin}/oauth/register`,
    client_id_metadata_document_supported: true,
    authorization_response_iss_parameter_supported: true,
    token_endpoint_auth_methods_supported: ["none"],
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    scopes_supported: Object.keys(SCOPES),
  };
}

export const resourceMetadata = (origin: string) => ({ resource: resourceUrl(origin), authorization_servers: [origin], scopes_supported: Object.keys(SCOPES), bearer_methods_supported: ["header"], resource_name: "DAILY" });
