"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LoaderCircle, Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { Card } from "@/components/ui/Card";

type Track = { id: string; title: string; sentences: string[]; key: string };
type Mark = { start: number; end: number };
const SPEEDS = [0.9, 1, 1.15, 1.3, 1.5];
const url = (key: string) => `/api/v1/voice/audio?cle=${key}`;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Lecteur par chapitres : un seul élément audio, pour que l'enchaînement marche écran verrouillé sur iPhone. */
export function VoicePlayer({ tracks, ready }: { tracks: Track[]; ready: boolean }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [index, setIndex] = useState(0);
  const [status, setStatus] = useState<"idle" | "loading" | "playing" | "paused">("idle");
  const [time, setTime] = useState({ at: 0, total: 0 });
  const [speed, setSpeed] = useState(1);
  const [marks, setMarks] = useState<Record<string, Mark[]>>({});
  const [error, setError] = useState<string | null>(null);
  const track = tracks[index];
  const current = (marks[track.key] ?? []).findLastIndex((m) => time.at >= m.start - 0.05);

  const fetchMarks = useCallback(async (key: string) => {
    const res = await fetch(`${url(key)}&reperes=1`).catch(() => null);
    if (!res?.ok) return (await res?.json().catch(() => null))?.error as string | undefined;
    const body = (await res.json()) as { marks: Mark[] };
    setMarks((m) => ({ ...m, [key]: body.marks }));
  }, []);

  // Le premier chapitre se prépare dès l'ouverture, le suivant pendant la lecture.
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => void fetchMarks(tracks[0].key).then((m) => m && setError(m)), 0);
    return () => clearTimeout(t);
  }, [ready, tracks, fetchMarks]);

  const open = useCallback((i: number, play: boolean) => {
    const el = audio.current;
    const t = tracks[i];
    if (!el || !t) return;
    setIndex(i);
    setError(null);
    setTime({ at: 0, total: 0 });
    el.src = url(t.key);
    el.playbackRate = speed;
    if (!play) return;
    setStatus("loading");
    // Lancé dans le geste même : iOS refuse une lecture démarrée après une attente.
    void el.play().catch((e: Error) => {
      if (e.name === "AbortError") return;
      setStatus("paused");
      if (e.name === "NotAllowedError") setError("Touche Lecture pour démarrer.");
    });
    void fetchMarks(t.key).then(() => tracks[i + 1] && fetchMarks(tracks[i + 1].key));
  }, [tracks, speed, fetchMarks]);

  const toggle = useCallback(() => {
    const el = audio.current;
    if (!el) return;
    if (!el.getAttribute("src")) open(index, true);
    else if (el.paused) void el.play().catch(() => setStatus("paused"));
    else el.pause();
  }, [index, open]);

  useEffect(() => {
    const ms = navigator.mediaSession;
    if (!ms) return;
    ms.metadata = new MediaMetadata({ title: track.title, artist: "DAILY", album: "Ton briefing", artwork: [{ src: "/apple-icon", sizes: "180x180", type: "image/png" }] });
    const set = (a: MediaSessionAction, h: (() => void) | null) => {
      try {
        ms.setActionHandler(a, h);
      } catch {
        /* action non prise en charge */
      }
    };
    set("previoustrack", index > 0 ? () => open(index - 1, true) : null);
    set("nexttrack", index < tracks.length - 1 ? () => open(index + 1, true) : null);
  }, [index, track, tracks.length, open]);

  const seek = (s: number) => {
    if (audio.current?.getAttribute("src")) audio.current.currentTime = s;
  };
  const jump = (sentence: number) => {
    const m = marks[track.key]?.[sentence];
    if (!m) return;
    if (!audio.current?.getAttribute("src")) open(index, true);
    seek(m.start);
    void audio.current?.play().catch(() => {});
  };
  const round = "pressable grid place-items-center rounded-full disabled:opacity-40";

  return (
    <div className="grid items-start gap-3 xl:grid-cols-12 xl:gap-4">
      <Card tone="news" tinted className="p-5 md:p-7 xl:col-span-8" label="Lecteur">
        <audio
          ref={audio}
          preload="none"
          onPlaying={() => setStatus("playing")}
          onWaiting={() => setStatus("loading")}
          onPause={() => setStatus("paused")}
          onTimeUpdate={(e) => setTime({ at: e.currentTarget.currentTime, total: Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0 })}
          onLoadedMetadata={(e) => { e.currentTarget.playbackRate = speed; }}
          onEnded={() => (index < tracks.length - 1 ? open(index + 1, true) : setStatus("paused"))}
          onError={() => { setStatus("paused"); void fetchMarks(track.key).then((m) => setError(m ?? "Lecture impossible. Vérifie ta connexion.")); }}
        />
        <p className="num text-[13px] text-fg2">{index + 1} sur {tracks.length}</p>
        <h2 className="display mt-0.5 text-[30px] md:text-[44px]">{track.title}</h2>
        <ol className="mt-4 space-y-1.5" aria-label="Texte lu">
          {track.sentences.map((s, i) => (
            <li key={i}>
              <button type="button" onClick={() => jump(i)} disabled={!marks[track.key]} aria-current={status !== "idle" && i === current ? "true" : undefined} className={`w-full rounded-lg text-left text-[18px] leading-snug transition-colors duration-200 md:text-[21px] ${status !== "idle" && i === current ? "font-semibold text-fg" : "text-fg2"}`}>{s}</button>
            </li>
          ))}
        </ol>
        <div className="mt-6">
          <input type="range" aria-label="Position dans le chapitre" min={0} max={time.total || 1} step={0.1} value={Math.min(time.at, time.total || 1)} disabled={!time.total} onChange={(e) => seek(Number(e.target.value))} className="w-full" style={{ accentColor: "var(--tone)" }} />
          <div className="num flex justify-between text-[12.5px] text-fg3"><span>{clock(time.at)}</span><span>{time.total ? clock(time.total) : ""}</span></div>
        </div>
        <div className="mt-2 flex items-center justify-center gap-4">
          <button type="button" aria-label="Chapitre précédent" disabled={!ready || index === 0} onClick={() => open(index - 1, true)} className={`${round} size-12 bg-fill2`}><SkipBack size={20} /></button>
          <button type="button" aria-label={status === "playing" ? "Pause" : "Lecture"} disabled={!ready} onClick={toggle} className={`${round} size-[72px] text-white`} style={{ background: "var(--accent)" }}>
            {status === "loading" ? <LoaderCircle size={30} className="animate-spin" /> : status === "playing" ? <Pause size={30} fill="currentColor" /> : <Play size={30} fill="currentColor" className="translate-x-0.5" />}
          </button>
          <button type="button" aria-label="Chapitre suivant" disabled={!ready || index === tracks.length - 1} onClick={() => open(index + 1, true)} className={`${round} size-12 bg-fill2`}><SkipForward size={20} /></button>
        </div>
        <div className="mt-5 flex flex-wrap justify-center gap-1.5" role="group" aria-label="Vitesse de lecture">
          {SPEEDS.map((v) => (
            <button key={v} type="button" aria-pressed={v === speed} onClick={() => { setSpeed(v); if (audio.current) audio.current.playbackRate = v; }} className={`pressable num min-h-9 rounded-full px-3 text-[13px] font-semibold ${v === speed ? "bg-accent text-white" : "bg-fill2 text-fg2"}`}>{v.toLocaleString("fr-FR")}×</button>
          ))}
        </div>
        <p role="status" className="mt-3 text-center text-[13px] text-fg3">{!ready ? "La voix demande la base de données : le texte reste lisible." : error ?? (status === "loading" ? "Je prépare la voix…" : "")}</p>
      </Card>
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
        <p className="px-3 pb-2 pt-3 text-[12px] text-fg3">Voix Siwis (Piper, CC BY 4.0), calculée par DAILY. Ton briefing n&apos;est envoyé à aucun service vocal.</p>
      </Card>
    </div>
  );
}
