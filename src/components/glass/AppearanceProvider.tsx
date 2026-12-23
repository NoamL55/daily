"use client";

import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { CALM_GLASS, DEFAULT_APPEARANCE, STORAGE_KEY, THEMES, WALL_PREVIEW_KEY, cssVars, normalizeAppearance, type Appearance } from "@/lib/appearance";
import { KEYS, type Key } from "@/lib/appearance-sync";
import { useAppearanceSync, type SyncState } from "./useAppearanceSync";
import { WALL_KEY, blobToDataUrl, idb, resizeImage } from "./wallpaper-store";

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
  /** Renvoie un message si la photo partagée n'a pas pu être retirée des autres appareils. */
  removeWallpaper: () => Promise<string | null>;
  sync: SyncState;
  sharePhoto: (on: boolean) => Promise<string | null>;
  restoreBackup: () => Promise<void>;
};

const AppearanceContext = createContext<Ctx | null>(null);

/** Sans réglage enregistré, l'apparence suit les préférences d'accessibilité de l'appareil. Un réglage choisi l'emporte. */
function systemDefaults(): Appearance {
  if (matchMedia("(prefers-reduced-transparency: reduce)").matches) return { ...DEFAULT_APPEARANCE, ...CALM_GLASS };
  if (matchMedia("(prefers-contrast: more)").matches) return { ...DEFAULT_APPEARANCE, ...CALM_GLASS, blur: DEFAULT_APPEARANCE.blur };
  return DEFAULT_APPEARANCE;
}

export function AppearanceProvider({ children }: { children: React.ReactNode }) {
  const [appearance, setAppearance] = useState<Appearance>(DEFAULT_APPEARANCE);
  const [systemLight, setSystemLight] = useState(false);
  const [customWallpaper, setCustom] = useState<string | null>(null);
  const hasCustomWallpaper = customWallpaper !== null;
  const [canRefract, setCanRefract] = useState(false);
  const [ready, setReady] = useState(false);
  const wallUrl = useRef<string | null>(null);
  const latest = useRef<Appearance>(DEFAULT_APPEARANCE);

  const showPhoto = useCallback((blob: Blob | null) => {
    if (wallUrl.current) URL.revokeObjectURL(wallUrl.current);
    wallUrl.current = blob ? URL.createObjectURL(blob) : null;
    setCustom(wallUrl.current);
  }, []);
  /** Enregistre la photo sur cet appareil et l'affiche ; null la retire. */
  const setPhoto = useCallback(async (blob: Blob | null) => {
    if (blob) {
      const preview = await blobToDataUrl(await resizeImage(blob, 48, 0.6));
      await idb("readwrite", (s) => s.put(blob, WALL_KEY));
      try {
        localStorage.setItem(WALL_PREVIEW_KEY, preview);
      } catch {}
    } else {
      await idb("readwrite", (s) => s.delete(WALL_KEY)).catch(() => {});
      try {
        localStorage.removeItem(WALL_PREVIEW_KEY);
      } catch {}
      setAppearance((a) => (a.wall === "custom" ? { ...a, wall: "nuit" } : a));
    }
    showPhoto(blob);
  }, [showPhoto]);

  const signedIn = usePathname() !== "/login";
  const { state: sync, touch, photoImported, sharePhoto, restore: restoreBackup } = useAppearanceSync({ enabled: ready && signedIn, latest, apply: setAppearance, setPhoto, defaults: systemDefaults });

  // Lecture initiale des réglages enregistrés sur cet appareil.
  useEffect(() => {
    let stored: unknown = null;
    try {
      stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    } catch {}
    const media = matchMedia("(prefers-color-scheme: light)");
    const onMedia = () => setSystemLight(media.matches);
    media.addEventListener("change", onMedia);
    latest.current = normalizeAppearance(stored ?? systemDefaults());
    setAppearance(latest.current);
    setSystemLight(media.matches);
    setCanRefract("chrome" in window && CSS.supports("backdrop-filter", "blur(1px)"));
    setReady(true);
    const readPhoto = () => idb<Blob | undefined>("readonly", (s) => s.get(WALL_KEY)).then((blob) => blob && showPhoto(blob)).catch(() => {});
    void readPhoto();
    // Un autre onglet a changé l'apparence : celui-ci suit.
    const onStorage = (e: StorageEvent) => {
      if (e.key === WALL_PREVIEW_KEY && e.newValue) void readPhoto();
      if (e.key !== STORAGE_KEY || !e.newValue) return;
      try {
        setAppearance(normalizeAppearance(JSON.parse(e.newValue)));
      } catch {}
    };
    addEventListener("storage", onStorage);
    return () => {
      media.removeEventListener("change", onMedia);
      removeEventListener("storage", onStorage);
    };
  }, [showPhoto]);

  const resolvedMode: "dark" | "light" = appearance.mode === "auto" ? (systemLight ? "light" : "dark") : appearance.mode;

  // Application en direct sur le document.
  useEffect(() => {
    if (!ready) return;
    latest.current = appearance;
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
  }, [appearance, resolvedMode, ready, canRefract, customWallpaper]);

  const update = useCallback((patch: Partial<Appearance>) => {
    setAppearance((a) => normalizeAppearance({ ...a, ...patch }));
    touch(Object.keys(patch) as Key[]);
  }, [touch]);

  const applyTheme = useCallback((id: string) => {
    const theme = THEMES.find((t) => t.id === id);
    if (theme) update({ theme: theme.id, accent: theme.accent, accent2: theme.accent2, wall: theme.wall });
  }, [update]);

  const reset = useCallback(() => {
    setAppearance(systemDefaults());
    touch(KEYS);
  }, [touch]);

  const importWallpaper = useCallback(async (file: File) => {
    if (!file.type.startsWith("image/")) return "Ce fichier n'est pas une image.";
    if (file.size > 25_000_000) return "Image trop lourde (25 Mo maximum).";
    try {
      await setPhoto(await resizeImage(file, 2560, 0.86));
      setAppearance((a) => ({ ...a, wall: "custom", theme: "perso" }));
      photoImported();
      return null;
    } catch {
      return "Impossible de lire cette image. Essaie un JPEG ou un PNG.";
    }
  }, [photoImported, setPhoto]);

  const removeWallpaper = useCallback(async () => {
    if (sync.photoShared) {
      const failure = await sharePhoto(false);
      if (failure) return failure;
    }
    await setPhoto(null);
    touch(["wall"]);
    return null;
  }, [setPhoto, sharePhoto, sync.photoShared, touch]);

  const value = useMemo(
    () => ({ appearance, resolvedMode, hasCustomWallpaper, customWallpaper, canRefract, update, applyTheme, reset, importWallpaper, removeWallpaper, sync, sharePhoto, restoreBackup }),
    [appearance, resolvedMode, hasCustomWallpaper, customWallpaper, canRefract, update, applyTheme, reset, importWallpaper, removeWallpaper, sync, sharePhoto, restoreBackup],
  );
  return <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>;
}

export function useAppearance(): Ctx {
  const ctx = useContext(AppearanceContext);
  if (!ctx) throw new Error("useAppearance doit être utilisé sous AppearanceProvider");
  return ctx;
}
