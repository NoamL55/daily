import "server-only";
import { jwtVerify, SignJWT } from "jose";

/**
 * Clients admis : ChatGPT seulement. Le code d'autorisation part soit vers une adresse de rappel de chatgpt.com
 * (https://developers.openai.com/plugins/build/auth), soit vers l'ordinateur du propriétaire, où l'application de bureau
 * écoute sur un port choisi au hasard (RFC 8252). Il n'est jamais envoyé à un autre site.
 */
const CHATGPT = "https://chatgpt.com";

/** Rappel de l'application de bureau : boucle locale, chemin fixe, suivi ou non de l'identifiant du serveur. */
export const isDesktopRedirect = (uri: string) => /^http:\/\/(127\.0\.0\.1|localhost):[1-9]\d{0,4}\/callback(\/[A-Za-z0-9_-]{1,64})?$/.test(uri) && URL.canParse(uri);

/** Adresse de rappel admise. */
export function redirectAllowed(uri: string): boolean {
  if (!URL.canParse(uri)) return false;
  if (uri === `${CHATGPT}/connector_platform_oauth_redirect` || new RegExp(`^${CHATGPT}/connector/oauth/[A-Za-z0-9_-]{1,120}$`).test(uri)) return true;
  return isDesktopRedirect(uri);
}

/** Fiche de l'application de bureau, publiée par OpenAI : elle n'annonce que des rappels locaux. */
const isDesktopDocument = (id: string) => new RegExp(`^${CHATGPT}/oauth/codex/([A-Za-z0-9_-]{1,64}/)?client\\.json$`).test(id);

/** Fiche client publiée par ChatGPT (CIMD) : son adresse suffit à l'identifier, les rappels admis étant fixes. */
const isChatgptDocument = (id: string) => new RegExp(`^${CHATGPT}/oauth/([A-Za-z0-9_-]{1,120}/)?client\\.json$`).test(id);

const key = () => {
  const secret = process.env.DAILY_SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("DAILY_SESSION_SECRET manquant");
  return new TextEncoder().encode(`oauth-client:${secret}`);
};

/** Enregistrement dynamique (DCR) sans stockage : l'identifiant est signé et porte ses adresses de rappel. */
export async function registerClient(redirectUris: unknown): Promise<string | null> {
  if (!Array.isArray(redirectUris) || !redirectUris.length || redirectUris.length > 5 || !redirectUris.every((u) => typeof u === "string" && redirectAllowed(u))) return null;
  return new SignJWT({ r: redirectUris }).setProtectedHeader({ alg: "HS256" }).setIssuer("daily-client").setIssuedAt().sign(key());
}

export async function clientAllows(clientId: string, redirectUri: string): Promise<boolean> {
  if (!redirectAllowed(redirectUri)) return false;
  if (isDesktopDocument(clientId)) return isDesktopRedirect(redirectUri);
  if (isChatgptDocument(clientId)) return redirectUri.startsWith(`${CHATGPT}/`);
  try {
    const { payload } = await jwtVerify(clientId, key(), { issuer: "daily-client", algorithms: ["HS256"] });
    return Array.isArray(payload.r) && payload.r.includes(redirectUri);
  } catch {
    return false;
  }
}
