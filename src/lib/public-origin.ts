import "server-only";

/**
 * Adresse publique du site. En production elle vient de Vercel, jamais de la requête : un en-tête Host falsifié
 * ne peut ni détourner une autorisation, ni envoyer une session de contrôle ailleurs.
 */
export function publicOrigin(request?: Request): string {
  const fixed = process.env.DAILY_PUBLIC_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "");
  if (fixed) return new URL(fixed).origin;
  if (process.env.VERCEL) throw new Error("Adresse publique inconnue : définir DAILY_PUBLIC_URL");
  // Poste local et tests : `next start` écoute sur PORT.
  const host = request?.headers.get("host");
  return host && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ? `http://${host}` : `http://localhost:${process.env.PORT || 3000}`;
}
