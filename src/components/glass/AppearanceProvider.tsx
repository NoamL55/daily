"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { CALM_GLASS, DEFAULT_APPEARANCE, STORAGE_KEY, THEMES, WALL_PREVIEW_KEY, cssVars, normalizeAppearance, type Appearance } from "@/lib/appearance";

type Ctx = {
  appearance: Appearance;
  resolvedMode: "dark" | "light";
  hasCustomWallpaper: boolean;
  /** Adresse locale de la photo importée, disponible même quand un autre fond est choisi. */
  customWallpaper: string | null;
  canRefract: boolean;
  update: (patch: Partial<Appearance>) => void;
  applyTheme: (id: string) => void;
  reset: () => void;
  importWallpaper: (file: File) => Promise<string | null>;
  removeWallpaper: () => Promise<void>;
};

const AppearanceContext = createContext<Ctx | null>(null);

/** Sans réglage enregistré, l'apparence suit les préférences d'accessibilité de l'appareil. Un réglage choisi l'emporte. */
function systemDefaults(): Appearance {
  if (matchMedia("(prefers-reduced-transparency: reduce)").matches) return { ...DEFAULT_APPEARANCE, ...CALM_GLASS };
  if (matchMedia("(prefers-contrast: more)").matches) return { ...DEFAULT_APPEARANCE, ...CALM_GLASS, blur: DEFAULT_APPEARANCE.blur };
  return DEFAULT_APPEARANCE;
}

const DB = "daily";
const STORE = "kv";
const WALL_KEY = "wallpaper";

function idb<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction(STORE, mode);
      const request = run(tx.objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      tx.oncomplete = () => open.result.close();
    };
  });
}

async function resizeImage(file: File, max: number, quality: number): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("conversion impossible"))), "image/jpeg", quality));
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export function AppearanceProvider({ children }: { children: React.ReactNode }) {
  const [appearance, setAppearance] = useState<Appearance>(DEFAULT_APPEARANCE);
  const [systemLight, setSystemLight] = useState(false);
  const [customWallpaper, setCustom] = useState<string | null>(null);
  const hasCustomWallpaper = customWallpaper !== null;
  const [canRefract, setCanRefract] = useState(false);
  const [ready, setReady] = useState(false);
  const wallUrl = useRef<string | null>(null);

  // Lecture initiale des réglages enregistrés sur cet appareil.
  useEffect(() => {
    let stored: unknown = null;
    try {
      stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    } catch {}
    const media = matchMedia("(prefers-color-scheme: light)");
    const onMedia = () => setSystemLight(media.matches);
    media.addEventListener("change", onMedia);
    /* eslint-disable react-hooks/set-state-in-effect -- synchronisation unique avec le stockage du navigateur */
    setAppearance(normalizeAppearance(stored ?? systemDefaults()));
    setSystemLight(media.matches);
    setCanRefract("chrome" in window && CSS.supports("backdrop-filter", "blur(1px)"));
    setReady(true);
    /* eslint-enable react-hooks/set-state-in-effect */
    idb<Blob | undefined>("readonly", (s) => s.get(WALL_KEY))
      .then((blob) => {
        if (!blob) return;
        wallUrl.current = URL.createObjectURL(blob);
        setCustom(wallUrl.current);
      })
      .catch(() => {});
    return () => media.removeEventListener("change", onMedia);
  }, []);

  const resolvedMode: "dark" | "light" = appearance.mode === "auto" ? (systemLight ? "light" : "dark") : appearance.mode;

  // Application en direct sur le document.
  useEffect(() => {
    if (!ready) return;
    const root = document.documentElement;
    root.dataset.mode = resolvedMode;
    root.dataset.wall = appearance.wall;
    for (const [key, value] of Object.entries(cssVars(appearance))) root.style.setProperty(key, value);
    root.classList.toggle("refract", appearance.refraction && canRefract);
    if (appearance.wall === "custom" && wallUrl.current) root.style.setProperty("--wall-image", `url(${wallUrl.current})`);
    else if (appearance.wall !== "custom") root.style.removeProperty("--wall-image");
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", getComputedStyle(root).backgroundColor);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(appearance));
    } catch {}
  }, [appearance, resolvedMode, ready, canRefract, hasCustomWallpaper]);

  const update = useCallback((patch: Partial<Appearance>) => setAppearance((a) => normalizeAppearance({ ...a, ...patch })), []);

  const applyTheme = useCallback((id: string) => {
    const theme = THEMES.find((t) => t.id === id);
    if (theme) setAppearance((a) => ({ ...a, theme: theme.id, accent: theme.accent, accent2: theme.accent2, wall: theme.wall }));
  }, []);

  const reset = useCallback(() => setAppearance(systemDefaults()), []);

  const importWallpaper = useCallback(async (file: File) => {
    if (!file.type.startsWith("image/")) return "Ce fichier n'est pas une image.";
    if (file.size > 25_000_000) return "Image trop lourde (25 Mo maximum).";
    try {
      const blob = await resizeImage(file, 2560, 0.86);
      const preview = await blobToDataUrl(await resizeImage(file, 48, 0.6));
      await idb("readwrite", (s) => s.put(blob, WALL_KEY));
      try {
        localStorage.setItem(WALL_PREVIEW_KEY, preview);
      } catch {}
      if (wallUrl.current) URL.revokeObjectURL(wallUrl.current);
      wallUrl.current = URL.createObjectURL(blob);
      setCustom(wallUrl.current);
      setAppearance((a) => ({ ...a, wall: "custom", theme: "perso" }));
      document.documentElement.style.setProperty("--wall-image", `url(${wallUrl.current})`);
      return null;
    } catch {
      return "Impossible de lire cette image. Essaie un JPEG ou un PNG.";
    }
  }, []);

  const removeWallpaper = useCallback(async () => {
    await idb("readwrite", (s) => s.delete(WALL_KEY)).catch(() => {});
    try {
      localStorage.removeItem(WALL_PREVIEW_KEY);
    } catch {}
    if (wallUrl.current) URL.revokeObjectURL(wallUrl.current);
    wallUrl.current = null;
    setCustom(null);
    setAppearance((a) => (a.wall === "custom" ? { ...a, wall: "nuit" } : a));
  }, []);

  const value = useMemo(
    () => ({ appearance, resolvedMode, hasCustomWallpaper, customWallpaper, canRefract, update, applyTheme, reset, importWallpaper, removeWallpaper }),
    [appearance, resolvedMode, hasCustomWallpaper, customWallpaper, canRefract, update, applyTheme, reset, importWallpaper, removeWallpaper],
  );
  return <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>;
}

export function useAppearance(): Ctx {
  const ctx = useContext(AppearanceContext);
  if (!ctx) throw new Error("useAppearance doit être utilisé sous AppearanceProvider");
  return ctx;
}
