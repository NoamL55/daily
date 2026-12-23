"use client";

import { Check, ImagePlus, Monitor, Moon, RotateCcw, Sun, Trash2 } from "lucide-react";
import { useId, useRef, useState } from "react";
import { ACCENTS, THEMES, WALLPAPERS, type Appearance, type Mode } from "@/lib/appearance";
import { useAppearance } from "./AppearanceProvider";

const MODES: Array<{ id: Mode; label: string; icon: typeof Sun }> = [
  { id: "auto", label: "Auto", icon: Monitor },
  { id: "light", label: "Clair", icon: Sun },
  { id: "dark", label: "Sombre", icon: Moon },
];

function Group({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <div>
        <h3 className="title text-[15px]">{title}</h3>
        {hint ? <p className="text-[13px] text-fg3">{hint}</p> : null}
      </div>
      {children}
    </section>
  );
}

function Slider({ label, value, min, max, unit, onChange }: { label: string; value: number; min: number; max: number; unit?: string; onChange: (v: number) => void }) {
  const id = useId();
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <label htmlFor={id} className="text-[14px] text-fg2">{label}</label>
        <span className="num text-[13px] text-fg3">{Math.round(value)}{unit}</span>
      </div>
      <input id={id} type="range" className="slider" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  );
}

function ColorRow({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="space-y-2">
      <div className="text-[14px] text-fg2">{label}</div>
      <div className="flex flex-wrap items-center gap-2.5">
        {ACCENTS.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => onChange(c)}
            aria-label={`Couleur ${c}`}
            aria-pressed={value.toLowerCase() === c}
            className="pressable grid size-8 place-items-center rounded-full"
            style={{ background: c, boxShadow: value.toLowerCase() === c ? `0 0 0 2px var(--base), 0 0 0 4px ${c}` : "inset 0 0 0 1px rgb(255 255 255 / .25)" }}
          >
            {value.toLowerCase() === c ? <Check size={15} color="#fff" strokeWidth={3} /> : null}
          </button>
        ))}
        <label className="pressable relative grid size-8 cursor-pointer place-items-center overflow-hidden rounded-full" style={{ background: "conic-gradient(#f43,#fb0,#3d6,#0cf,#56f,#c4f,#f43)" }} title="Couleur libre">
          <span className="sr-only">Choisir une couleur libre pour {label}</span>
          <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 size-full cursor-pointer opacity-0" />
        </label>
      </div>
    </div>
  );
}

/** Dessin de l'interrupteur, piloté par la case `peer` placée juste avant. */
function Toggle() {
  return <span aria-hidden className="relative h-[31px] w-[51px] flex-none rounded-full bg-fill2 transition-colors peer-checked:bg-ok peer-focus-visible:outline-2 peer-focus-visible:outline-accent peer-disabled:opacity-40 after:absolute after:left-[2px] after:top-[2px] after:size-[27px] after:rounded-full after:bg-white after:shadow-md after:transition-transform peer-checked:after:translate-x-5" />;
}

