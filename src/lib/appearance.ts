/** Apparence personnalisable : thèmes, couleurs, fonds d'écran et réglages du verre. */

export type Mode = "auto" | "dark" | "light";

export type Appearance = {
  mode: Mode;
  theme: string;
  accent: string;
  accent2: string;
  /** Identifiant d'un fond généré, ou "custom" pour une photo importée. */
  wall: string;
  /** 0 = verre presque opaque, 100 = verre presque invisible. */
  transparency: number;
  blur: number;
  saturation: number;
  /** Voile posé sur le fond d'écran pour garder le texte lisible. */
  dim: number;
  wallBlur: number;
  radius: number;
  /** Déformation de l'arrière-plan sous les barres (Chromium uniquement). */
  refraction: boolean;
};

export const THEMES = [
  { id: "nuit", name: "Nuit DAILY", accent: "#3b82ff", accent2: "#a56bff", wall: "nuit" },
  { id: "aurore", name: "Aurore", accent: "#19c98f", accent2: "#4c8dff", wall: "aurore" },
  { id: "crepuscule", name: "Crépuscule", accent: "#ff7a3d", accent2: "#ff4d94", wall: "crepuscule" },
  { id: "ocean", name: "Océan", accent: "#16c2e8", accent2: "#2f6bff", wall: "ocean" },
  { id: "parc", name: "Parc des Princes", accent: "#e5324b", accent2: "#2f5fd6", wall: "parc" },
  { id: "sable", name: "Sable doré", accent: "#e8b84a", accent2: "#c9682a", wall: "sable" },
  { id: "graphite", name: "Graphite", accent: "#9aa6bd", accent2: "#6b7690", wall: "graphite" },
  { id: "prisme", name: "Prisme", accent: "#8b5cff", accent2: "#ff4d6d", wall: "prisme" },
] as const;

export const WALLPAPERS = THEMES.map((t) => ({ id: t.wall, name: t.name }));

export const ACCENTS = ["#3b82ff", "#16c2e8", "#19c98f", "#8bd43a", "#e8b84a", "#ff7a3d", "#e5324b", "#ff4d94", "#a56bff", "#8b5cff", "#9aa6bd"];

export const DEFAULT_APPEARANCE: Appearance = {
  mode: "dark",
  theme: "nuit",
  accent: "#3b82ff",
  accent2: "#a56bff",
  wall: "nuit",
  transparency: 70,
  blur: 30,
  saturation: 180,
  dim: 28,
  wallBlur: 0,
  radius: 28,
  refraction: true,
};

/** Verre presque opaque, sans flou : pour « Réduire la transparence » ou « Augmenter le contraste ». */
export const CALM_GLASS = { transparency: 0, blur: 0, dim: 60 } as const;

export const STORAGE_KEY = "daily.appearance.v1";
export const WALL_PREVIEW_KEY = "daily.wallpaper.preview";

const HEX = /^#[0-9a-f]{6}$/i;
const clamp = (v: unknown, min: number, max: number, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback);

/** Nettoie une valeur lue depuis le stockage local (jamais de confiance aveugle). */
export function normalizeAppearance(input: unknown): Appearance {
  const d = DEFAULT_APPEARANCE;
  if (!input || typeof input !== "object") return d;
  const v = input as Record<string, unknown>;
  const wallIds = WALLPAPERS.map((w) => w.id as string);
  return {
    mode: v.mode === "auto" || v.mode === "light" || v.mode === "dark" ? v.mode : d.mode,
    theme: typeof v.theme === "string" ? v.theme.slice(0, 30) : d.theme,
    accent: typeof v.accent === "string" && HEX.test(v.accent) ? v.accent : d.accent,
    accent2: typeof v.accent2 === "string" && HEX.test(v.accent2) ? v.accent2 : d.accent2,
    wall: typeof v.wall === "string" && (v.wall === "custom" || wallIds.includes(v.wall)) ? v.wall : d.wall,
    transparency: clamp(v.transparency, 0, 100, d.transparency),
    blur: clamp(v.blur, 0, 60, d.blur),
    saturation: clamp(v.saturation, 100, 240, d.saturation),
    dim: clamp(v.dim, 0, 80, d.dim),
    wallBlur: clamp(v.wallBlur, 0, 40, d.wallBlur),
    radius: clamp(v.radius, 10, 38, d.radius),
    refraction: typeof v.refraction === "boolean" ? v.refraction : d.refraction,
  };
}

export function glassAlpha(transparency: number): number {
  return Math.round((0.74 - (transparency / 100) * 0.68) * 1000) / 1000;
}

export function cssVars(a: Appearance): Record<string, string> {
  return {
    "--accent": a.accent,
    "--accent-2": a.accent2,
    "--glass-alpha": String(glassAlpha(a.transparency)),
    "--glass-blur": `${a.blur}px`,
    "--glass-sat": `${a.saturation}%`,
    "--wall-dim": String(a.dim / 100),
    "--wall-blur": `${a.wallBlur}px`,
    "--radius": `${a.radius}px`,
  };
}

/**
 * Script exécuté avant le premier affichage : applique l'apparence enregistrée
 * pour éviter tout flash de thème. Volontairement minuscule et sans dépendance.
 */
export const BOOT_SCRIPT = `(function(){try{var d=document.documentElement,s=JSON.parse(localStorage.getItem(${JSON.stringify(STORAGE_KEY)})||"null"),q=function(x){return matchMedia("(prefers-"+x+")").matches};if(!s){s=q("reduced-transparency: reduce")?{transparency:0,blur:0,dim:60}:q("contrast: more")?{transparency:0,dim:60}:{}}var m=s.mode||"dark";if(m==="auto")m=matchMedia("(prefers-color-scheme: light)").matches?"light":"dark";d.dataset.mode=m;d.dataset.wall=s.wall||"nuit";var h=/^#[0-9a-f]{6}$/i,n=function(v,a,b,f){return typeof v==="number"&&isFinite(v)?Math.min(b,Math.max(a,v)):f},t=n(s.transparency,0,100,70),st=d.style;if(h.test(s.accent))st.setProperty("--accent",s.accent);if(h.test(s.accent2))st.setProperty("--accent-2",s.accent2);st.setProperty("--glass-alpha",String(Math.round((0.74-t/100*0.68)*1000)/1000));st.setProperty("--glass-blur",n(s.blur,0,60,30)+"px");st.setProperty("--glass-sat",n(s.saturation,100,240,180)+"%");st.setProperty("--wall-dim",String(n(s.dim,0,80,28)/100));st.setProperty("--wall-blur",n(s.wallBlur,0,40,0)+"px");st.setProperty("--radius",n(s.radius,10,38,28)+"px");if(s.wall==="custom"){var p=localStorage.getItem(${JSON.stringify(WALL_PREVIEW_KEY)});if(p&&p.indexOf("data:image/")===0)st.setProperty("--wall-image","url("+p+")")}if(s.refraction!==false&&window.chrome&&CSS.supports("backdrop-filter","blur(1px)"))d.classList.add("refract")}catch(e){document.documentElement.dataset.mode="dark";document.documentElement.dataset.wall="nuit"}})();`;
