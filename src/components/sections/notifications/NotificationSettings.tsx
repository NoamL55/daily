"use client";

import { BellRing, CircleAlert, CircleCheck, Clock, Flame, Layers, Plus, Smartphone, Trophy, X } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Card, CardHeader, Chip } from "@/components/ui/Card";
import { api, capability, deviceLabel, enablePush, unsubscribeLocal, type Capability } from "@/lib/notifications/client";
import { CATEGORIES, CATEGORY_META, type DeviceView, type Prefs } from "@/lib/notifications/types";
import { formatDateTime, formatTime } from "@/lib/time";

type Status = { state: "pending" | "sending" | "sent" | "failed"; attempts: number; dueAt: string | null; sentAt: string | null; receivedAt: string | null; error: string | null };
const message = (e: unknown) => (e instanceof Error ? e.message : "Opération impossible");
const field = "h-11 rounded-2xl bg-fill2 px-3 text-[16px] outline-none focus-visible:outline-2 focus-visible:outline-accent md:text-[14.5px]";
const button = "pressable inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-[14px] font-semibold disabled:opacity-60";

function Toggle({ label, hint, checked, disabled, onChange }: { label: string; hint?: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 py-2.5">
      <span className="min-w-0">
        <span className="block text-[14.5px]">{label}</span>
        {hint ? <span className="block text-[12.5px] text-fg3">{hint}</span> : null}
      </span>
      <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span aria-hidden className="relative h-[31px] w-[51px] flex-none rounded-full bg-fill2 transition-colors peer-checked:bg-ok peer-focus-visible:outline-2 peer-focus-visible:outline-accent peer-disabled:opacity-40 after:absolute after:left-[2px] after:top-[2px] after:size-[27px] after:rounded-full after:bg-white after:shadow-md after:transition-transform peer-checked:after:translate-x-5" />
    </label>
  );
}

function Step({ n, done, title, children }: { n: number; done: boolean; title: string; children?: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span className="num grid size-7 flex-none place-items-center rounded-full text-[13px] font-semibold" style={done ? { background: "var(--ok)", color: "#fff" } : { background: "var(--fill-2)" }}>{done ? <CircleCheck size={16} aria-label="Fait" /> : n}</span>
      <div className="min-w-0 flex-1 pt-0.5">
        <div className="text-[14.5px] font-semibold">{title}</div>
        {children ? <div className="mt-1 text-[13.5px] text-fg2">{children}</div> : null}
      </div>
    </li>
  );
}

const BLOCKED: Partial<Record<Capability, string>> = {
  "ios-old": "Cet iPhone ne permet pas les notifications web : il faut iOS 16.4 ou plus récent (Réglages, Général, Mise à jour logicielle).",
  denied: "Les notifications sont bloquées pour DAILY. Sur iPhone : Réglages, Notifications, DAILY. Sur ordinateur : icône à gauche de l'adresse, puis Notifications. Reviens ensuite ici.",
  unsupported: "Ce navigateur ne gère pas les notifications web. Essaie Chrome, Edge, Firefox ou Safari récents, hors navigation privée.",
};

