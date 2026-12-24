export type Tone = "planning" | "mails" | "weather" | "transport" | "news" | "tech" | "security" | "psg" | "shabbat" | "motivation" | "github" | "gaming" | "dars" | "lastsun" | "innovation";

export type NavIcon =
  | "today" | "listen" | "courseNotes" | "changes" | "planning" | "agenda" | "tasks" | "mails" | "weather" | "transport"
  | "school" | "timetable" | "grades" | "courses" | "schoolProjects" | "absences"
  | "news" | "world" | "france" | "paris" | "tech" | "innovation" | "gaming" | "videos"
  | "psg" | "football" | "live" | "standings"
  | "dars" | "lastsun" | "github"
  | "shabbat" | "favorites" | "archives" | "search" | "notifications" | "memory" | "settings";

export type NavItem = {
  href: string;
  label: string;
  icon: NavIcon;
  /** Libellé court, pour les cases étroites (barre d'onglets, feuille mobile). */
  short?: string;
};

export type NavGroupId = "quotidien" | "ecole" | "actus" | "sport" | "projets" | "perso";
export type NavGroup = { id: NavGroupId; label: string; items: readonly NavItem[] };

/**
 * Menu en groupes. Chaque lien pointe vers une page ou une vue (?vue=…, ?c=…) qui existe réellement :
 * le test tests/unit/nav.test.ts le vérifie.
 */
export const NAV_GROUPS: readonly NavGroup[] = [
  {
    id: "quotidien",
    label: "Mon quotidien",
    items: [
      { href: "/", label: "Aujourd'hui", icon: "today" },
      { href: "/ecouter", label: "Écouter", icon: "listen" },
      { href: "/planning", label: "Planning", icon: "planning" },
      { href: "/agenda", label: "Agenda", icon: "agenda" },
      { href: "/taches", label: "Tâches", icon: "tasks" },
      { href: "/mails", label: "Mails", icon: "mails" },
      { href: "/meteo", label: "Météo", icon: "weather" },
      { href: "/transports", label: "Transports", icon: "transport" },
    ],
  },
  {
    id: "ecole",
    label: "École",
    items: [
      { href: "/ecole", label: "Tableau de bord", icon: "school", short: "École" },
      { href: "/ecole?vue=planning", label: "Emploi du temps", icon: "timetable", short: "Emploi du temps" },
      { href: "/ecole?vue=notes", label: "Notes", icon: "grades" },
      { href: "/ecole?vue=cours", label: "Cours", icon: "courses" },
      { href: "/ecole?vue=resumes", label: "Résumés", icon: "courseNotes" },
      { href: "/ecole?vue=projets", label: "Projets", icon: "schoolProjects" },
      { href: "/ecole?vue=absences", label: "Absences", icon: "absences" },
      { href: "/ecole?vue=changements", label: "Changements", icon: "changes" },
    ],
  },
  {
    id: "actus",
    label: "Actualités",
    items: [
      { href: "/actus", label: "À la une", icon: "news" },
      { href: "/actus?c=monde", label: "Monde", icon: "world" },
      { href: "/actus?c=france", label: "France", icon: "france" },
      { href: "/actus?c=paris", label: "Paris", icon: "paris" },
      { href: "/tech", label: "Tech et IA", icon: "tech" },
      { href: "/innovations", label: "Innovations", icon: "innovation" },
      { href: "/jeux", label: "Jeux vidéo", icon: "gaming" },
      { href: "/videos", label: "Vidéos", icon: "videos" },
    ],
  },
  {
    id: "sport",
    label: "Sport",
    items: [
      { href: "/psg", label: "PSG", icon: "psg" },
      { href: "/football", label: "Football", icon: "football" },
      { href: "/psg?vue=direct", label: "Matchs en direct", icon: "live", short: "En direct" },
    ],
  },
  {
    id: "projets",
    label: "Mes projets",
    items: [
      { href: "/innovations/dars", label: "DARS", icon: "dars" },
      { href: "/innovations/dernier-soleil", label: "Le Dernier Soleil", icon: "lastsun", short: "Dernier Soleil" },
      { href: "/projets", label: "GitHub", icon: "github" },
    ],
  },
  {
    id: "perso",
    label: "Personnel",
    items: [
      { href: "/chabbat", label: "Chabbat", icon: "shabbat" },
      { href: "/favoris", label: "Favoris", icon: "favorites" },
      { href: "/archives", label: "Archives", icon: "archives" },
      { href: "/recherche", label: "Recherche", icon: "search" },
      { href: "/memoire", label: "Ma mémoire", icon: "memory", short: "Mémoire" },
      { href: "/reglages", label: "Réglages", icon: "settings" },
    ],
  },
];

/** Liste plate dérivée des groupes (compatibilité avec l'ancien export). */
export const NAV: readonly (NavItem & { group: NavGroupId })[] = NAV_GROUPS.flatMap((g) => g.items.map((item) => ({ ...item, group: g.id })));

/** Onglets de la barre inférieure mobile (le cinquième, « Plus », ouvre la feuille complète). */
export const MOBILE_TABS: readonly { href: string; label: string; icon: NavIcon; groups: readonly NavGroupId[]; paths: readonly string[] }[] = [
  { href: "/", label: "Accueil", icon: "today", groups: [], paths: ["/"] },
  { href: "/agenda", label: "Agenda", icon: "agenda", groups: [], paths: ["/agenda", "/planning"] },
  { href: "/actus", label: "Actus", icon: "news", groups: ["actus"], paths: [] },
  { href: "/psg", label: "Sport", icon: "psg", groups: ["sport"], paths: [] },
];

/** Adresse de création rapide d'une tâche (ouvre directement la feuille de création). */
export const QUICK_TASK_HREF = "/taches?nouveau=1";

function splitHref(href: string): { path: string; query: URLSearchParams } {
  const i = href.indexOf("?");
  return i < 0 ? { path: href, query: new URLSearchParams() } : { path: href.slice(0, i), query: new URLSearchParams(href.slice(i + 1)) };
}

/**
 * Entrée du menu correspondant à la page affichée : le chemin le plus précis l'emporte,
 * puis l'entrée dont tous les paramètres (?vue=…, ?c=…) correspondent. L'édition (?d=) est ignorée.
 */
export function activeNavItem(pathname: string, params: { get(name: string): string | null } | null): (NavItem & { group: NavGroupId }) | null {
  let best: (NavItem & { group: NavGroupId }) | null = null;
  let bestScore = -1;
  for (const item of NAV) {
    const { path, query } = splitHref(item.href);
    const pathMatch = path === "/" ? pathname === "/" : pathname === path || pathname.startsWith(`${path}/`);
    if (!pathMatch) continue;
    let ok = true;
    for (const [k, v] of query) if (params?.get(k) !== v) ok = false;
    if (!ok) continue;
    const score = path.length * 10 + [...query.keys()].length;
    if (score > bestScore) {
      best = item;
      bestScore = score;
    }
  }
  return best;
}

/** Conserve l'édition consultée (?d=AAAA-MM-JJ) en naviguant d'une rubrique à l'autre. */
export function withEdition(href: string, date: string | null | undefined): string {
  if (!date) return href;
  return `${href}${href.includes("?") ? "&" : "?"}d=${date}`;
}
