import "server-only";
import type { Match } from "@/lib/football/types";
import { broadcastersFor, defaultCountry, type Broadcaster, type CountryCode } from "./broadcasters";
import { matchHighlights, type MatchVideoItem } from "./youtube";

/**
 * Sources vidéo interchangeables. DAILY ne lit QUE de la vidéo officielle et légale :
 * - YouTube officiel : vidéos publiées par les clubs, ligues et diffuseurs sur leurs propres chaînes ;
 * - diffuseur externe : un simple lien vers l'offre officielle (le direct reste chez le diffuseur) ;
 * - flux autorisé : un flux HLS/DASH déclaré par le propriétaire de DAILY, qui en détient les droits.
 * Aucun contournement de DRM, de géoblocage ou d'abonnement n'est jamais tenté.
 */

export type VideoKind = "youtube" | "hls" | "dash" | "external";

export type VideoSource =
  | ({ kind: "youtube" } & MatchVideoItem)
  | { kind: "hls" | "dash"; id: string; label: string; url: string; rights: string }
  | { kind: "external"; broadcaster: Broadcaster; country: CountryCode };

export type ResolveContext = { country?: CountryCode };

export interface VideoProvider {
  readonly id: string;
  readonly label: string;
  readonly kind: VideoKind;
  resolve(match: Match, ctx?: ResolveContext): Promise<VideoSource[]>;
}

export const youtubeOfficial: VideoProvider = {
  id: "youtube-official",
  label: "Chaînes YouTube officielles",
  kind: "youtube",
  async resolve(match) {
    try {
      return (await matchHighlights(match)).map((v) => ({ kind: "youtube" as const, ...v }));
    } catch {
      return [];
    }
  },
};

export const externalBroadcaster: VideoProvider = {
  id: "external-broadcaster",
  label: "Diffuseurs officiels",
  kind: "external",
  async resolve(match, ctx) {
    const country = ctx?.country ?? defaultCountry();
    return broadcastersFor(match, country).map((broadcaster) => ({ kind: "external" as const, broadcaster, country }));
  },
};

/**
 * Flux autorisés, déclarés dans la variable d'environnement `DAILY_AUTHORIZED_STREAMS` (JSON) :
 *
 *   [{ "id": "club-tv", "label": "Ma chaîne", "url": "https://exemple.fr/live/index.m3u8",
 *      "rights": "Contrat de diffusion n° … signé avec …", "matchId": "facultatif" }]
 *
 * NE DOIVENT Y FIGURER QUE des flux pour lesquels le propriétaire de DAILY détient les droits
 * de diffusion (ou une autorisation écrite de l'ayant droit), décrite dans `rights`.
 * Contraintes vérifiées : URL en https, fichier .m3u8 (HLS) ou .mpd (DASH), `rights` renseigné.
 * Toute entrée invalide est ignorée. Vide par défaut.
 */
export type AuthorizedStream = { id: string; label: string; url: string; rights: string; kind: "hls" | "dash"; matchId?: string };

export function authorizedStreams(raw = process.env.DAILY_AUTHORIZED_STREAMS): AuthorizedStream[] {
  if (!raw?.trim()) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  const out: AuthorizedStream[] = [];
  for (const item of data.slice(0, 20)) {
    if (!item || typeof item !== "object") continue;
    const { id, label, url, rights, matchId } = item as Record<string, unknown>;
    if (typeof id !== "string" || typeof label !== "string" || typeof url !== "string" || typeof rights !== "string") continue;
    if (!id.trim() || !label.trim() || rights.trim().length < 5) continue;
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      continue;
    }
    if (parsed.protocol !== "https:" || parsed.username || parsed.password) continue;
    const path = parsed.pathname.toLowerCase();
    const kind = path.endsWith(".m3u8") ? "hls" : path.endsWith(".mpd") ? "dash" : null;
    if (!kind) continue;
    out.push({ id: id.trim(), label: label.trim(), url: parsed.toString(), rights: rights.trim(), kind, matchId: typeof matchId === "string" && matchId ? matchId : undefined });
  }
  return out;
}

export const authorizedStream: VideoProvider = {
  id: "authorized-stream",
  label: "Flux autorisés",
  kind: "hls",
  async resolve(match) {
    return authorizedStreams()
      .filter((s) => !s.matchId || s.matchId === match.id)
      .map((s) => ({ kind: s.kind, id: s.id, label: s.label, url: s.url, rights: s.rights }));
  },
};

/** Ordre de priorité : flux autorisés, puis diffuseurs officiels, puis vidéos YouTube officielles. */
export const VIDEO_PROVIDERS: readonly VideoProvider[] = [authorizedStream, externalBroadcaster, youtubeOfficial];
