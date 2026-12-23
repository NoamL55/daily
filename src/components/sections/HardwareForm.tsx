"use client";

import { Cpu, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Card, CardHeader } from "@/components/ui/Card";
import { MachineSchema, type Machine } from "@/lib/records";
import { useRecords } from "@/lib/records-client";
import { SyncLine } from "./InnovationPersonal";

const field = "h-11 w-full min-w-0 rounded-2xl bg-fill2 px-3 text-[16px] outline-none focus-visible:outline-2 focus-visible:outline-accent md:text-[14.5px]";
const EMPTY: Machine = { label: "Nouvel appareil", os: "windows", osDetail: "", cpu: "", gpu: "", gpuVendor: null, vramGb: null, ramGb: null, usage: "" };

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block min-w-0"><span className="mb-1 block px-1 text-[12.5px] text-fg3">{label}</span>{children}</label>;
}

function MachineFields({ machine, onChange, onRemove }: { machine: Machine; onChange: (m: Machine) => void; onRemove: () => void }) {
  // La saisie reste locale : un champ vide pendant la frappe n'est pas une valeur à enregistrer.
  const [draft, setDraft] = useState<Machine>(machine);
  const [confirm, setConfirm] = useState(false);
  const change = (patch: Partial<Machine>) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    const valid = MachineSchema.safeParse(next);
    if (valid.success) onChange(valid.data);
  };
  const number = (v: string) => (v.trim() === "" || !Number.isFinite(Number(v.replace(",", "."))) ? null : Number(v.replace(",", ".")));
  const text = (key: "label" | "osDetail" | "cpu" | "gpu" | "usage", max: number) => <input className={field} value={draft[key]} maxLength={max} onChange={(e) => change({ [key]: e.target.value })} />;
  return (
    <fieldset className="well p-3.5">
      <legend className="sr-only">{machine.label}</legend>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Nom">{text("label", 60)}</Field>
        <Field label="Système">
          <select className={field} value={draft.os} onChange={(e) => change({ os: e.target.value as Machine["os"] })}><option value="windows">Windows</option><option value="linux">Linux</option><option value="macos">macOS</option></select>
        </Field>
        <Field label="Version du système">{text("osDetail", 60)}</Field>
        <Field label="Processeur">{text("cpu", 80)}</Field>
        <Field label="Carte graphique">{text("gpu", 80)}</Field>
        <Field label="Marque de la carte">
          <select className={field} value={draft.gpuVendor ?? ""} onChange={(e) => change({ gpuVendor: (e.target.value || null) as Machine["gpuVendor"] })}><option value="">Non précisée</option><option value="nvidia">NVIDIA</option><option value="amd">AMD</option><option value="intel">Intel</option><option value="apple">Apple</option></select>
        </Field>
        <Field label="Mémoire graphique (Go)"><input className={field} inputMode="decimal" defaultValue={draft.vramGb ?? ""} placeholder="Non précisée" onChange={(e) => change({ vramGb: number(e.target.value) })} /></Field>
        <Field label="Mémoire vive (Go)"><input className={field} inputMode="decimal" defaultValue={draft.ramGb ?? ""} placeholder="Non précisée" onChange={(e) => change({ ramGb: number(e.target.value) })} /></Field>
        <div className="sm:col-span-2 lg:col-span-3"><Field label="Usage">{text("usage", 160)}</Field></div>
        <div className="flex items-end">
          <button type="button" onClick={() => (confirm ? onRemove() : setConfirm(true))} onBlur={() => setConfirm(false)} className="pressable inline-flex h-11 items-center gap-2 rounded-full bg-fill2 px-4 text-[14px] font-semibold"><Trash2 size={15} aria-hidden />{confirm ? "Retirer cet appareil ?" : "Retirer"}</button>
        </div>
      </div>
    </fieldset>
  );
}

/** Appareils du propriétaire, enregistrés en base privée. Servent à comparer chaque technologie à une vraie machine. */
export function HardwareForm({ initial }: { initial: Record<string, Machine> }) {
  const { records, set, status, pending } = useRecords("materiel");
  const all: Record<string, unknown> = { ...initial, ...Object.fromEntries(Object.entries(records).map(([k, r]) => [k, r.value])) };
  const machines = Object.entries(all).flatMap(([id, v]) => {
    const m = MachineSchema.safeParse(v);
    return m.success ? [[id, m.data] as const] : [];
  });
  return (
    <Card id="materiel" tone="dars" className="mt-3 scroll-mt-24 pb-5" label="Mes appareils">
      <CardHeader icon={<Cpu size={17} />} title="Mes appareils" />
      <p className="px-5 pt-2 text-[14px] text-fg2">DAILY compare la configuration demandée par chaque technologie à ces appareils. Ils restent dans ta base privée.</p>
      <div className="space-y-3 px-4 pt-4 md:px-5">
        {machines.map(([id, m]) => <MachineFields key={id} machine={m} onChange={(next) => set(id, next, 1200)} onRemove={() => set(id, null)} />)}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button type="button" onClick={() => set(`appareil-${Date.now().toString(36)}`, EMPTY)} className="pressable inline-flex h-11 items-center gap-2 rounded-full bg-fill2 px-4 text-[14px] font-semibold"><Plus size={16} aria-hidden />Ajouter un appareil</button>
          <SyncLine status={status} pending={pending} />
        </div>
      </div>
    </Card>
  );
}
