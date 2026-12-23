"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { normalizeAppearance, type Appearance } from "@/lib/appearance";
import { KEYS, mergeShared, outgoing, sameAppearance, type Key, type SharedAppearance } from "@/lib/appearance-sync";
import { WALL_BACKUP_KEY, WALL_KEY, idb, photoToShare } from "./wallpaper-store";

const META_KEY = "daily.appearance.sync.v1";
const BACKUP_KEY = "daily.appearance.before-sync";
const URL_LOOK = "/api/v1/appearance";
const URL_PHOTO = "/api/v1/appearance/photo";

type Meta = {
  base: Partial<Appearance> | null;
  pending: Key[];
  /** Dernière photo partagée vue ici, et celle à laquelle correspond la photo locale (null : photo gardée pour soi). */
  photo: string | null;
  local: string | null;
  /** Photo importée ici, par opposition à une copie reçue d'un autre appareil. */
  own: boolean;
  /** Envoi de photo à faire ou à refaire. */
  upload: string | null;
};
const EMPTY: Meta = { base: null, pending: [], photo: null, local: null, own: true, upload: null };

function readMeta(): Meta {
  try {
    return { ...EMPTY, ...JSON.parse(localStorage.getItem(META_KEY) || "{}") };
  } catch {
    return EMPTY;
  }
}
/** Toujours relu juste avant d'écrire : un réglage peut changer pendant un échange avec le serveur. */
function patchMeta(patch: Partial<Meta>): Meta {
  const next = { ...readMeta(), ...patch };
  try {
    localStorage.setItem(META_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

async function request<T>(url: string, method = "GET", body?: BodyInit, type?: string): Promise<T> {
  const r = await fetch(url, { method, body, cache: "no-store", headers: type ? { "Content-Type": type } : undefined });
  if (!r.ok) throw new Error(String(r.status));
  return (type === undefined && url === URL_PHOTO && method === "GET" ? r.blob() : r.json()) as Promise<T>;
}

export type SyncState = {
  /** off : pas de base ou pas connecté ; waiting : sera refait au retour du réseau. */
  status: "off" | "ok" | "waiting";
  /** La photo de cet appareil est celle de tous les appareils. */
  photoShared: boolean;
  hasBackup: boolean;
};

type Options = {
  enabled: boolean;
  latest: RefObject<Appearance>;
  apply: (change: (a: Appearance) => Appearance) => void;
  setPhoto: (blob: Blob | null) => Promise<void>;
  defaults: () => Appearance;
};

const comfort = () => matchMedia("(prefers-reduced-transparency: reduce)").matches || matchMedia("(prefers-contrast: more)").matches;

export function useAppearanceSync({ enabled, latest, apply, setPhoto, defaults }: Options) {
  const [state, setState] = useState<SyncState>({ status: "off", photoShared: false, hasBackup: false });
  const running = useRef(false);
  const again = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const last = useRef(0);

  const once = useCallback(async () => {
    const own = () => idb<Blob | undefined>("readonly", (s) => s.get(WALL_KEY)).catch(() => undefined);
    /** Avant le premier remplacement, l'apparence de cet appareil est mise de côté. */
    const backup = async () => {
      if (localStorage.getItem(BACKUP_KEY)) return;
      const photo = readMeta().own ? await own() : undefined;
      if (photo) await idb("readwrite", (s) => s.put(photo, WALL_BACKUP_KEY));
      localStorage.setItem(BACKUP_KEY, JSON.stringify(latest.current));
    };

    let shared = await request<SharedAppearance>(URL_LOOK);
    if (!shared.available) return "off" as const;

    const token = readMeta().upload;
    if (token) {
      const blob = await own();
      if (blob) {
        const { id } = await request<{ id: string }>(URL_PHOTO, "PUT", await photoToShare(blob), "image/jpeg");
        shared = { ...shared, photo: id };
        patchMeta({ photo: id, local: id });
      }
      if (readMeta().upload === token) patchMeta({ upload: null });
    }

    const custom = !sameAppearance(latest.current, defaults());
    let meta = readMeta();
    if (!shared.appearance) {
      // Rien de partagé encore : cet appareil donne le départ s'il a été personnalisé.
      if (custom) meta = patchMeta({ pending: KEYS });
    } else if (!meta.base && custom && !sameAppearance(latest.current, shared.appearance)) await backup();

    if (shared.photo !== meta.photo) {
      if (!shared.photo) {
        // Partage arrêté : la copie reçue disparaît, la photo importée ici reste.
        if (!meta.own) await setPhoto(null);
        // Le fond « photo » est oublié : si elle est partagée de nouveau, il sera repris.
        const base = meta.base?.wall === "custom" ? { ...meta.base, wall: undefined } : meta.base;
        meta = patchMeta({ photo: null, local: null, own: true, base });
      } else if (shared.photo !== meta.local) {
        const blob = await request<Blob>(URL_PHOTO);
        if (meta.own && (await own())) await backup();
        await setPhoto(blob);
        meta = patchMeta({ photo: shared.photo, local: shared.photo, own: false });
      }
    }

    const adopt = (from: SharedAppearance) => {
      const m = readMeta();
      const options = { comfort: comfort(), photoReady: Boolean(from.photo) && m.local === from.photo };
      if (from.appearance) {
        const look = from.appearance;
        const { base } = mergeShared(latest.current, m.base, look, m.pending, options);
        apply((a) => mergeShared(a, m.base, look, m.pending, options).next);
        patchMeta({ base });
      }
      return options;
    };
    const options = adopt(shared);
    const sending = readMeta().pending;
    if (sending.length) {
      const sent = { ...latest.current };
      const patch = outgoing(sent, sending, options);
      const after = Object.keys(patch).length ? await request<SharedAppearance>(URL_LOOK, "PUT", JSON.stringify(patch), "application/json") : null;
      // Un réglage changé pendant l'envoi reste à envoyer.
      patchMeta({ pending: readMeta().pending.filter((k) => !sending.includes(k) || latest.current[k] !== sent[k]) });
      if (after) adopt({ ...after, photo: shared.photo });
    }
    return "ok" as const;
  }, [apply, defaults, latest, setPhoto]);

  const refresh = useCallback((status?: SyncState["status"]) => {
    const m = readMeta();
    setState((s) => ({ status: status ?? s.status, photoShared: Boolean(m.upload) || Boolean(m.photo && m.local === m.photo), hasBackup: Boolean(localStorage.getItem(BACKUP_KEY)) }));
  }, []);

  const run = useCallback(async () => {
    if (running.current) {
      again.current = true;
      return;
    }
    running.current = true;
    do {
      again.current = false;
      last.current = Date.now();
      try {
        refresh(await once());
      } catch (error) {
        refresh(error instanceof Error && error.message === "401" ? "off" : "waiting");
      }
    } while (again.current);
    running.current = false;
  }, [once, refresh]);

  /** Note les réglages changés ici, puis envoie quand la main se pose. */
  const touch = useCallback((keys: readonly Key[]) => {
    patchMeta({ pending: [...new Set([...readMeta().pending, ...keys])] });
    if (!enabled) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void run(), 1500);
  }, [enabled, run]);

  useEffect(() => {
    if (!enabled) return;
    const first = setTimeout(() => void run(), 0);
    const back = () => {
      if (document.visibilityState === "hidden") {
        if (readMeta().pending.length) void run();
      } else if (Date.now() - last.current > 10_000) void run();
    };
    const online = () => void run();
    document.addEventListener("visibilitychange", back);
    addEventListener("focus", back);
    addEventListener("online", online);
    return () => {
      clearTimeout(first);
      document.removeEventListener("visibilitychange", back);
      removeEventListener("focus", back);
      removeEventListener("online", online);
    };
  }, [enabled, run]);

  /** Une photo vient d'être importée : elle suit si le partage est actif, sinon elle reste ici. */
  const photoImported = useCallback(() => {
    const m = readMeta();
    const shared = Boolean(m.upload) || Boolean(m.photo && m.local === m.photo);
    patchMeta({ own: true, local: null, upload: shared ? crypto.randomUUID() : null });
    refresh();
    touch(["wall", "theme"]);
  }, [refresh, touch]);

  const sharePhoto = useCallback(async (on: boolean): Promise<string | null> => {
    if (on) {
      patchMeta({ upload: crypto.randomUUID() });
      refresh();
      touch(["wall", "theme"]);
      return null;
    }
    try {
      await request(URL_PHOTO, "DELETE");
    } catch {
      return "La photo n'a pas pu être retirée des autres appareils. Réessaie avec du réseau.";
    }
    // La photo affichée ici reste ici ; les autres appareils retirent leur copie.
    patchMeta({ upload: null, photo: null, local: null, own: true });
    refresh();
    return null;
  }, [refresh, touch]);

  /** Reprend l'apparence mise de côté lors de la première synchronisation, puis l'envoie aux autres. */
  const restore = useCallback(async () => {
    let saved: Appearance;
    try {
      saved = normalizeAppearance(JSON.parse(localStorage.getItem(BACKUP_KEY)!));
    } catch {
      return;
    }
    const photo = await idb<Blob | undefined>("readonly", (s) => s.get(WALL_BACKUP_KEY)).catch(() => undefined);
    if (photo) {
      await setPhoto(photo);
      patchMeta({ own: true, local: null, upload: null });
      await idb("readwrite", (s) => s.delete(WALL_BACKUP_KEY)).catch(() => {});
    }
    localStorage.removeItem(BACKUP_KEY);
    apply(() => saved);
    refresh();
    touch(KEYS);
  }, [apply, refresh, setPhoto, touch]);

  return { state, touch, photoImported, sharePhoto, restore };
}