/** Activation de cet appareil, étape par étape. L'autorisation n'est demandée qu'à l'appui sur le bouton. */
function ThisDevice({ devices, setDevices, publicKey, loadError }: { devices: DeviceView[]; setDevices: (d: DeviceView[]) => void; publicKey: string | null; loadError: string | null }) {
  // Vide au rendu serveur, puis relu après chaque action.
  const [version, setVersion] = useState(0);
  const cap = useSyncExternalStore<Capability | null>((cb) => { document.addEventListener("visibilitychange", cb); return () => document.removeEventListener("visibilitychange", cb); }, capability, () => null);
  const label = useSyncExternalStore(() => () => {}, deviceLabel, () => "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [test, setTest] = useState<{ id: string; delayed: boolean } | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [shown, setShown] = useState<"yes" | "no" | null>(null);
  const mine = devices.find((d) => d.current && d.enabled);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(message(e));
    }
    setVersion(version + 1);
    setBusy(false);
  }
  const reload = async () => setDevices((await api<{ devices: DeviceView[] }>("/devices")).devices);
  const enable = () => run(async () => { await enablePush(publicKey!); await reload(); });
  const send = (delaySeconds: 0 | 60) => run(async () => {
    setStatus(null);
    setShown(null);
    setTest(null);
    const r = await api<{ id: string; state: string; error?: string | null }>("/test", "POST", { delaySeconds });
    if (r.state === "gone") {
      // L'appareil a été retiré : le bouton d'activation revient, avec la raison.
      await reload();
      throw new Error(r.error ?? "Abonnement expiré : réactive les notifications");
    }
    setTest({ id: r.id, delayed: delaySeconds > 0 });
  });

  // Suivi du test jusqu'à la confirmation envoyée par l'appareil lui-même.
  useEffect(() => {
    if (!test) return;
    let stop = false;
    const until = Date.now() + (test.delayed ? 6 : 1) * 60_000;
    const poll = async () => {
      if (stop) return;
      const s = await api<Status>(`/test?id=${test.id}`).catch(() => null);
      if (stop) return;
      if (s) setStatus(s);
      if (s?.receivedAt || s?.state === "failed" || Date.now() > until) return;
      setTimeout(poll, test.delayed ? 4000 : 1500);
    };
    void poll();
    return () => { stop = true; };
  }, [test]);

  const received = Boolean(status?.receivedAt);
  const ios = cap === "ios-install" || cap === "ios-old" || /iPhone|iPad/.test(label);
  return (
    <Card className="pb-5" label="Cet appareil">
      <CardHeader icon={<BellRing size={17} />} title="Cet appareil">{mine ? <Chip color="var(--ok)">Activé</Chip> : null}</CardHeader>
      <ol className="mt-4 space-y-4 px-5">
        {ios ? (
          <Step n={1} done={cap !== null && cap !== "ios-install"} title="Installer DAILY sur l'écran d'accueil">
            {cap === "ios-install" ? <>Sur iPhone, seule l&apos;application installée peut recevoir des alertes. Dans Safari, touche <strong>Partager</strong>, puis <strong>Sur l&apos;écran d&apos;accueil</strong> et <strong>Ajouter</strong>. Ouvre ensuite DAILY depuis sa nouvelle icône et reviens sur cette page.</> : null}
          </Step>
        ) : null}
        <Step n={ios ? 2 : 1} done={Boolean(mine)} title="Autoriser les notifications">
          {cap && BLOCKED[cap] ? <p className="text-bad">{BLOCKED[cap]}</p> : mine ? <span>{mine.label}</span> : cap === "ready" ? (
            <button type="button" disabled={busy || !publicKey} onClick={enable} className={`${button} mt-1 text-white`} style={{ background: "var(--accent)" }}>{busy ? "Activation en cours" : "Activer sur cet appareil"}</button>
          ) : null}
        </Step>
        <Step n={ios ? 3 : 2} done={received || shown === "yes"} title="Vérifier la réception">
          {mine ? (
            <>
              <div className="mt-1 flex flex-wrap gap-2">
                <button type="button" disabled={busy} onClick={() => send(0)} className={`${button} bg-fill2`}>Envoyer un test</button>
                <button type="button" disabled={busy} onClick={() => send(60)} className={`${button} bg-fill2`}>Test dans 1 minute</button>
              </div>
              <p className="mt-2 text-[12.5px] text-fg3">Le test dans 1 minute te laisse fermer DAILY et verrouiller l&apos;écran.</p>
              <div role="status" className="mt-2 text-[13.5px]">
                {status?.receivedAt ? <p style={{ color: "var(--ok)" }}>Reçue par l&apos;appareil à {formatTime(status.receivedAt)}{status.dueAt ? `, ${Math.max(0, Math.round((Date.parse(status.receivedAt) - Date.parse(status.dueAt)) / 1000))} s après l'heure prévue` : ""}.</p>
                  : status?.state === "sent" ? <p>Acceptée par le service de notification. En attente de la confirmation de l&apos;appareil.</p>
                  : status?.state === "failed" ? <p className="text-bad">Échec : {status.error}</p>
                  : status?.error ? <p className="text-bad">{status.error}. Un nouvel essai est prévu.</p>
                  : test?.delayed ? <p>Prévue{status?.dueAt ? ` à ${formatTime(status.dueAt)}` : ""}. Tu peux fermer DAILY.</p> : test ? <p>Envoi en cours</p> : null}
                {received && shown !== "yes" ? (
                  <div className="mt-2 flex flex-wrap items-center gap-2"><span>As-tu vu l&apos;alerte s&apos;afficher ?</span>
                    <button type="button" onClick={() => setShown("yes")} className={`${button} bg-fill2`}>Oui</button>
                    <button type="button" onClick={() => setShown("no")} className={`${button} bg-fill2`}>Non</button>
                  </div>
                ) : null}
                {shown === "no" ? <p className="mt-2">L&apos;appareil a bien reçu l&apos;alerte, mais le système l&apos;a masquée. Vérifie le mode Concentration ou Ne pas déranger, puis les réglages de notification du navigateur ou de DAILY.</p> : null}
              </div>
            </>
          ) : null}
        </Step>
      </ol>
      {error || loadError ? <p role="alert" className="mx-5 mt-3 flex items-start gap-2 text-[13.5px] text-bad"><CircleAlert size={16} className="mt-px flex-none" aria-hidden />{error ?? loadError}</p> : null}
    </Card>
  );
}

