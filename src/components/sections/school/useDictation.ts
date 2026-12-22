"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

type Result = { isFinal: boolean; 0: { transcript: string } };
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { results: ArrayLike<Result> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};
type Ctor = new () => Recognition;

const engine = (): Ctor | null => {
  const w = window as unknown as { SpeechRecognition?: Ctor; webkitSpeechRecognition?: Ctor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};
const never = () => () => {};

const ERRORS: Record<string, string> = {
  "not-allowed": "Micro refusé. Autorise-le pour DAILY dans les réglages du navigateur, ou utilise le micro du clavier.",
  "service-not-allowed": "La dictée du navigateur est désactivée ici. Utilise le micro du clavier.",
  "audio-capture": "Aucun micro trouvé.",
  network: "La dictée a besoin d'une connexion.",
};

const joinText = (a: string, b: string) => (!a.trim() ? b.trimStart() : !b.trim() ? a : `${a.trimEnd()} ${b.trim()}`);

/** Dictée du navigateur, ajoutée à la suite du texte déjà présent. DAILY ne reçoit jamais le son. */
export function useDictation(text: string, onText: (t: string) => void) {
  const supported = useSyncExternalStore(never, () => engine() !== null, () => false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<Recognition | null>(null);
  const wanted = useRef(false);
  const latest = useRef(text);
  const emit = useRef(onText);
  useEffect(() => {
    latest.current = text;
    emit.current = onText;
  });
  useEffect(() => () => {
    wanted.current = false;
    rec.current?.abort();
  }, []);

  const stop = useCallback(() => {
    wanted.current = false;
    rec.current?.stop();
    setListening(false);
  }, []);

  const start = useCallback(() => {
    const Engine = engine();
    if (!Engine) return;
    setError(null);
    wanted.current = true;
    const listen = () => {
      const r = new Engine();
      const base = latest.current;
      r.lang = "fr-FR";
      r.continuous = true;
      r.interimResults = true;
      r.onresult = (e) => {
        const spoken = Array.from(e.results).map((x) => x[0].transcript.trim()).filter(Boolean).join(" ");
        latest.current = joinText(base, spoken);
        emit.current(latest.current);
      };
      r.onerror = (e) => {
        // Un silence n'est pas une panne : la dictée repart toute seule.
        if (e.error === "no-speech" || e.error === "aborted") return;
        wanted.current = false;
        setError(ERRORS[e.error] ?? "La dictée s'est arrêtée. Réessaie ou utilise le micro du clavier.");
      };
      r.onend = () => {
        if (wanted.current) listen();
        else setListening(false);
      };
      rec.current = r;
      try {
        r.start();
        setListening(true);
      } catch {
        wanted.current = false;
        setListening(false);
      }
    };
    listen();
  }, []);

  return { supported, listening, error, start, stop };
}
