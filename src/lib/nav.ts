export type Tone = "planning" | "mails" | "weather" | "transport" | "news" | "tech" | "security" | "psg" | "shabbat" | "motivation" | "github" | "gaming" | "dars" | "lastsun" | "innovation";

export const NAV = [
  { href: "/", label: "Aujourd'hui", icon: "today", group: "main" },
  { href: "/planning", label: "Planning", icon: "planning", group: "day" },
  { href: "/agenda", label: "Agenda", icon: "agenda", group: "day" },
  { href: "/taches", label: "Tâches", icon: "tasks", group: "day" },
  { href: "/ecole", label: "École", icon: "school", group: "day" },
  { href: "/mails", label: "Mails", icon: "mails", group: "day" },
  { href: "/meteo", label: "Météo", icon: "weather", group: "day" },
  { href: "/transports", label: "Transports", icon: "transport", group: "day" },
  { href: "/actus", label: "Actualités", icon: "news", group: "read" },
  { href: "/tech", label: "Tech & IA", icon: "tech", group: "read" },
  { href: "/psg", label: "PSG", icon: "psg", group: "read" },
  { href: "/football", label: "Football", icon: "football", group: "read" },
  { href: "/videos", label: "Vidéos", icon: "videos", group: "read" },
  { href: "/jeux", label: "Jeux vidéo", icon: "gaming", group: "read" },
  { href: "/innovations", label: "Innovations", icon: "innovation", group: "read" },
  { href: "/chabbat", label: "Chabbat", icon: "shabbat", group: "read" },
  { href: "/projets", label: "Projets GitHub", icon: "github", group: "read" },
  { href: "/archives", label: "Archives", icon: "archives", group: "more" },
  { href: "/recherche", label: "Recherche", icon: "search", group: "more" },
  { href: "/favoris", label: "Favoris", icon: "favorites", group: "more" },
  { href: "/reglages", label: "Réglages", icon: "settings", group: "more" },
] as const;

export type NavIcon = (typeof NAV)[number]["icon"];

/** Conserve l'édition consultée (?d=AAAA-MM-JJ) en naviguant d'une rubrique à l'autre. */
export function withEdition(href: string, date: string | null | undefined): string {
  if (!date) return href;
  return `${href}${href.includes("?") ? "&" : "?"}d=${date}`;
}
