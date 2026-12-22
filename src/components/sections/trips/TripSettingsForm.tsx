"use client";

import { AlarmClock, KeyRound, Plus, Route, TrainFront, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Card, CardHeader, Chip } from "@/components/ui/Card";
import { LINE8 } from "@/lib/line8";
import type { TripPlace, TripSettings } from "@/lib/trips/settings";

const field = "h-11 min-w-0 rounded-2xl bg-fill2 px-3 text-[16px] outline-none focus-visible:outline-2 focus-visible:outline-accent md:text-[14.5px]";
const button = "pressable inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-[14px] font-semibold disabled:opacity-60";

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="flex items-center justify-between gap-x-4 py-2.5">
      <span className="min-w-0 max-w-[36ch]"><span className="block text-[14.5px]">{label}</span>{hint ? <span className="block text-[12.5px] text-fg3">{hint}</span> : null}</span>
      <span className="flex flex-none items-center gap-2 text-[13px] text-fg3">{children}</span>
    </label>
  );
}

/** Nombre entier ; vide = non réglé quand `empty` est permis. */
function Num({ value, onChange, max, min = 0, step = 1, unit = "min", empty }: { value: number | null; onChange: (v: number | null) => void; max: number; min?: number; step?: number; unit?: string; empty?: boolean }) {
  const [text, setText] = useState(value === null ? "" : String(value));
  return (
    <>
      <input type="number" inputMode="decimal" className={`${field} num w-[84px] text-right`} min={min} max={max} step={step} value={text} placeholder={empty ? "?" : undefined}
        onChange={(e) => {
          setText(e.target.value);
          const n = Number(e.target.value.replace(",", "."));
          if (e.target.value === "") { if (empty) onChange(null); }
          else if (Number.isFinite(n) && n >= min && n <= max) onChange(step === 1 ? Math.round(n) : n);
        }}
        onBlur={() => setText(value === null ? "" : String(value))} />
      {unit}
    </>
  );
}

function Check({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return <Row label={label} hint={hint}><input type="checkbox" className="size-6 accent-[var(--accent)]" checked={checked} onChange={(e) => onChange(e.target.checked)} /></Row>;
}

function PlaceFields({ title, value, onChange, total }: { title: string; value: TripPlace; onChange: (p: TripPlace) => void; total?: boolean }) {
  return (
    <fieldset className="well px-4 py-2">
      <legend className="sr-only">{title}</legend>
      <div className="title pt-1.5 text-[14px]" aria-hidden>{title}</div>
      <Row label="Station de la ligne 8">
        <select className={`${field} w-[170px] sm:w-[210px]`} value={value.station ?? ""} onChange={(e) => onChange({ ...value, station: (e.target.value || null) as TripPlace["station"] })}>
          <option value="">Non réglée</option>
          {LINE8.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </Row>
      <Row label="Marche jusqu'à la station"><Num empty value={value.walk} max={120} onChange={(walk) => onChange({ ...value, walk })} /></Row>
      {total ? <Row label="Ou durée totale" hint="Si ce lieu n'est pas sur la ligne 8."><Num empty value={value.total ?? null} max={300} onChange={(t) => onChange({ ...value, total: t })} /></Row> : null}
    </fieldset>
  );
}

function PrimKey({ configured, locked }: { configured: boolean; locked: boolean }) {
  const [ready, setReady] = useState(configured);
  const [key, setKey] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const router = useRouter();
  async function save(value: string | null) {
    setNote("Enregistrement");
    const res = await fetch("/api/v1/trips/prim-key", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key: value }) }).catch(() => null);
    if (!res?.ok) return setNote(((await res?.json().catch(() => null)) as { error?: string } | null)?.error ?? "Clé non enregistrée");
    setReady(value !== null);
    setKey("");
    setNote(value ? "Clé enregistrée et chiffrée" : "Clé retirée");
    router.refresh();
  }
  return (
    <div className="px-5 pt-3">
      <div className="flex flex-wrap items-center gap-2"><KeyRound size={15} className="text-fg3" aria-hidden /><span className="text-[14.5px] font-medium">Horaires réels du métro</span>{ready ? <Chip color="var(--ok)">Clé configurée</Chip> : <Chip color="var(--warn)">Clé à ajouter</Chip>}</div>
      <p className="mt-1 text-[13px] text-fg3">Crée un compte gratuit sur <a className="underline underline-offset-2" href="https://prim.iledefrance-mobilites.fr/" target="_blank" rel="noopener noreferrer">prim.iledefrance-mobilites.fr</a>, génère une clé et colle-la ici. Les arrêts sont déjà connus. La clé reste chiffrée sur ton serveur.</p>
      {locked ? <p className="mt-1 text-[13px] text-fg3">Clé définie dans les variables du serveur.</p> : (
        <div className="mt-2 flex flex-wrap gap-2">
          <input type="password" autoComplete="off" aria-label="Clé Île-de-France Mobilités" className={`${field} flex-1`} value={key} onChange={(e) => setKey(e.target.value)} placeholder={ready ? "Remplacer la clé" : "Coller la clé"} />
          <button type="button" className={`${button} bg-fill2`} disabled={!key.trim()} onClick={() => void save(key.trim())}>Ajouter la clé</button>
          {ready ? <button type="button" className={`${button} bg-fill2`} onClick={() => void save(null)}>Retirer</button> : null}
        </div>
      )}
      <p role="status" className="mt-1 text-[13px] text-fg3">{note}</p>
    </div>
  );
}

