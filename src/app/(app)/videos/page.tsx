import Link from "next/link";
import { Check, Info, LayoutGrid, Plus, Search, Video } from "lucide-react";
import { YouTubeEmbed } from "@/components/sections/video/YouTubeEmbed";
import { Card, Empty, PageTitle } from "@/components/ui/Card";
import { TZ } from "@/lib/time";
import { OFFICIAL_CHANNELS, channelByKey, isVideoId, officialVideos, type ChannelKey, type OfficialVideo } from "@/lib/video/youtube";

export const metadata = { title: "Vidéos" };

type Search = Promise<Record<string, string | string[] | undefined>>;

const MAX_MULTI = 4;
const dateFmt = new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, day: "numeric", month: "short", year: "numeric" });

function one(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

type State = { chaine?: ChannelKey; q?: string; multi: boolean; selected: string[] };

function href(s: State, patch: Partial<State> = {}): string {
  const n = { ...s, ...patch };
  const p = new URLSearchParams();
  if (n.chaine) p.set("chaine", n.chaine);
  if (n.q) p.set("q", n.q);
  if (n.multi) p.set("multi", "1");
  if (n.multi && n.selected.length) p.set("v", n.selected.join(","));
  const qs = p.toString();
  return qs ? `/videos?${qs}` : "/videos";
}

function Pill({ to, active, children }: { to: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={to}
      aria-current={active ? "page" : undefined}
      className={`pressable inline-flex flex-none items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-[14px] font-semibold ${active ? "text-white" : "glass-clear text-fg2"}`}
      style={active ? { background: "var(--tone)", boxShadow: "0 6px 18px -6px var(--tone)" } : undefined}
    >
      {children}
    </Link>
  );
}

function caption(v: OfficialVideo): string {
  return `${v.channelLabel} · ${dateFmt.format(Date.parse(v.published))}`;
}

export default async function VideosPage({ searchParams }: { searchParams: Search }) {
  const params = await searchParams;
  const channel = channelByKey(one(params.chaine));
  const q = one(params.q)?.trim().slice(0, 80) || undefined;
  const multi = one(params.multi) === "1";

  // Toutes les vidéos officielles connues : sert à valider la sélection de la multivue.
  const all = await officialVideos({ limit: 200 });
  const byId = new Map(all.map((v) => [v.id, v]));
  const selected = [...new Set((one(params.v) ?? "").split(",").filter((id) => isVideoId(id) && byId.has(id)))].slice(0, MAX_MULTI);
  const state: State = { chaine: channel?.key, q, multi, selected };

  const videos = await officialVideos({ channels: channel ? [channel.key] : undefined, query: q, limit: 48 });

  return (
    <div data-tone="psg">
      <PageTitle title="Vidéos officielles" subtitle="Résumés, conférences de presse et temps forts publiés par le club, la ligue, l'UEFA et les diffuseurs sur leurs chaînes officielles." tone="psg">
        <Pill to={href(state, { multi: !multi, selected: [] })} active={multi}>
          <LayoutGrid size={15} aria-hidden /> Multivue
        </Pill>
      </PageTitle>

      <p className="mb-4 flex items-start gap-2 px-1 text-[13.5px] text-fg2">
        <Info size={16} className="mt-0.5 flex-none" style={{ color: "var(--tone)" }} aria-hidden />
        Les matchs en direct ne sont pas intégrables : ils restent chez les diffuseurs officiels.
      </p>

      <nav aria-label="Chaînes officielles" className="scroll-x no-scrollbar -mx-3 mb-3 flex gap-2 px-3 py-1 md:mx-0 md:px-0">
        <Pill to={href(state, { chaine: undefined })} active={!channel}>Toutes</Pill>
        {OFFICIAL_CHANNELS.map((c) => (
          <Pill key={c.key} to={href(state, { chaine: c.key })} active={channel?.key === c.key}>{c.label}</Pill>
        ))}
      </nav>

      <form action="/videos" method="get" role="search" className="glass-clear mb-5 flex items-center gap-2 rounded-full px-4 py-2">
        <Search size={16} className="flex-none text-fg3" aria-hidden />
        {channel ? <input type="hidden" name="chaine" value={channel.key} /> : null}
        {multi ? <input type="hidden" name="multi" value="1" /> : null}
        {multi && selected.length ? <input type="hidden" name="v" value={selected.join(",")} /> : null}
        <label htmlFor="video-q" className="sr-only">Rechercher une vidéo</label>
        <input id="video-q" name="q" type="search" defaultValue={q} placeholder="Rechercher : résumé, conférence, Dembélé…" className="min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-fg3" />
      </form>

      {multi ? (
        <Card className="mb-5 p-4" label="Multivue">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="title text-[15px]">Multivue · {selected.length}/{MAX_MULTI}</h2>
            {selected.length ? <Link href={href(state, { selected: [] })} className="pressable text-[13px] font-semibold text-fg2 underline underline-offset-2">Tout retirer</Link> : null}
          </div>
          {selected.length >= 2 ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {selected.map((id) => {
                const v = byId.get(id)!;
                return (
                  <div key={id} className="min-w-0">
                    <div className="overflow-hidden rounded-[var(--radius-sm)]">
                      <YouTubeEmbed videoId={id} title={v.title} caption={caption(v)} />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2 px-0.5">
                      <span className="min-w-0 break-words text-[12.5px] text-fg3">{caption(v)}</span>
                      <Link href={href(state, { selected: selected.filter((s) => s !== id) })} className="pressable flex-none text-[12.5px] font-semibold text-fg2 underline underline-offset-2">Retirer</Link>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-[13.5px] text-fg2">Choisissez de 2 à 4 vidéos ci-dessous (bouton « Ajouter ») : chacune aura son propre lecteur, à lancer et régler indépendamment.{selected.length === 1 ? " Encore une à choisir." : ""}</p>
          )}
        </Card>
      ) : null}

      {videos.length === 0 ? (
        <Card className="p-2">
          <Empty icon={<Video size={26} />} title={q || channel ? "Aucune vidéo trouvée" : "Vidéos indisponibles"}>
            {q || channel ? "Essayez une autre recherche ou une autre chaîne." : "Les chaînes officielles ne répondent pas pour le moment. Réessayez dans quelques minutes."}
          </Empty>
        </Card>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {videos.map((v) => {
            const isSel = selected.includes(v.id);
            const full = selected.length >= MAX_MULTI && !isSel;
            return (
              <li key={v.id} className="glass min-w-0 overflow-hidden p-0">
                <YouTubeEmbed videoId={v.id} title={v.title} />
                <div className="flex items-start justify-between gap-2 px-3.5 py-3">
                  <div className="min-w-0">
                    <h3 className="text-[14px] font-semibold leading-snug">{v.title}</h3>
                    <p className="mt-0.5 text-[12px] text-fg3">
                      <time dateTime={v.published}>{caption(v)}</time>
                    </p>
                  </div>
                  {multi ? (
                    full ? (
                      <span className="flex-none rounded-full px-3 py-1.5 text-[12.5px] font-semibold text-fg3" title="4 vidéos maximum">Complet</span>
                    ) : (
                      <Link
                        href={href(state, { selected: isSel ? selected.filter((s) => s !== v.id) : [...selected, v.id] })}
                        aria-pressed={isSel}
                        className={`pressable inline-flex flex-none items-center gap-1 rounded-full px-3 py-1.5 text-[12.5px] font-semibold ${isSel ? "text-white" : "glass-clear text-fg2"}`}
                        style={isSel ? { background: "var(--tone)" } : undefined}
                      >
                        {isSel ? <Check size={13} aria-hidden /> : <Plus size={13} aria-hidden />} {isSel ? "Choisie" : "Ajouter"}
                      </Link>
                    )
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <p className="mt-6 px-1 text-[12px] text-fg3">
        Vidéos lues depuis les flux publics des chaînes YouTube officielles (mis à jour toutes les 30 minutes), sans téléchargement ni copie. Lecture dans le lecteur YouTube, en mode confidentialité renforcée.
      </p>
    </div>
  );
}
