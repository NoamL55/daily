/** Côté navigateur : capacités de l'appareil, abonnement push, appels à l'API des notifications. */

export type Capability = "ready" | "ios-install" | "ios-old" | "denied" | "unsupported";

export function isStandalone(): boolean {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** iPad récent : se présente comme un Mac, mais avec un écran tactile. */
export function isIos(): boolean {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

export function capability(): Capability {
  const push = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  // Sur iPhone, seule l'application ajoutée à l'écran d'accueil peut recevoir des alertes (iOS 16.4 ou plus).
  if (isIos() && !isStandalone()) return "ios-install";
  if (!push) return isIos() ? "ios-old" : "unsupported";
  return Notification.permission === "denied" ? "denied" : "ready";
}

export function deviceLabel(): string {
  const ua = navigator.userAgent;
  const device = /iPhone/.test(ua) ? "iPhone" : isIos() ? "iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "Appareil";
  if (device === "iPhone" || device === "iPad") return `${device}, application installée`;
  const browser = /Edg\//.test(ua) ? "Edge" : /Firefox\//.test(ua) ? "Firefox" : /OPR\//.test(ua) ? "Opera" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "navigateur";
  return `${device}, ${browser}`;
}

export class ApiError extends Error {}

export async function api<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/v1/notifications${path}`, { method, credentials: "same-origin", cache: "no-store", ...(body !== undefined ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}) });
  } catch {
    throw new ApiError("Pas de connexion : réessaie une fois en ligne.");
  }
  const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok || !data) throw new ApiError(data?.error ?? `Le serveur a répondu ${res.status}`);
  return data;
}

const keyBytes = (key: string) => Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

/** À n'appeler que depuis un appui de l'utilisateur : c'est là que le navigateur demande l'autorisation. */
export async function enablePush(publicKey: string): Promise<void> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new ApiError(permission === "denied" ? "Autorisation refusée. Tu peux la rétablir dans les réglages de l'appareil ou du navigateur." : "Autorisation non accordée : rien n'a été activé.");
  await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
  const registration = await navigator.serviceWorker.ready;
  const options = { userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) };
  let sub: PushSubscription;
  try {
    // Un ancien abonnement peut être lié à une autre clé ou avoir expiré : on repart d'un abonnement neuf.
    await (await registration.pushManager.getSubscription())?.unsubscribe();
    sub = await registration.pushManager.subscribe(options);
  } catch {
    throw new ApiError("Le navigateur n'a pas pu s'abonner. Vérifie ta connexion et que les notifications ne sont pas bloquées par le système.");
  }
  await api("/devices", "POST", { subscription: sub.toJSON(), label: deviceLabel() });
}

export async function unsubscribeLocal(): Promise<void> {
  if (!("serviceWorker" in navigator)) return;
  const registration = await navigator.serviceWorker.getRegistration();
  await (await registration?.pushManager?.getSubscription())?.unsubscribe();
}

export const UNREAD_EVENT = "daily:unread";
export function announceUnread(unread: number) {
  window.dispatchEvent(new CustomEvent(UNREAD_EVENT, { detail: unread }));
}