function Devices({ devices, setDevices }: { devices: DeviceView[]; setDevices: (d: DeviceView[]) => void }) {
  const [error, setError] = useState<string | null>(null);
  const act = async (method: "PATCH" | "DELETE", body: unknown, after?: () => Promise<void>) => {
    try {
      setDevices((await api<{ devices: DeviceView[] }>("/devices", method, body)).devices);
      await after?.();
      setError(null);
    } catch (e) {
      setError(message(e));
    }
  };
  return (
    <Card className="pb-4" index={1} label="Appareils autorisés">
      <CardHeader icon={<Smartphone size={17} />} title="Appareils autorisés" />
      {devices.length ? (
        <ul className="mt-2 divide-y divide-line px-5">
          {devices.map((d) => (
            <li key={d.id} className="py-1.5">
              <Toggle label={d.current ? `${d.label} (celui-ci)` : d.label} hint={d.lastReceivedAt ? `Dernière alerte reçue : ${formatDateTime(d.lastReceivedAt)}` : d.lastSentAt ? `Dernier envoi : ${formatDateTime(d.lastSentAt)}, réception non confirmée` : "Aucune alerte envoyée"} checked={d.enabled} onChange={(enabled) => act("PATCH", { id: d.id, enabled })} />
              {d.lastError ? <p className="text-[12.5px] text-bad">{d.lastError}</p> : null}
              <button type="button" onClick={() => act("DELETE", { id: d.id }, d.current ? unsubscribeLocal : undefined)} className="pressable min-h-9 text-[13px] font-semibold text-bad">Retirer</button>
            </li>
          ))}
        </ul>
      ) : <p className="px-5 pt-2 text-[13.5px] text-fg3">Aucun appareil. Les alertes restent dans le centre de notifications.</p>}
      {error ? <p role="alert" className="px-5 pt-2 text-[13px] text-bad">{error}</p> : null}
    </Card>
  );
}

const DELAYS: Array<[number, string]> = [[0, "À l'heure"], [10, "10 min"], [30, "30 min"], [60, "1 h"], [120, "2 h"], [1440, "1 jour"], [2880, "2 jours"]];

function Delays({ label, value, onChange }: { label: string; value: number[]; onChange: (v: number[]) => void }) {
  return (
    <div role="group" aria-label={`Rappels, ${label.toLowerCase()}`} className="py-3">
      <div className="text-[14.5px]">{label}</div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {DELAYS.map(([m, text]) => {
          const on = value.includes(m);
          return <button key={m} type="button" aria-pressed={on} disabled={!on && value.length >= 5} onClick={() => onChange(on ? value.filter((x) => x !== m) : [...value, m].sort((a, b) => a - b))} className="pressable h-9 rounded-full px-3 text-[13px] font-semibold disabled:opacity-40" style={on ? { background: "var(--accent)", color: "#fff" } : { background: "var(--fill-2)" }}>{text}</button>;
        })}
      </div>
    </div>
  );
}