export function AppearancePanel() {
  const { appearance: a, resolvedMode, update, applyTheme, reset, importWallpaper, removeWallpaper, hasCustomWallpaper, customWallpaper, canRefract, sync, sharePhoto, restoreBackup } = useAppearance();
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Appearance>(key: K) => (value: Appearance[K]) => update({ [key]: value } as Partial<Appearance>);

  return (
    <div className="space-y-7">
      {sync.status !== "off" ? (
        <div className="text-[13px] text-fg3">
          <p role="status">{sync.status === "ok" ? "Commune à tous tes appareils connectés." : "Pas de réseau : tes changements seront envoyés à tes autres appareils plus tard."}</p>
          {sync.hasBackup ? <button type="button" onClick={() => restoreBackup()} className="pressable mt-2 inline-flex items-center gap-1.5 text-fg2"><RotateCcw size={14} className="flex-none" /> Reprendre l&apos;apparence que cet appareil avait avant</button> : null}
        </div>
      ) : null}
      <Group title="Mode">
        <div className="well grid grid-cols-3 gap-1 p-1" role="radiogroup" aria-label="Mode d'affichage">
          {MODES.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={a.mode === id}
              onClick={() => update({ mode: id })}
              className={`pressable flex items-center justify-center gap-2 rounded-[calc(var(--radius-sm)-4px)] py-2.5 text-[14px] font-medium ${a.mode === id ? "bg-fill2 text-fg shadow-[inset_0_1px_0_var(--glass-shine)]" : "text-fg2"}`}
            >
              <Icon size={16} /> {label}
            </button>
          ))}
        </div>
      </Group>

      <Group title="Thèmes" hint="Un thème règle d'un coup le fond d'écran et les couleurs. Tout reste modifiable ensuite.">
        <div className="grid grid-cols-2 gap-3 xs:grid-cols-4">
          {THEMES.map((t) => {
            const active = a.theme === t.id && a.wall === t.wall;
            return (
              <button key={t.id} type="button" onClick={() => applyTheme(t.id)} aria-pressed={active} className="pressable group text-left">
                <span
                  data-wall={t.wall}
                  data-mode={resolvedMode}
                  className="relative block aspect-[4/3] overflow-hidden rounded-[18px]"
                  style={{ backgroundImage: "var(--wall-gradient)", backgroundSize: "cover", boxShadow: active ? `0 0 0 2px var(--base), 0 0 0 4px ${t.accent}` : "inset 0 0 0 1px var(--line)" }}
                >
                  <span className="absolute inset-x-2.5 bottom-2.5 flex h-7 items-center gap-1.5 rounded-full px-2" style={{ background: "rgb(255 255 255 / .18)", backdropFilter: "blur(8px)", boxShadow: "inset 0 1px 0 rgb(255 255 255 / .45)" }}>
                    <span className="size-3 rounded-full" style={{ background: t.accent }} />
                    <span className="size-3 rounded-full" style={{ background: t.accent2 }} />
                  </span>
                </span>
                <span className="mt-1.5 block text-[13px] text-fg2">{t.name}</span>
              </button>
            );
          })}
        </div>
      </Group>

      <Group title="Fond d'écran" hint="Choisis un fond généré ou importe ta propre photo. Elle reste sur cet appareil, sauf si tu choisis de la partager avec les autres.">
        <div className="scroll-x no-scrollbar -mx-1 flex gap-2.5 px-1 py-1">
          <button type="button" onClick={() => fileRef.current?.click()} disabled={busy} className="pressable well grid h-20 w-28 flex-none place-items-center text-fg2">
            <span className="flex flex-col items-center gap-1 text-[12.5px]"><ImagePlus size={20} />{busy ? "Import…" : "Importer"}</span>
          </button>
          {hasCustomWallpaper ? (
            <button type="button" onClick={() => update({ wall: "custom" })} aria-pressed={a.wall === "custom"} aria-label="Ma photo" className="pressable relative h-20 w-28 flex-none overflow-hidden rounded-[16px]" style={{ backgroundImage: customWallpaper ? `url(${customWallpaper})` : undefined, backgroundSize: "cover", backgroundPosition: "center", boxShadow: a.wall === "custom" ? "0 0 0 2px var(--base), 0 0 0 4px var(--accent)" : "inset 0 0 0 1px var(--line)" }}>
              <span className="absolute bottom-1 left-1.5 rounded-full bg-black/50 px-1.5 text-[11px] text-white">Ma photo</span>
            </button>
          ) : null}
          {WALLPAPERS.map((w) => (
            <button key={w.id} type="button" onClick={() => update({ wall: w.id })} aria-pressed={a.wall === w.id} aria-label={`Fond ${w.name}`} data-wall={w.id} data-mode={resolvedMode} className="pressable h-20 w-28 flex-none rounded-[16px]" style={{ backgroundImage: "var(--wall-gradient)", backgroundSize: "cover", boxShadow: a.wall === w.id ? "0 0 0 2px var(--base), 0 0 0 4px var(--accent)" : "inset 0 0 0 1px var(--line)" }} />
          ))}
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="sr-only"
          aria-label="Importer une photo comme fond d'écran"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            setBusy(true);
            setError(await importWallpaper(file));
            setBusy(false);
          }}
        />
        {error ? <p role="alert" className="text-[13px] text-bad">{error}</p> : null}
        {hasCustomWallpaper ? (
          <button type="button" onClick={async () => setError(await removeWallpaper())} className="pressable inline-flex items-center gap-1.5 text-[13px] text-fg3"><Trash2 size={14} /> Supprimer ma photo</button>
        ) : null}
        {hasCustomWallpaper && sync.status !== "off" ? (
          <label className="flex items-center justify-between gap-4 py-1">
            <span>
              <span className="block text-[14px] text-fg2">Ma photo sur tous mes appareils</span>
              <span className="block text-[12.5px] text-fg3">{sync.photoShared ? "Enregistrée chiffrée dans ta base privée. Désactive pour l'effacer du serveur et des autres appareils." : "Ta photo n'est envoyée que si tu actives ce réglage."}</span>
            </span>
            <input type="checkbox" role="switch" checked={sync.photoShared} disabled={busy} onChange={async (e) => { const on = e.target.checked; setBusy(true); setError(await sharePhoto(on)); setBusy(false); }} className="peer sr-only" />
            <Toggle />
          </label>
        ) : null}
        <Slider label="Voile sur le fond" value={a.dim} min={0} max={80} unit=" %" onChange={set("dim")} />
        <Slider label="Flou du fond" value={a.wallBlur} min={0} max={40} unit=" px" onChange={set("wallBlur")} />
      </Group>

      <Group title="Couleurs">
        <ColorRow label="Accent principal" value={a.accent} onChange={(v) => update({ accent: v, theme: "perso" })} />
        <ColorRow label="Accent secondaire" value={a.accent2} onChange={(v) => update({ accent2: v, theme: "perso" })} />
      </Group>

      <Group title="Verre" hint="Règle la matière des cartes et des barres.">
        <Slider label="Transparence" value={a.transparency} min={0} max={100} unit=" %" onChange={set("transparency")} />
        <Slider label="Flou" value={a.blur} min={0} max={60} unit=" px" onChange={set("blur")} />
        <Slider label="Éclat des couleurs" value={a.saturation} min={100} max={240} unit=" %" onChange={set("saturation")} />
        <Slider label="Arrondi" value={a.radius} min={10} max={38} unit=" px" onChange={set("radius")} />
        <label className="flex items-center justify-between gap-4 py-1">
          <span>
            <span className="block text-[14px] text-fg2">Réfraction liquide</span>
            <span className="block text-[12.5px] text-fg3">{canRefract ? "Déforme légèrement le fond sous les barres." : "Disponible sur Chrome et Edge. Sur Safari, le verre reste flouté."}</span>
          </span>
          <input type="checkbox" role="switch" checked={a.refraction && canRefract} disabled={!canRefract} onChange={(e) => update({ refraction: e.target.checked })} className="peer sr-only" />
          <Toggle />
        </label>
      </Group>

      <button type="button" onClick={reset} className="pressable well inline-flex w-full items-center justify-center gap-2 py-3 text-[14px] font-medium text-fg2">
        <RotateCcw size={15} /> Revenir à l'apparence d'origine
      </button>
    </div>
  );
}
