"use client";

import { BellOff, CheckCheck, CircleAlert, Mail, MailOpen, Settings2, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Empty } from "@/components/ui/Card";
import { announceUnread, api } from "@/lib/notifications/client";
import { CATEGORIES, CATEGORY_META, type Category, type NotificationView } from "@/lib/notifications/types";
import { formatTime, relativeTime, todayParis } from "@/lib/time";

type Reply = { unread: number; notifications: NotificationView[] };
const PAGE = 60;

const dayName = (iso: string) => {
  const day = todayParis(new Date(iso));
  if (day === todayParis()) return "Aujourd'hui";
  if (day === todayParis(new Date(Date.now() - 86400_000))) return "Hier";
  return new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", weekday: "long", day: "numeric", month: "long" }).format(new Date(iso));
};

/** Ce qui s'est vraiment passé, sans jamais présenter un envoi comme une réception. */
function deliveryText(n: NotificationView): { text: string; bad?: boolean } {
  const d = n.delivery;
  if (d.received) return { text: d.received > 1 ? `Reçue sur ${d.received} appareils` : "Reçue sur l'appareil" };
  if (d.sent) return { text: "Envoyée, réception non confirmée" };
  if (d.pending) return { text: d.error ? `Nouvel essai prévu : ${d.error}` : "Envoi en cours", bad: Boolean(d.error) };
  if (d.failed) return { text: `Non envoyée : ${d.error ?? "échec"}`, bad: true };
  if (n.status === "held") return { text: "Gardée ici pendant la période silencieuse" };
  if (n.status === "summarised") return { text: "Regroupée dans le résumé" };
  if (n.status === "stale") return { text: "Gardée ici sans alerte : trop tard pour être utile" };
  return { text: n.status === "new" ? "En attente d'envoi" : "Dans le centre seulement : aucun appareil activé" };
}

