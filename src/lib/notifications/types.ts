import { z } from "zod";

/** Modèle commun des notifications (utilisable côté serveur et côté navigateur : aucune donnée sensible ici). */

export const CATEGORIES = ["briefing", "taches", "agenda", "devoirs", "cours", "myges", "psg", "transports", "trajet", "github", "systeme"] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_META: Record<Category, { label: string; help: string; sensitive: boolean; color: string }> = {
  briefing: { label: "Briefing du jour", help: "Une seule alerte par édition publiée et validée.", sensitive: false, color: "#5aa9ff" },
  taches: { label: "Tâches", help: "Rappels réglés sur chaque tâche.", sensitive: true, color: "#2fd08f" },
  agenda: { label: "Rendez-vous", help: "Rappel avant chaque rendez-vous ou événement.", sensitive: true, color: "#ff9d3d" },
  devoirs: { label: "Devoirs", help: "Rappel avant l'échéance.", sensitive: true, color: "#a56bff" },
  cours: { label: "Résumé de cours", help: "À la fin de chaque cours : deux phrases à écrire ou à dicter.", sensitive: true, color: "#7dd3fc" },
  myges: { label: "École (MyGES)", help: "Salle, campus, horaire, annulation, nouveau cours, note ou support.", sensitive: true, color: "#c084fc" },
  psg: { label: "PSG", help: "Composition, coup d'envoi, buts, fin du match.", sensitive: false, color: "#e5324b" },
  transports: { label: "Transports", help: "Perturbation confirmée sur ton trajet.", sensitive: false, color: "#d8b4e2" },
  trajet: { label: "Réveil et départ", help: "Le soir : réveil et départ du lendemain. Le matin : seulement si le départ avance.", sensitive: true, color: "#b06bff" },
  github: { label: "Projets GitHub", help: "Version publiée, fusion ou nouveauté importante.", sensitive: true, color: "#94a3b8" },
  systeme: { label: "DAILY", help: "Test, résumé après une période silencieuse, reconnexion nécessaire.", sensitive: false, color: "#3b82ff" },
};

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Heure attendue (HH:MM)");
const delays = z.array(z.number().int().min(0).max(43200)).max(5);
const on = z.boolean().default(true);

export const PrefsSchema = z.object({
  /** Interrupteur général : à false, plus rien n'est créé ni envoyé. */
  enabled: on,
  categories: z.object({ briefing: on, taches: on, agenda: on, devoirs: on, cours: on, myges: on, psg: on, transports: on, trajet: on, github: on, systeme: on }).prefault({}),
  quiet: z.object({ enabled: on, start: hhmm.default("23:00"), end: hhmm.default("07:00") }).prefault({}),
  shabbat: z.object({ enabled: on }).prefault({}),
  /** Écran verrouillé : « generic » masque le contenu des catégories sensibles. */
  preview: z.enum(["generic", "full"]).default("full"),
  /** Version des réglages : 2 = alertes détaillées, demandées par le propriétaire. */
  version: z.number().int().default(2),
  /** Délais par défaut (minutes avant), pour les éléments sans rappel réglé à la main. */
  reminders: z.object({ task: delays.default([]), appointment: delays.default([30]), homework: delays.default([1440]) }).prefault({}),
  sport: z.object({ lineup: on, kickoff: on, goals: on, end: on }).prefault({}),
  /** Dépôts suivis (« propriétaire/dépôt ») : enregistrés en base, jamais dans le code public. */
  repos: z.array(z.string().regex(/^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9._-]{1,100}$/, "Format attendu : propriétaire/dépôt")).max(5).default([]),
});
export type Prefs = z.infer<typeof PrefsSchema>;
export const DEFAULT_PREFS: Prefs = PrefsSchema.parse({});

/** Notification à créer. `dedupeKey` est unique en base : le même événement n'est jamais annoncé deux fois. */
export type Draft = {
  dedupeKey: string;
  category: Category;
  title: string;
  body: string;
  href: string;
  /** Au-delà, l'alerte n'a plus d'utilité : elle reste dans le centre mais n'est plus envoyée. */
  expiresAt?: string | null;
  /** Instant prévu (rappels) : sert à mesurer le retard réel. */
  dueAt?: string | null;
};

export type NotificationStatus = "new" | "queued" | "held" | "summarised" | "stale";

export type NotificationView = {
  id: string;
  category: Category;
  title: string;
  body: string;
  href: string;
  createdAt: string;
  readAt: string | null;
  status: NotificationStatus;
  /** Résultat réel des envois : « envoyée » = acceptée par le service push ; « reçue » = confirmée par l'appareil. */
  delivery: { sent: number; received: number; failed: number; pending: number; error: string | null };
};

export type DeviceView = { id: string; label: string; service: string; enabled: boolean; current: boolean; createdAt: string; lastSentAt: string | null; lastReceivedAt: string | null; lastError: string | null };
