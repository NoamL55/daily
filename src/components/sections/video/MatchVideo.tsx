import { ExternalLink, Film, Tv } from "lucide-react";
import { Chip } from "@/components/ui/Card";
import type { Match } from "@/lib/football";
import { competitionKey, competitionLabel, defaultCountry, type CountryCode } from "@/lib/video/broadcasters";
import { authorizedStream, externalBroadcaster, youtubeOfficial, type VideoSource } from "@/lib/video/providers";
import { TZ } from "@/lib/time";
import { BroadcastDelay } from "./BroadcastDelay";
import { StreamPlayer } from "./StreamPlayer";
import { YouTubeEmbed } from "./YouTubeEmbed";

const COUNTRY_LABEL: Record<CountryCode, string> = { FR: "en France", GB: "au Royaume-Uni", ES: "en Espagne", US: "aux États-Unis" };
const dateFmt = new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, day: "numeric", month: "long", year: "numeric" });
const shortFmt = new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function day(iso: string): string {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? iso : dateFmt.format(t);
}

function host(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

async function safe(p: Promise<VideoSource[]>): Promise<VideoSource[]> {
  try {
    return await p;
  } catch {
    return [];
  }
}

/**
 * Bloc vidéo d'un match : uniquement des sources officielles et légales.
 * (a) flux autorisés déclarés par le propriétaire ; (b) sinon, les diffuseurs officiels du pays ;
 * (c) résumés et vidéos officielles liées ; (d) réglage du décalage de diffusion.
 */
export async function MatchVideo({ match }: { match: Match }) {
  const country = defaultCountry();
  const [streams, external, youtube] = await Promise.all([safe(authorizedStream.resolve(match)), safe(externalBroadcaster.resolve(match, { country })), safe(youtubeOfficial.resolve(match))]);
  const playable = streams.filter((s): s is Extract<VideoSource, { kind: "hls" | "dash" }> => s.kind === "hls" || s.kind === "dash");
  const offers = external.filter((s): s is Extract<VideoSource, { kind: "external" }> => s.kind === "external");
  const videos = youtube.filter((s): s is Extract<VideoSource, { kind: "youtube" }> => s.kind === "youtube");
  const key = competitionKey(match.competition.name);
  const finished = match.status === "finished";

  return (
    <div className="flex flex-col gap-4" data-tone="psg">
      {playable.length > 0 ? (
        <section aria-label="Flux autorisés" className="flex flex-col gap-4">
          {playable.map((s) => (
            <StreamPlayer key={s.id} src={s.url} kind={s.kind} label={s.label} rights={s.rights} />
          ))}
        </section>
      ) : (
        <section aria-labelledby="watch-title" className="well px-4 py-4">
          <h3 id="watch-title" className="title flex items-center gap-2 text-[15px]">
            <Tv size={16} style={{ color: "var(--tone)" }} aria-hidden /> {finished ? "Revoir le match" : "Regarder le match"}
          </h3>
          <p className="mt-1 text-[13px] text-fg3">
            Les matchs en direct ne sont pas intégrables : ils restent chez les diffuseurs officiels{key ? ` (${competitionLabel(key)} ${COUNTRY_LABEL[country]})` : ""}.
            {finished ? " Rediffusion et replays selon l'offre du diffuseur." : ""}
          </p>
          {offers.length > 0 ? (
            <ul className="mt-3 flex flex-col gap-3">
              {offers.map(({ broadcaster: b }) => (
                <li key={b.name} className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{b.name}</span>
                      {b.subscription ? <Chip>Abonnement requis</Chip> : <Chip color="#22a06b">Gratuit</Chip>}
                    </div>
                    {b.offer ? <div className="mt-0.5 text-[12.5px] text-fg2">{b.offer}</div> : null}
                    {b.alsoVia?.length ? <div className="mt-0.5 text-[12px] text-fg3">Aussi via {b.alsoVia.join(", ")}</div> : null}
                    <div className="mt-0.5 text-[11.5px] text-fg3">
                      Source : <a href={b.source} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{host(b.source)}</a> · vérifié le {day(b.verifiedOn)}
                    </div>
                  </div>
                  <a href={b.url} target="_blank" rel="noopener noreferrer" className="pressable inline-flex flex-none items-center gap-1.5 rounded-full px-4 py-2 text-[13.5px] font-semibold text-white" style={{ background: "var(--tone)" }}>
                    Regarder sur {b.name} <ExternalLink size={14} aria-hidden />
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-[13.5px] text-fg2">Aucun diffuseur officiel connu pour cette compétition {COUNTRY_LABEL[country]}. Consultez le site de la compétition.</p>
          )}
        </section>
      )}

      <section aria-labelledby="highlights-title">
        <h3 id="highlights-title" className="title mb-2 flex items-center gap-2 px-1 text-[15px]">
          <Film size={16} style={{ color: "var(--tone)" }} aria-hidden /> Vidéos officielles
        </h3>
        {videos.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {videos.map((v) => (
              <article key={v.id} className="min-w-0">
                <div className="overflow-hidden rounded-[var(--radius-sm)]">
                  <YouTubeEmbed videoId={v.id} title={v.title} />
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 px-0.5">
                  {v.relation === "summary" ? <Chip solid>Résumé du match</Chip> : <Chip>Vidéo officielle liée</Chip>}
                  <span className="text-[12px] text-fg3">{v.channelLabel} · {shortFmt.format(Date.parse(v.published))}</span>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p className="px-1 text-[13.5px] text-fg3">
            {finished ? "Aucun résumé officiel publié pour l'instant sur les chaînes du club, de la ligue ou des diffuseurs." : "Les résumés officiels apparaîtront ici après le match."}
          </p>
        )}
      </section>

      <BroadcastDelay />
    </div>
  );
}
