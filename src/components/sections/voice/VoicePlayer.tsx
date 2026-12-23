"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Headphones, Images, LoaderCircle, Maximize2, Minimize2, Pause, Play, RotateCcw, RotateCw, ScrollText, SkipBack, SkipForward } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Photo } from "@/components/ui/Photo";
import { useRecords } from "@/lib/records-client";
import type { VoiceCue } from "@/lib/voice/script";
import { cueAt, sentenceAt } from "@/lib/voice/sync";

type Mark = { start: number; end: number };
type Track = { id: string; title: string; sentences: string[]; key: string; cues?: VoiceCue[]; src?: string; marks?: Mark[] };
type View = "images" | "texte" | "audio";
const SPEEDS = [0.9, 1, 1.15, 1.3, 1.5];
const VIEWS: Array<[View, string, React.ReactNode]> = [["images", "Images", <Images key="i" size={15} aria-hidden />], ["texte", "Texte", <ScrollText key="t" size={15} aria-hidden />], ["audio", "Audio seul", <Headphones key="a" size={15} aria-hidden />]];
const url = (key: string) => `/api/v1/voice/audio?cle=${key}`;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Deux visuels au plus : le précédent reste dessous pendant que le nouveau apparaît, sans trou noir. */
function Stage({ track, cue }: { track: Track; cue: VoiceCue | null }) {
  const now = { id: `${track.key}:${cue?.at ?? "titre"}`, cue };
  const [layers, setLayers] = useState([now]);
  if (layers[layers.length - 1].id !== now.id) setLayers([layers[layers.length - 1], now]);
  return (
    <div className="absolute inset-0" aria-hidden>
      {layers.map((l, i) => (
        <div key={l.id} className={`absolute inset-0 ${i === layers.length - 1 && layers.length > 1 ? "voice-visual" : ""}`}>
          {l.cue?.image ? <Photo image={l.cue.image} priority hoverZoom={false} sizes="100vw" quiet className="!absolute inset-0 size-full" />
            : <div className="absolute inset-0" style={{ background: "radial-gradient(120% 90% at 10% 0%, color-mix(in srgb, var(--accent) 70%, #0b0d14), transparent 62%), radial-gradient(110% 100% at 100% 100%, color-mix(in srgb, var(--accent-2) 62%, #0b0d14), transparent 60%), #0b0d14" }} />}
        </div>
      ))}
    </div>
  );
}