const PREP = [["short", "Courte"], ["normal", "Normale"], ["calm", "Tranquille"]] as const;

export function TripSettingsForm({ initial, writable, primKey, primLocked }: { initial: TripSettings; writable: boolean; primKey: boolean; primLocked: boolean }) {
  const [s, setS] = useState(initial);
  const [state, setState] = useState<"idle" | "dirty" | "saving" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const set = (patch: Partial<TripSettings>) => { setS((v) => ({ ...v, ...patch })); setState("dirty"); };
  const dest = (p: TripPlace) => ({ station: p.station, walk: p.walk, total: p.total ?? null });
  const place = (p: TripPlace) => ({ station: p.station, walk: p.walk });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setState("saving");
    setError(null);
    const res = await fetch("/api/v1/trips/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(s) }).catch(() => null);
    if (res?.ok) {
      setState("saved");
      router.refresh();
      return;
    }
    const body = (await res?.json().catch(() => null)) as { error?: string; details?: string[] } | null;
    setError([body?.error ?? "Connexion impossible", ...(body?.details ?? [])].join(" · "));
    setState("dirty");
  }

  return (
    <form id="trajets" onSubmit={save} className="mt-3 grid scroll-mt-24 items-start gap-3 xl:grid-cols-2">
      <Card tone="transport" className="pb-5" label="Trajets">
        <CardHeader icon={<Route size={17} />} title="Trajets" />
        <div className="space-y-2.5 px-4 pt-3">
          <PlaceFields title="Maison" value={s.home} onChange={(p) => set({ home: place(p) })} />
          <PlaceFields title="Travail" value={s.work} total onChange={(p) => set({ work: dest(p) })} />
          <PlaceFields title="École" value={s.school} total onChange={(p) => set({ school: dest(p) })} />
          {s.custom.map((c, i) => {
            const edit = (patch: Partial<typeof c>) => set({ custom: s.custom.map((x, k) => (k === i ? { ...x, ...patch } : x)) });
            return (
              <div key={c.id} className="space-y-2 border-t border-line pt-3">
                <div className="flex gap-2">
                  <input className={`${field} flex-1`} aria-label="Nom du trajet" maxLength={60} required value={c.label} onChange={(e) => edit({ label: e.target.value })} />
                  <button type="button" aria-label={`Supprimer le trajet ${c.label}`} className={`${button} bg-fill2`} onClick={() => set({ custom: s.custom.filter((x) => x.id !== c.id) })}><Trash2 size={15} aria-hidden /></button>
                </div>
                <PlaceFields title="Départ" value={c.from} onChange={(p) => edit({ from: place(p) })} />
                <PlaceFields title="Arrivée" value={c.to} total onChange={(p) => edit({ to: dest(p) })} />
              </div>
            );
          })}
          {s.custom.length < 5 ? <button type="button" className={`${button} bg-fill2`} onClick={() => set({ custom: [...s.custom, { id: `t-${Date.now().toString(36)}`, label: "Autre trajet", from: { station: null, walk: null }, to: { station: null, walk: null, total: null } }] })}><Plus size={15} aria-hidden />Ajouter un trajet</button> : null}
        </div>
        <PrimKey configured={primKey} locked={primLocked} />
      </Card>

      <Card tone="transport" className="pb-5" label="Horaires et réveil">
        <CardHeader icon={<AlarmClock size={17} />} title="Horaires et réveil" />
        <div className="divide-y divide-line px-5 pt-1">
          <Row label="Début du travail" hint="Utilisé quand l'agenda n'indique pas d'autre horaire."><input type="time" className={field} value={s.workStart ?? ""} onChange={(e) => set({ workStart: e.target.value || null })} /></Row>
          <Row label="Fin du travail"><input type="time" className={field} value={s.workEnd ?? ""} onChange={(e) => set({ workEnd: e.target.value || null })} /></Row>
          <Row label="Marge avant l'arrivée"><Num value={s.margin} max={60} onChange={(v) => set({ margin: v ?? 5 })} /></Row>
          <Row label="De l'entrée de la station au quai"><Num value={s.access} max={30} onChange={(v) => set({ access: v ?? 0 })} /></Row>
          <Row label="Durée entre deux stations" hint="Moyenne estimée."><Num value={s.minutesPerStop} min={0.5} max={10} step={0.1} onChange={(v) => set({ minutesPerStop: v ?? 1.6 })} /></Row>
          <div className="py-2.5">
            <div className="text-[14.5px]" id="prep-label">Préparation du matin</div>
            <div className="mt-2 grid grid-cols-3 gap-2" role="radiogroup" aria-labelledby="prep-label">
              {PREP.map(([id, label]) => (
                <button key={id} type="button" role="radio" aria-checked={s.prep.mode === id} onClick={() => set({ prep: { ...s.prep, mode: id } })} className="pressable min-h-11 rounded-2xl px-1 py-1.5 text-[13px] font-medium" style={s.prep.mode === id ? { background: "color-mix(in srgb, var(--tone) 30%, transparent)", boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--tone) 55%, transparent)" } : { background: "var(--fill-2)" }}>{label}<span className="num block text-[12px] text-fg3">{s.prep[id]} min</span></button>
              ))}
            </div>
            <Row label="Durée de ce rythme"><Num key={s.prep.mode} value={s.prep[s.prep.mode]} min={5} max={180} onChange={(v) => set({ prep: { ...s.prep, [s.prep.mode]: v ?? 25 } })} /></Row>
          </div>
          <Row label="Sommeil visé" hint="Sert à proposer une heure de coucher."><Num value={s.sleepHours} min={4} max={12} step={0.5} unit="h" onChange={(v) => set({ sleepHours: v ?? 8 })} /></Row>
          <Row label="Temps ajouté si le trajet est perturbé"><Num value={s.disruptionExtra} max={120} onChange={(v) => set({ disruptionExtra: v ?? 10 })} /></Row>
          <Check label="Point du soir" hint="Demain : premier horaire, réveil et départ." checked={s.evening.enabled} onChange={(enabled) => set({ evening: { ...s.evening, enabled } })} />
          {s.evening.enabled ? <Row label="Heure du point du soir"><input type="time" min="17:00" max="23:59" required className={field} value={s.evening.time} onChange={(e) => e.target.value && set({ evening: { ...s.evening, time: e.target.value } })} /></Row> : null}
          <Check label="Nouveau calcul le matin" hint="Une alerte seulement si tu dois partir plus tôt ou si le trajet est bloqué." checked={s.morning.enabled} onChange={(enabled) => set({ morning: { ...s.morning, enabled } })} />
          {s.morning.enabled ? <Row label="Alerter si le départ avance de"><Num value={s.morning.threshold} min={1} max={60} unit="min" onChange={(v) => set({ morning: { ...s.morning, threshold: v ?? 5 } })} /></Row> : null}
          <Check label="Rappel de départ" checked={s.leaveAlert.enabled} onChange={(enabled) => set({ leaveAlert: { ...s.leaveAlert, enabled } })} />
          {s.leaveAlert.enabled ? <Row label="Prévenir avant le départ"><Num value={s.leaveAlert.before} min={1} max={60} onChange={(v) => set({ leaveAlert: { ...s.leaveAlert, before: v ?? 10 } })} /></Row> : null}
          <Check label="Partager mon agenda avec le briefing" hint="Dépose chaque soir ton planning, tes cours et tes tâches dans ton dépôt privé, pour ChatGPT. Jamais tes notes, adresses ou mots de passe." checked={s.shareSnapshot} onChange={(shareSnapshot) => set({ shareSnapshot })} />
        </div>
      </Card>

      <div className="flex flex-wrap items-center gap-3 px-1 xl:col-span-2">
        <button type="submit" disabled={!writable || state === "saving" || state === "idle"} className={`${button} text-white`} style={{ background: "var(--accent)" }}><TrainFront size={15} aria-hidden />{state === "saving" ? "Enregistrement" : "Enregistrer mes trajets"}</button>
        <span role="status" className="text-[13.5px] text-fg2">{!writable ? "Base de données indisponible : réglages en lecture seule." : state === "saved" ? "Enregistré" : state === "dirty" && !error ? "Modifications non enregistrées" : ""}</span>
        {error ? <span role="alert" className="text-[13.5px] text-bad">{error}</span> : null}
      </div>
    </form>
  );
}
