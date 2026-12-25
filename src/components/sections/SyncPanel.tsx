import { ArrowLeftRight, CircleAlert, CircleCheck, CircleDashed } from "lucide-react";
import { ConnectorAccess } from "@/components/sections/ConnectorAccess";
import { MailboxControl } from "@/components/sections/MailboxControl";
import { Card, CardHeader, Chip } from "@/components/ui/Card";
import { KINDS } from "@/lib/oauth/server";
import { CHANNELS, CHECK } from "@/lib/publication-log";
import type { SyncState } from "@/lib/sync-state";
import { formatDateTime, formatShortDate } from "@/lib/time";

type Row = { label: string; state: "ok" | "wait" | "bad"; text: string };

const MARK = {
  ok: <CircleCheck size={18} className="mt-0.5 flex-none text-ok" aria-hidden />,
  wait: <CircleDashed size={18} className="mt-0.5 flex-none text-fg3" aria-hidden />,
  bad: <CircleAlert size={18} className="mt-0.5 flex-none text-bad" aria-hidden />,
};

function rowsOf(s: SyncState): Row[] {
  const last = s.events.find((e) => e.ok && e.channel !== "github" && e.action !== CHECK);
  return [
    ...(["cloud", "bureau"] as const).map((kind): Row => {
      const c = s.connections.find((x) => x.kind === kind);
      if (!c) return { label: KINDS[kind], state: "wait", text: "Pas encore connecté" };
      return { label: KINDS[kind], state: c.canPublish ? "ok" : "wait", text: `${c.lastUsedAt ? `Dernier appel le ${formatDateTime(c.lastUsedAt)}` : `Autorisé le ${formatDateTime(c.since)}, pas encore utilisé`}. ${c.canReadProfile ? "Lit ta mémoire." : "Ne lit pas ta mémoire."}` };
    }),
    { label: "Boîte de dépôt", state: s.box.error ? "bad" : s.box.on ? "ok" : "wait", text: s.box.error ?? (s.box.on ? (s.box.lastAt ? `Dernier message lu : ${formatDateTime(s.box.lastAt)}` : "En service, aucun message pour l'instant") : "Pas en service") },
    last ? { label: "Dernière publication directe", state: last.visible === false ? "bad" : "ok", text: `${formatDateTime(last.at)}, ${CHANNELS[last.channel]}` } : { label: "Dernière publication directe", state: "wait", text: "Aucune pour l'instant" },
    s.repo ? { label: "Dernière lecture du dépôt", state: "ok", text: `${formatDateTime(s.repo.at)}, ${s.repo.by === "signal" ? "sur signal de GitHub" : "lecture régulière"}` } : { label: "Dernière lecture du dépôt", state: "wait", text: "Pas encore notée" },
    { label: "Signal de GitHub", state: s.signal ? "ok" : "wait", text: s.signal ? "Reçu à chaque dépôt de fichier" : "Non activé : lecture régulière seulement" },
    s.copy?.error
      ? { label: "Copie dans le dépôt", state: "bad", text: `${s.copy.pending} en attente : ${s.copy.error}` }
      : { label: "Copie dans le dépôt", state: s.copy?.pending ? "wait" : "ok", text: s.copy?.pending ? `${s.copy.pending} en attente` : s.copy?.lastCopyAt ? `À jour, ${formatDateTime(s.copy.lastCopyAt)}` : "Rien à copier" },
    { label: "État laissé à ChatGPT", state: s.statusWrittenAt ? "ok" : "wait", text: s.statusWrittenAt ? `Dernier changement le ${formatDateTime(s.statusWrittenAt)}` : "Pas encore écrit" },
    s.loop
      ? { label: "Tâches de fond", state: s.loop.lastError ? "bad" : "ok", text: s.loop.lastError ?? `Passage complet le ${formatDateTime(s.loop.lastTickAt)}, suivant le ${formatDateTime(s.loop.nextAt)}. Le dépôt est regardé entre-temps.` }
      : { label: "Tâches de fond", state: "wait", text: "Pas encore démarrées" },
  ];
}

/** Échanges avec ChatGPT et le dépôt : dernière synchronisation, erreurs, et ce qui a réellement été constaté à l'écran. */
export function SyncPanel({ state, connectorUrl }: { state: SyncState | null; connectorUrl: string }) {
  return (
    <Card className="mb-4 pb-4" label="Synchronisation">
      <CardHeader icon={<ArrowLeftRight size={17} />} title="Synchronisation" />
      {!state ? (
        <p role="alert" className="px-5 pt-3 text-[14px] text-fg2">La base de DAILY ne répond pas : l&apos;état des échanges est indisponible. Le journal continue de s&apos;afficher à partir du dépôt.</p>
      ) : (
        <>
          <ul className="grid gap-2 px-4 pt-3 sm:grid-cols-2 md:px-5 xl:grid-cols-3">
            {rowsOf(state).map((r) => (
              <li key={r.label} className="well flex items-start gap-2.5 px-3.5 py-3">
                {MARK[r.state]}
                <div className="min-w-0"><p className="text-[14.5px] font-semibold">{r.label}{r.state === "bad" ? <span className="sr-only"> : erreur</span> : null}</p><p className="num text-[12.5px] text-fg2 [overflow-wrap:anywhere]">{r.text}</p></div>
              </li>
            ))}
          </ul>
          <div className="px-4 pt-3 md:px-5"><ConnectorAccess url={connectorUrl} connected={state.connections.map((c) => ({ kind: c.kind, label: KINDS[c.kind] }))} /></div>
          <div className="px-4 pt-3 md:px-5"><MailboxControl box={state.box} /></div>
          <div className="px-4 pt-4 md:px-5">
            <h3 className="text-[14.5px] font-semibold">Dernières publications et vérifications</h3>
            {state.events.length ? (
              <ul className="mt-2 space-y-1.5">
                {state.events.map((e, i) => (
                  <li key={i} className="well px-3.5 py-2.5 text-[13.5px]">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                      <span className="num font-semibold">{formatDateTime(e.at)}</span>
                      <span className="min-w-0 text-fg2 [overflow-wrap:anywhere]">{CHANNELS[e.channel]}, {e.action}{e.edition ? `, édition du ${formatShortDate(e.edition)}` : ""}</span>
                      <span className="ml-auto flex gap-1.5">
                        <Chip color={e.ok ? "var(--ok)" : "var(--bad)"}>{e.ok ? e.action === CHECK ? "Contrôlée" : "Acceptée" : "Échec"}</Chip>
                        {e.visible === null ? null : <Chip color={e.visible ? "var(--ok)" : "var(--warn)"}>{e.visible ? "Vue à l'écran" : "Non vue à l'écran"}</Chip>}
                      </span>
                    </div>
                    {e.errors.length ? <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-[13px] text-fg2">{e.errors.map((x, j) => <li key={j} className="[overflow-wrap:anywhere]">{x}</li>)}</ul> : null}
                  </li>
                ))}
              </ul>
            ) : <p className="mt-1 text-[13.5px] text-fg2">Aucune publication directe enregistrée pour l&apos;instant.</p>}
          </div>
        </>
      )}
    </Card>
  );
}