export function NotificationSettings({ initialPrefs, shabbat }: { initialPrefs: Prefs; shabbat: { coverage: "off" | "ok" | "missing"; next: { start: string; end: string } | null } }) {
  const [prefs, setPrefs] = useState(initialPrefs);
  const [saved, setSaved] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [devices, setDevices] = useState<DeviceView[]>([]);
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [repo, setRepo] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<Prefs | null>(null);

  // Page quittée avant la fin du délai : le dernier réglage part quand même.
  useEffect(() => {
    const flush = () => {
      if (!pending.current) return;
      if (timer.current) clearTimeout(timer.current);
      void fetch("/api/v1/notifications/prefs", { method: "PUT", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify(pending.current) }).catch(() => {});
      pending.current = null;
    };
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, []);

  useEffect(() => {
    api<{ publicKey: string; devices: DeviceView[] }>("/devices").then((r) => { setPublicKey(r.publicKey); setDevices(r.devices); }).catch((e) => setLoadError(message(e)));
  }, []);

  function update(next: Prefs) {
    setPrefs(next);
    setSaved("saving");
    pending.current = next;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      pending.current = null;
      api<Prefs>("/prefs", "PUT", next).then(() => { setSaved("saved"); setError(null); }).catch((e) => { setSaved("error"); setError(message(e)); });
    }, 500);
  }
  const off = !prefs.enabled;

  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <div className="space-y-4">
        <ThisDevice devices={devices} setDevices={setDevices} publicKey={publicKey} loadError={loadError} />
        <Devices devices={devices} setDevices={setDevices} />
        <Card className="pb-4" index={2} label="Quand ne pas déranger">
          <CardHeader icon={<Clock size={17} />} title="Quand ne pas déranger" />
          <div className="mt-1 divide-y divide-line px-5">
            <div className="pb-2">
              <Toggle label="Heures silencieuses" hint="Rien ne sonne. À la fin, un seul résumé." checked={prefs.quiet.enabled} disabled={off} onChange={(enabled) => update({ ...prefs, quiet: { ...prefs.quiet, enabled } })} />
              {prefs.quiet.enabled ? (
                <div className="flex flex-wrap items-center gap-2 text-[14px] text-fg2">
                  <label className="flex items-center gap-2">De<input type="time" className={field} value={prefs.quiet.start} onChange={(e) => e.target.value && update({ ...prefs, quiet: { ...prefs.quiet, start: e.target.value } })} /></label>
                  <label className="flex items-center gap-2">à<input type="time" className={field} value={prefs.quiet.end} onChange={(e) => e.target.value && update({ ...prefs, quiet: { ...prefs.quiet, end: e.target.value } })} /></label>
                </div>
              ) : null}
            </div>
            <div className="pt-1">
              <Toggle label="Mode Chabbat" hint="Aucun son ni affichage de l'allumage à la sortie, horaires de Paris." checked={prefs.shabbat.enabled} disabled={off} onChange={(enabled) => update({ ...prefs, shabbat: { enabled } })} />
              {prefs.shabbat.enabled ? (
                <p className={`flex items-start gap-1.5 text-[13px] ${shabbat.coverage === "missing" ? "text-bad" : "text-fg3"}`}><Flame size={14} className="mt-0.5 flex-none" aria-hidden />
                  {shabbat.coverage === "missing" ? "Horaires de ce Chabbat indisponibles : la suspension ne peut pas être garantie. Coupe les notifications à la main si besoin." : shabbat.next ? `Prochaine suspension : ${formatDateTime(shabbat.next.start)} → ${formatDateTime(shabbat.next.end)}` : "Horaires en cours de vérification."}
                </p>
              ) : null}
            </div>
          </div>
        </Card>
      </div>

      <div className="space-y-4">
        <Card className="pb-4" index={1} label="Ce que tu reçois">
          <CardHeader icon={<Layers size={17} />} title="Ce que tu reçois"><span role="status">{saved === "saving" ? "Enregistrement" : saved === "saved" ? "Enregistré" : ""}</span></CardHeader>
          {error ? <p role="alert" className="px-5 pt-2 text-[13px] text-bad">Réglage non enregistré : {error}</p> : null}
          <div className="mt-1 divide-y divide-line px-5">
            <Toggle label="Toutes les notifications" hint={off ? "Coupées : rien n'est surveillé ni envoyé." : undefined} checked={prefs.enabled} onChange={(enabled) => update({ ...prefs, enabled })} />
            {CATEGORIES.filter((c) => c !== "systeme").map((c) => (
              <Toggle key={c} label={CATEGORY_META[c].label} hint={CATEGORY_META[c].help} checked={prefs.categories[c]} disabled={off} onChange={(v) => update({ ...prefs, categories: { ...prefs.categories, [c]: v } })} />
            ))}
            <Toggle label="Afficher le contenu sur l'écran verrouillé" hint="Sinon, l'école, les tâches, les rendez-vous et les projets restent discrets : « Un rendez-vous approche »." checked={prefs.preview === "full"} disabled={off} onChange={(v) => update({ ...prefs, preview: v ? "full" : "generic" })} />
          </div>
        </Card>

        <Card className="pb-4" index={2} label="Rappels par défaut">
          <CardHeader icon={<Clock size={17} />} title="Rappels par défaut" />
          <p className="px-5 pt-1 text-[13px] text-fg3">Utilisés quand un élément n&apos;a pas son propre rappel.</p>
          <div className="mt-1 divide-y divide-line px-5">
            <Delays label="Tâches" value={prefs.reminders.task} onChange={(task) => update({ ...prefs, reminders: { ...prefs.reminders, task } })} />
            <Delays label="Rendez-vous" value={prefs.reminders.appointment} onChange={(appointment) => update({ ...prefs, reminders: { ...prefs.reminders, appointment } })} />
            <Delays label="Devoirs" value={prefs.reminders.homework} onChange={(homework) => update({ ...prefs, reminders: { ...prefs.reminders, homework } })} />
          </div>
        </Card>

        <Card className="pb-4" index={3} label="Sport et projets">
          <CardHeader icon={<Trophy size={17} />} title="Sport et projets" />
          <div className="mt-1 divide-y divide-line px-5">
            <Toggle label="Composition du PSG" checked={prefs.sport.lineup} disabled={off || !prefs.categories.psg} onChange={(lineup) => update({ ...prefs, sport: { ...prefs.sport, lineup } })} />
            <Toggle label="Coup d'envoi" checked={prefs.sport.kickoff} disabled={off || !prefs.categories.psg} onChange={(kickoff) => update({ ...prefs, sport: { ...prefs.sport, kickoff } })} />
            <Toggle label="Buts" hint="Avec quelques minutes de retard : la source gratuite n'est pas en temps réel." checked={prefs.sport.goals} disabled={off || !prefs.categories.psg} onChange={(goals) => update({ ...prefs, sport: { ...prefs.sport, goals } })} />
            <Toggle label="Fin du match" checked={prefs.sport.end} disabled={off || !prefs.categories.psg} onChange={(end) => update({ ...prefs, sport: { ...prefs.sport, end } })} />
            <div className="py-3">
              <div className="text-[14.5px]">Dépôts GitHub suivis</div>
              <ul className="mt-1.5 flex flex-wrap gap-1.5">
                {prefs.repos.map((r) => (
                  <li key={r} className="inline-flex max-w-full items-center gap-1 rounded-full bg-fill2 pl-3 text-[13px]"><span className="min-w-0 truncate">{r}</span><button type="button" aria-label={`Ne plus suivre ${r}`} onClick={() => update({ ...prefs, repos: prefs.repos.filter((x) => x !== r) })} className="pressable grid size-9 flex-none place-items-center"><X size={14} aria-hidden /></button></li>
                ))}
              </ul>
              {prefs.repos.length < 5 ? (
                <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); const v = repo.trim(); if (v && !prefs.repos.includes(v)) update({ ...prefs, repos: [...prefs.repos, v] }); setRepo(""); }}>
                  <input value={repo} onChange={(e) => setRepo(e.target.value)} aria-label="Dépôt à suivre" placeholder="propriétaire/dépôt" autoCapitalize="none" autoCorrect="off" pattern="[A-Za-z0-9][A-Za-z0-9\-]*/[A-Za-z0-9._\-]+" className={`${field} min-w-0 flex-1`} />
                  <button type="submit" className={`${button} flex-none bg-fill2`}><Plus size={15} aria-hidden />Suivre</button>
                </form>
              ) : null}
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