/** Lecteur par chapitres : un seul élément audio, pour que l'enchaînement marche écran verrouillé sur iPhone. */
export function VoicePlayer({ tracks, ready, voice }: { tracks: Track[]; ready: boolean; voice: string | null }) {
  const audio = useRef<HTMLAudioElement>(null);
  const shell = useRef<HTMLDivElement>(null);
  const { records, set: saveOption } = useRecords("options");
  const saved = (records.audio?.value ?? {}) as { speed?: number; view?: View };
  const speed = saved.speed && SPEEDS.includes(saved.speed) ? saved.speed : 1;
  const view: View = saved.view ?? "images";
  const [index, setIndex] = useState(0);
  const [status, setStatus] = useState<"idle" | "loading" | "playing" | "paused">("idle");
  const [time, setTime] = useState({ at: 0, total: 0 });
  const [loaded, setLoaded] = useState<Record<string, Mark[]>>({});
  const [error, setError] = useState<string | null>(null);
  const [full, setFull] = useState(false);
  const track = tracks[index];
  const marks = track.marks ?? loaded[track.key];
  // Phrase et image sont déduites de la position réelle du son : justes après une pause, un saut ou un changement de vitesse.
  const current = sentenceAt(marks, time.at);
  const cue = cueAt(track.cues, status === "idle" ? 0 : Math.max(current, 0));

  const option = (patch: { speed?: number; view?: View }) => saveOption("audio", { speed, view, ...patch });

  const fetchMarks = useCallback(async (t: Track) => {
    if (t.marks) return;
    const res = await fetch(`${url(t.key)}&reperes=1`).catch(() => null);
    if (!res?.ok) return (await res?.json().catch(() => null))?.error as string | undefined;
    const body = (await res.json()) as { marks: Mark[] };
    setLoaded((m) => ({ ...m, [t.key]: body.marks }));
  }, []);

  // Le premier chapitre se prépare dès l'ouverture, le suivant pendant la lecture.
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => void fetchMarks(tracks[0]).then((m) => m && setError(m)), 0);
    return () => clearTimeout(t);
  }, [ready, tracks, fetchMarks]);

  // Vitesse lue sur un autre appareil ou changée ici : appliquée au son en cours.
  useEffect(() => {
    if (audio.current) audio.current.playbackRate = speed;
  }, [speed]);

  // L'image suivante est demandée d'avance, pour changer sans attente.
  const upcoming = useMemo(() => {
    const later = (track.cues ?? []).find((c) => c.at > Math.max(current, 0) && c.image);
    return (later ?? tracks[index + 1]?.cues?.find((c) => c.image))?.image?.url;
  }, [track, tracks, index, current]);
  useEffect(() => {
    if (!upcoming || view !== "images" || status === "idle") return;
    const img = new Image();
    img.referrerPolicy = "no-referrer";
    img.src = upcoming;
  }, [upcoming, view, status]);

  const open = useCallback((i: number, play: boolean) => {
    const el = audio.current;
    const t = tracks[i];
    if (!el || !t) return;
    setIndex(i);
    setError(null);
    setTime({ at: 0, total: 0 });
    el.src = t.src ?? url(t.key);
    el.playbackRate = speed;
    if (!play) return;
    setStatus("loading");
    // Lancé dans le geste même : iOS refuse une lecture démarrée après une attente.
    void el.play().catch((e: Error) => {
      if (e.name === "AbortError") return;
      setStatus("paused");
      if (e.name === "NotAllowedError") setError("Touche Lecture pour démarrer.");
    });
    void fetchMarks(t).then(() => tracks[i + 1] && fetchMarks(tracks[i + 1]));
  }, [tracks, speed, fetchMarks]);

  const toggle = useCallback(() => {
    const el = audio.current;
    if (!el) return;
    if (!el.getAttribute("src")) open(index, true);
    else if (el.paused) void el.play().catch(() => setStatus("paused"));
    else el.pause();
  }, [index, open]);

  const seek = useCallback((s: number) => {
    const el = audio.current;
    if (!el?.getAttribute("src")) return;
    const to = Math.max(0, Math.min(s, Number.isFinite(el.duration) ? el.duration - 0.05 : s));
    el.currentTime = to;
    setTime((t) => ({ ...t, at: to }));
  }, []);
  const skip = useCallback((by: number) => seek((audio.current?.currentTime ?? 0) + by), [seek]);

  useEffect(() => {
    const ms = navigator.mediaSession;
    if (!ms) return;
    const art = cue?.image?.url;
    ms.metadata = new MediaMetadata({ title: cue?.title ?? track.title, artist: "DAILY", album: "Ton briefing", artwork: [...(art && view === "images" ? [{ src: art }] : []), { src: "/apple-icon", sizes: "180x180", type: "image/png" }] });
    const set = (a: MediaSessionAction, h: ((d: MediaSessionActionDetails) => void) | null) => {
      try {
        ms.setActionHandler(a, h);
      } catch {
        /* action non prise en charge */
      }
    };
    set("previoustrack", index > 0 ? () => open(index - 1, true) : null);
    set("nexttrack", index < tracks.length - 1 ? () => open(index + 1, true) : null);
    set("seekto", (d) => d.seekTime !== undefined && seek(d.seekTime));
  }, [index, track, cue, view, tracks.length, open, seek]);

  const jump = (sentence: number) => {
    const m = marks?.[sentence];
    if (!m) return;
    const el = audio.current;
    if (!el) return;
    if (!el.getAttribute("src")) open(index, true);
    if (el.readyState > 0) seek(m.start);
    else el.addEventListener("loadedmetadata", () => seek(m.start), { once: true });
    void el.play().catch(() => {});
  };

  // Plein écran : celui du navigateur s'il existe, sinon (iPhone) le lecteur recouvre toute la page.
  const setFullscreen = useCallback((on: boolean) => {
    setFull(on);
    if (on) void shell.current?.requestFullscreen?.().catch(() => {});
    else if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  }, []);
  useEffect(() => {
    if (!full) return;
    const leave = () => {
      if (!document.fullscreenElement) setFull(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFullscreen(false);
      else if (e.key === "ArrowRight" && (e.target as HTMLElement).tagName !== "INPUT") skip(10);
      else if (e.key === "ArrowLeft" && (e.target as HTMLElement).tagName !== "INPUT") skip(-10);
    };
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("fullscreenchange", leave);
    document.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = before;
      document.removeEventListener("fullscreenchange", leave);
      document.removeEventListener("keydown", key);
    };
  }, [full, setFullscreen, skip]);

  const round = "pressable grid place-items-center rounded-full disabled:opacity-40";
  const shownView: View = full && view === "texte" ? "images" : view;
  const overlay = shownView === "images";
  const line = track.sentences[Math.max(current, 0)];

  return (
    <div className="grid items-start gap-3 xl:grid-cols-12 xl:gap-4">
      <div ref={shell} role="region" aria-label="Lecteur" data-tone="news" className={full ? "fixed inset-0 z-[90] flex flex-col bg-[#0b0d14] pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] text-white" : "glass glass-tone materialize overflow-hidden xl:col-span-8"}>
        <audio
          ref={audio}
          preload="none"
          onPlaying={() => setStatus("playing")}
          onWaiting={() => setStatus("loading")}
          onPause={() => setStatus("paused")}
          onTimeUpdate={(e) => setTime({ at: e.currentTarget.currentTime, total: Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0 })}
          onSeeked={(e) => setTime({ at: e.currentTarget.currentTime, total: Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0 })}
          onLoadedMetadata={(e) => { e.currentTarget.playbackRate = speed; }}
          onEnded={() => (index < tracks.length - 1 ? open(index + 1, true) : setStatus("paused"))}
          onError={() => { setStatus("paused"); if (track.marks) setError("Enregistrement illisible. Essaie la voix de DAILY."); else void fetchMarks(track).then((m) => setError(m ?? "Lecture impossible. Vérifie ta connexion.")); }}
        />
        {/* Progression de tout le briefing, un trait par chapitre. */}
        <div className="flex gap-1 px-4 pt-3" aria-hidden>
          {tracks.map((t, i) => (
            <span key={t.id} className="h-[3px] flex-1 overflow-hidden rounded-full" style={{ background: "color-mix(in srgb, currentColor 22%, transparent)" }}>
              <span className="block h-full origin-left bg-current" style={{ transform: `scaleX(${i < index ? 1 : i === index && time.total ? Math.min(1, time.at / time.total) : 0})` }} />
            </span>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3">
          <div className="flex rounded-full bg-fill2 p-1" role="group" aria-label="Affichage">
            {VIEWS.filter(([v]) => !full || v !== "texte").map(([v, label, icon]) => (
              <button key={v} type="button" aria-pressed={v === shownView} onClick={() => option({ view: v })} className={`pressable inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold ${v === shownView ? "bg-accent text-white" : ""}`}>{icon}{label}</button>
            ))}
          </div>
          <button type="button" aria-label={full ? "Quitter le plein écran" : "Plein écran"} onClick={() => setFullscreen(!full)} className={`${round} size-11 bg-fill2`}>{full ? <Minimize2 size={18} /> : <Maximize2 size={18} />}</button>
        </div>

        {overlay ? (
          <div className={`relative mt-3 overflow-hidden ${full ? "min-h-0 flex-1" : "h-[clamp(240px,42svh,420px)] sm:h-auto sm:aspect-video"}`}>
            <Stage track={track} cue={cue} />
            <div className="photo-scrim absolute inset-0" aria-hidden />
            <div className="on-photo absolute inset-x-0 bottom-0 p-5 md:p-8">
              <p className="num text-[13px]">{track.title}, {index + 1} sur {tracks.length}</p>
              <h2 data-voice-subject className={`display mt-1 [overflow-wrap:anywhere] ${full ? "text-[30px] md:text-[56px]" : "text-[26px] md:text-[40px]"}`}>{cue?.title ?? track.title}</h2>
              <p data-voice-subtitle className="mt-2 min-h-[3.9em] max-w-3xl text-[18px] font-medium leading-[1.3] md:text-[22px]">{status === "idle" ? "" : line}</p>
            </div>
          </div>
        ) : (
          <div className={`px-5 pt-4 md:px-7 ${full ? "grid min-h-0 flex-1 content-center text-center" : ""}`}>
            <p className="num text-[13px] opacity-75">{index + 1} sur {tracks.length}</p>
            <h2 className="display mt-0.5 text-[30px] md:text-[44px]">{track.title}</h2>
            {shownView === "audio" ? <p className="mt-2 text-[15px] opacity-80">{cue && cue.title !== track.title ? cue.title : ""}</p> : null}
          </div>
        )}

        <div className={full ? "mx-auto w-full max-w-3xl px-5 pb-5 pt-4" : "p-5 md:p-7"}>
          {shownView === "texte" ? (
            <ol className="mb-6 space-y-1.5" aria-label="Texte lu">
              {track.sentences.map((s, i) => (
                <li key={i}>
                  <button type="button" onClick={() => jump(i)} disabled={!marks} aria-current={status !== "idle" && i === current ? "true" : undefined} className={`w-full rounded-lg text-left text-[18px] leading-snug transition-colors duration-200 md:text-[21px] ${status !== "idle" && i === current ? "font-semibold text-fg" : "text-fg2"}`}>{s}</button>
                </li>
              ))}
            </ol>
          ) : null}
          <input type="range" aria-label="Position dans le chapitre" aria-valuetext={`${clock(time.at)} sur ${clock(time.total)}`} min={0} max={time.total || 1} step={0.1} value={Math.min(time.at, time.total || 1)} disabled={!time.total} onChange={(e) => seek(Number(e.target.value))} className="w-full" style={{ accentColor: "var(--tone)" }} />
          <div className="num flex justify-between text-[12.5px] opacity-70"><span>{clock(time.at)}</span><span>{time.total ? clock(time.total) : ""}</span></div>
          <div className="mt-2 flex items-center justify-center gap-2.5 sm:gap-4">
            <button type="button" aria-label="Chapitre précédent" disabled={!ready || index === 0} onClick={() => open(index - 1, true)} className={`${round} size-12 bg-fill2`}><SkipBack size={20} /></button>
            <button type="button" aria-label="Reculer de 10 secondes" disabled={!time.total} onClick={() => skip(-10)} className={`${round} size-12`}><RotateCcw size={21} /></button>
            <button type="button" aria-label={status === "playing" ? "Pause" : "Lecture"} disabled={!ready} onClick={toggle} className={`${round} size-[72px] flex-none text-white`} style={{ background: "var(--accent)" }}>
              {status === "loading" ? <LoaderCircle size={30} className="animate-spin" /> : status === "playing" ? <Pause size={30} fill="currentColor" /> : <Play size={30} fill="currentColor" className="translate-x-0.5" />}
            </button>
            <button type="button" aria-label="Avancer de 10 secondes" disabled={!time.total} onClick={() => skip(10)} className={`${round} size-12`}><RotateCw size={21} /></button>
            <button type="button" aria-label="Chapitre suivant" disabled={!ready || index === tracks.length - 1} onClick={() => open(index + 1, true)} className={`${round} size-12 bg-fill2`}><SkipForward size={20} /></button>
          </div>
          <div className="mt-5 flex flex-wrap justify-center gap-1.5" role="group" aria-label="Vitesse de lecture">
            {SPEEDS.map((v) => (
              <button key={v} type="button" aria-pressed={v === speed} onClick={() => option({ speed: v })} className={`pressable num min-h-9 rounded-full px-3 text-[13px] font-semibold ${v === speed ? "bg-accent text-white" : "bg-fill2"}`}>{v.toLocaleString("fr-FR")}×</button>
            ))}
          </div>
          <p role="status" className="mt-3 text-center text-[13px] opacity-75">{!ready ? "La voix demande la base de données : le texte reste lisible." : error ?? (status === "loading" ? "Je prépare la voix…" : "")}</p>
          {cue?.href && !full ? <p className="text-center text-[14px]"><Link href={cue.href} className="font-medium underline underline-offset-4">Lire : {cue.title}</Link></p> : null}
        </div>
        {error && ready ? <p className="pb-5 text-center"><button type="button" onClick={() => open(index, true)} className="pressable h-11 rounded-full bg-fill2 px-5 text-[14px] font-semibold">Réessayer</button></p> : null}
      </div>
      <Card tone="news" className="p-2 xl:col-span-4" label="Chapitres">
        <ol>
          {tracks.map((t, i) => (
            <li key={t.id}>
              <button type="button" disabled={!ready} aria-current={i === index ? "true" : undefined} onClick={() => open(i, true)} className={`pressable hover-fill flex min-h-12 w-full items-center gap-3 rounded-[var(--radius-xs)] px-3 text-left text-[15px] ${i === index ? "bg-fill2 font-semibold" : "text-fg2"}`}>
                <span className="num w-5 flex-none text-[13px] text-fg3">{i + 1}</span><span className="min-w-0 flex-1 truncate">{t.title}</span>
              </button>
            </li>
          ))}
        </ol>
        <p className="px-3 pb-2 pt-3 text-[12px] text-fg3">{voice ? `Enregistrement : ${voice}.` : "Voix Siwis (Piper, CC BY 4.0), calculée par DAILY. Ton briefing n'est envoyé à aucun service vocal."}</p>
      </Card>
    </div>
  );
}