/** Contenu du pop-up des notifications : historique, filtres, lu / non lu, suppression. */
export function NotificationCenter({ onNavigate }: { onNavigate: () => void }) {
  const router = useRouter();
  const [list, setList] = useState<NotificationView[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [unread, setUnread] = useState(0);
  const [filter, setFilter] = useState<Category | null>(null);
  const [more, setMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const apply = useCallback((n: number) => {
    setUnread(n);
    announceUnread(n);
  }, []);

  const load = useCallback(async (category: Category | null, before?: string) => {
    try {
      const q = new URLSearchParams({ ...(category ? { categorie: category } : {}), ...(before ? { avant: before } : {}) });
      const r = await api<Reply>(`?${q}`);
      setList((old) => (before ? [...old, ...r.notifications.filter((x) => !old.some((o) => o.id === x.id))] : r.notifications));
      setMore(r.notifications.length >= PAGE);
      apply(r.unread);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chargement impossible");
    } finally {
      setLoaded(true);
    }
  }, [apply]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lecture du serveur à l'ouverture
    void load(null);
  }, [load]);

  // Retour dans l'app ou nouvelle alerte : l'état lu/non lu vient du serveur, donc des autres appareils aussi.
  useEffect(() => {
    const refresh = () => document.visibilityState === "visible" && void load(filter);
    const onMessage = (e: MessageEvent) => e.data?.type === "daily:notification" && refresh();
    document.addEventListener("visibilitychange", refresh);
    navigator.serviceWorker?.addEventListener("message", onMessage);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      navigator.serviceWorker?.removeEventListener("message", onMessage);
    };
  }, [filter, load]);

  async function change(next: NotificationView[], method: "PATCH" | "DELETE", body: unknown) {
    const before = list;
    setList(next);
    try {
      apply((await api<{ unread: number }>("", method, body)).unread);
      setError(null);
    } catch (e) {
      setList(before);
      setError(e instanceof Error ? e.message : "Modification impossible");
    }
  }
  const mark = (ids: string[] | null, read: boolean) => change(list.map((n) => (ids === null || ids.includes(n.id) ? { ...n, readAt: read ? (n.readAt ?? new Date().toISOString()) : null } : n)), "PATCH", { ids, read });
  const remove = (id: string) => change(list.filter((n) => n.id !== id), "DELETE", { ids: [id] });

  async function open(n: NotificationView) {
    if (!n.readAt) void mark([n.id], true);
    onNavigate();
    // « /notifications » désigne ce pop-up : rien d'autre à ouvrir.
    if (n.href !== "/notifications") router.push(n.href);
  }

  const days = [...new Set(list.map((n) => dayName(n.createdAt)))];
  const chip = "pressable h-9 flex-none rounded-full px-3.5 text-[13.5px] font-semibold";

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
        <p className="text-[14px] text-fg2" role="status">{!loaded ? "Chargement…" : unread ? `${unread} non lue${unread > 1 ? "s" : ""}` : "Tout est lu"}</p>
        <div className="flex gap-2">
          {unread ? <button type="button" onClick={() => mark(null, true)} className={`${chip} inline-flex items-center gap-1.5 bg-fill2`}><CheckCheck size={15} aria-hidden />Tout marquer lu</button> : null}
          <Link href="/reglages/notifications" onClick={onNavigate} className={`${chip} inline-flex items-center gap-1.5 bg-fill2`}><Settings2 size={15} aria-hidden />Régler</Link>
        </div>
      </div>
      <div className="-mx-3 mb-3 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]" role="group" aria-label="Filtrer par catégorie">
        {[null, ...CATEGORIES].map((c) => (
          <button key={c ?? "toutes"} type="button" aria-pressed={filter === c} onClick={() => { setFilter(c); void load(c); }} className={chip} style={filter === c ? { background: "var(--accent)", color: "#fff" } : { background: "var(--fill-2)" }}>
            {c ? CATEGORY_META[c].label : "Toutes"}
          </button>
        ))}
      </div>
      {error ? <p role="alert" className="well mb-3 px-4 py-3 text-[13.5px] text-bad">{error}</p> : null}

      {list.length ? days.map((day) => (
        <section key={day} className="mb-4" aria-label={day}>
          <h3 className="title mb-2 px-1 text-[14px] text-fg2 first-letter:uppercase">{day}</h3>
          <div className="well overflow-hidden">
            <ul className="divide-y divide-line">
              {list.filter((n) => dayName(n.createdAt) === day).map((n) => {
                const d = deliveryText(n);
                return (
                  <li key={n.id} className="flex items-start gap-1 py-1 pl-4 pr-1.5">
                    <a href={n.href} onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); void open(n); }} className="pressable min-w-0 flex-1 py-2.5">
                      <span className="flex items-center gap-2 text-[12.5px] text-fg3">
                        <span className="dot flex-none" style={{ color: n.readAt ? "transparent" : CATEGORY_META[n.category].color }} />
                        <span className="min-w-0 break-words">{CATEGORY_META[n.category].label}</span>
                        <time dateTime={n.createdAt} title={relativeTime(n.createdAt)} className="num flex-none">{formatTime(n.createdAt)}</time>
                        {n.readAt ? null : <span className="sr-only">non lue</span>}
                      </span>
                      <span className={`mt-0.5 block break-words text-[15px] ${n.readAt ? "text-fg2" : "font-semibold"}`}>{n.title}</span>
                      <span className="block break-words text-[14px] text-fg2">{n.body}</span>
                      <span className={`mt-1 flex items-start gap-1 text-[12px] ${d.bad ? "text-bad" : "text-fg3"}`}>{d.bad ? <CircleAlert size={13} className="mt-px flex-none" aria-hidden /> : null}{d.text}</span>
                    </a>
                    <button type="button" onClick={() => mark([n.id], !n.readAt)} aria-label={n.readAt ? `Marquer « ${n.title} » non lue` : `Marquer « ${n.title} » lue`} title={n.readAt ? "Marquer non lue" : "Marquer lue"} className="pressable grid size-11 flex-none place-items-center rounded-full text-fg3">{n.readAt ? <Mail size={17} aria-hidden /> : <MailOpen size={17} aria-hidden />}</button>
                    <button type="button" onClick={() => remove(n.id)} aria-label={`Supprimer « ${n.title} »`} title="Supprimer" className="pressable grid size-11 flex-none place-items-center rounded-full text-fg3"><Trash2 size={17} aria-hidden /></button>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      )) : !loaded || error ? null : (
        <Empty icon={<BellOff size={26} />} title={filter ? "Rien dans cette catégorie" : "Aucune notification"}>Les alertes arrivent ici, même quand elles ne sont pas envoyées sur tes appareils.</Empty>
      )}
      {more && list.length ? <button type="button" onClick={() => void load(filter, list[list.length - 1].createdAt)} className="pressable well h-11 w-full text-[14px] font-semibold">Voir les plus anciennes</button> : null}
    </div>
  );
}
