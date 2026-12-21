/**
 * Extraction des sujets à illustrer pour un article (fonctions pures, sans réseau).
 *
 * Deux familles :
 * - sujets EXACTS : un nom propre (personne, équipe, entreprise, produit, jeu, lieu). L'image montre
 *   ce sujet précis (Dembélé blessé → une photo de Dembélé ; AMD → l'entreprise et ses produits ; Paris → la ville) ;
 * - sujets THÉMATIQUES : un thème général (intelligence artificielle, sécurité informatique…). L'image est
 *   une illustration d'ambiance, toujours marquée comme telle.
 *
 * Confidentialité : seuls les NOMS de sujets publics sortent de ce module (titres de pages Wikipédia ou
 * mots-clés de thème). Le résumé de l'article sert uniquement à compléter un nom propre du titre
 * (« Dembélé » → « Ousmane Dembélé ») ; il n'est jamais transmis à un fournisseur.
 */

export type SubjectKind = "person" | "team" | "company" | "product" | "game" | "place" | "organization" | "topic" | "unknown";

export type Subject = {
  /** Titre de page Wikipédia visé (ou nom propre tel quel). */
  query: string;
  kind: SubjectKind;
  /** true = nom propre (photo du sujet) ; false = thème (illustration d'ambiance). */
  exact: boolean;
  /** Mot-clé anglais pour les banques d'images optionnelles (thèmes uniquement). */
  en?: string;
  /** Origine, pour le diagnostic : explicit, alias, title, tags, summary, theme, section. */
  from: string;
  /** Langue Wikipédia préférée. */
  lang?: "fr" | "en";
};

export type SubjectInput = {
  title: string;
  subtitle?: string;
  summary?: string;
  category?: string;
  tags?: string[];
  section: string;
  /** Sujets explicites fournis par le briefing (champ `subjects`, ou champs typés éventuels). */
  explicit?: Array<{ name: string; kind?: SubjectKind }>;
  /** Entités connues de l'édition (effectif du PSG, jeux de la rubrique…) pour compléter un nom partiel. */
  known?: Array<{ name: string; kind: SubjectKind }>;
};

export type Subjects = { exact: Subject[]; thematic: Subject[] };

/** Alias publics : forme courte ou sigle → titre exact de la page Wikipédia. */
const ALIASES: Array<{ re: RegExp; query: string; kind: SubjectKind; lang?: "fr" | "en" }> = [
  { re: /\b(?:GTA|Grand Theft Auto)\s*(?:6|VI)\b/i, query: "Grand Theft Auto VI", kind: "game" },
  { re: /\b(?:GTA|Grand Theft Auto)\s*(?:5|V)\b/i, query: "Grand Theft Auto V", kind: "game" },
  { re: /\bPSG\b|\bParis Saint-Germain\b|\bParis SG\b/i, query: "Paris Saint-Germain Football Club", kind: "team" },
  { re: /\bOM\b|\bOlympique de Marseille\b/, query: "Olympique de Marseille", kind: "team" },
  { re: /\bOL\b|\bOlympique lyonnais\b/i, query: "Olympique lyonnais", kind: "team" },
  { re: /\bOpenAI\b/i, query: "OpenAI", kind: "company" },
  { re: /\bChatGPT\b/i, query: "ChatGPT", kind: "product" },
  { re: /\bAMD\b|\bAdvanced Micro Devices\b/, query: "Advanced Micro Devices", kind: "company" },
  { re: /\bRyzen\b/, query: "AMD Ryzen", kind: "product" },
  { re: /\bRadeon\b/, query: "Radeon", kind: "product" },
  { re: /\bNvidia\b|\bNVIDIA\b/, query: "Nvidia", kind: "company" },
  { re: /\bGeForce\b/, query: "GeForce", kind: "product" },
  { re: /\bIntel\b/, query: "Intel", kind: "company" },
  { re: /\bUnreal Engine\b|\bUE ?5\b/, query: "Unreal Engine", kind: "product" },
  { re: /\bUnity\b/, query: "Unity (moteur de jeu)", kind: "product" },
  { re: /\bGodot\b/, query: "Godot (moteur de jeu)", kind: "product" },
  { re: /\bBlender\b/, query: "Blender", kind: "product" },
  { re: /\bSwitch 2\b/i, query: "Nintendo Switch 2", kind: "product" },
  { re: /\bPS5\b|\bPlayStation 5\b/i, query: "PlayStation 5", kind: "product" },
  { re: /\bXbox\b/, query: "Xbox", kind: "product" },
  { re: /\bSteam\b/, query: "Steam", kind: "product" },
  { re: /\bEpic Games\b/, query: "Epic Games", kind: "company" },
  { re: /\bRockstar\b/, query: "Rockstar Games", kind: "company" },
  { re: /\bUbisoft\b/, query: "Ubisoft", kind: "company" },
  { re: /\bNintendo\b/, query: "Nintendo", kind: "company" },
  { re: /\bMicrosoft\b/, query: "Microsoft", kind: "company" },
  { re: /\bApple\b/, query: "Apple", kind: "company" },
  { re: /\biPhone\b/, query: "iPhone", kind: "product" },
  { re: /\bGoogle\b/, query: "Google", kind: "company" },
  { re: /\bGemini\b/, query: "Google Gemini", kind: "product" },
  { re: /\bMeta\b(?! ?Quest)/, query: "Meta Platforms", kind: "company" },
  { re: /\bTesla\b/, query: "Tesla (entreprise)", kind: "company" },
  { re: /\bSpaceX\b/, query: "SpaceX", kind: "company" },
  { re: /\bRATP\b/, query: "Régie autonome des transports parisiens", kind: "organization" },
  { re: /\bSNCF\b/, query: "Société nationale des chemins de fer français", kind: "organization" },
  { re: /\bUE\b(?! ?5)|\bUnion européenne\b/, query: "Union européenne", kind: "organization" },
  { re: /\bONU\b/, query: "Organisation des Nations unies", kind: "organization" },
  { re: /\bOTAN\b/, query: "Organisation du traité de l'Atlantique nord", kind: "organization" },
  { re: /\bLigue des champions\b/i, query: "Ligue des champions de l'UEFA", kind: "organization" },
  { re: /\bLigue 1\b/i, query: "Championnat de France de football", kind: "organization" },
  { re: /\bÉlysée\b/, query: "Palais de l'Élysée", kind: "place" },
];

/** Thèmes : mots-clés du titre / de la catégorie / des étiquettes → page Wikipédia thématique. */
const THEMES: Array<{ re: RegExp; query: string; en: string }> = [
  { re: /\bagents? (?:d['’])?(?:IA|intelligents?|autonomes?)\b/i, query: "Agent intelligent", en: "artificial intelligence robot" },
  { re: /\bIA\b|\bAI\b|intelligence artificielle|\bLLM\b|modèles? de langage|apprentissage automatique/i, query: "Intelligence artificielle", en: "artificial intelligence" },
  { re: /cyberattaque|cybersécurité|rançongiciel|ransomware|fuite de données|piratage|faille de sécurité|vulnérabilité/i, query: "Sécurité informatique", en: "cyber security" },
  { re: /\bGPU\b|cartes? graphiques?/i, query: "Processeur graphique", en: "graphics card" },
  { re: /\bCPU\b|processeurs?\b|puces?\b|semi-conducteurs?/i, query: "Microprocesseur", en: "computer chip" },
  { re: /centres? de données|data ?centers?/i, query: "Centre de données", en: "data center" },
  { re: /smartphones?|téléphones? portables?/i, query: "Smartphone", en: "smartphone" },
  { re: /transferts?\b|mercato/i, query: "Transfert (football)", en: "football stadium" },
  { re: /blessure|blessé|infirmerie/i, query: "Kinésithérapie", en: "sports injury" },
  { re: /\bgrèves?\b/i, query: "Grève", en: "strike protest" },
  { re: /\bmétro\b|\bRER\b/i, query: "Métro de Paris", en: "paris metro" },
  { re: /\bTGV\b/, query: "TGV", en: "train" },
  { re: /élections?|scrutin|législatives|présidentielle/i, query: "Élection", en: "election vote" },
  { re: /tempête|intempéries|inondations?/i, query: "Tempête", en: "storm" },
  { re: /séisme|tremblement de terre/i, query: "Séisme", en: "earthquake" },
  { re: /incendies?\b|feux? de forêt/i, query: "Incendie", en: "fire" },
  { re: /inflation|pouvoir d'achat/i, query: "Inflation", en: "inflation money" },
  { re: /\bbourses?\b|marchés financiers/i, query: "Bourse (économie)", en: "stock market" },
  { re: /\bfusées?\b|\bspatiale?s?\b|satellites?/i, query: "Vol spatial", en: "rocket launch" },
  { re: /climat|réchauffement|canicule/i, query: "Réchauffement climatique", en: "climate change" },
  { re: /hôpita|santé|épidémie|vaccin/i, query: "Hôpital", en: "hospital" },
  { re: /\bopen source\b|logiciel libre/i, query: "Logiciel libre", en: "open source code" },
  { re: /moteurs? de jeu|game engine|shaders?|ray ?tracing|Unreal Engine|\bUnity\b|\bGodot\b/i, query: "Moteur de jeu", en: "game development" },
];

/** Illustration par défaut d'une rubrique (thème sûr, jamais un événement). */
const SECTION_DEFAULT: Record<string, Array<{ query: string; en: string; kind: SubjectKind }>> = {
  psg: [{ query: "Parc des Princes", en: "football stadium", kind: "place" }],
  football: [{ query: "Football", en: "football", kind: "topic" }],
  jeux: [{ query: "Jeu vidéo", en: "video game", kind: "topic" }, { query: "Manette de jeu", en: "game controller", kind: "topic" }],
  gamedev: [{ query: "Développement de jeux vidéo", en: "game development", kind: "topic" }, { query: "Jeu vidéo", en: "video game", kind: "topic" }, { query: "Programmation informatique", en: "programming code", kind: "topic" }],
  tech: [{ query: "Informatique", en: "technology", kind: "topic" }, { query: "Ordinateur", en: "computer", kind: "topic" }],
  paris: [{ query: "Paris", en: "paris", kind: "place" }],
};

const SPORT_SECTIONS = new Set(["psg", "football"]);

/** Mots à majuscule qui ne sont pas des noms propres (début de phrase, titres de presse). */
const STOP = new Set(
  (
    "Une Un Le La Les L Des Du De D Au Aux Et Ou En Pour Par Sur Avec Dans Selon Après Avant Face Comment Pourquoi Quand Nouvelle Nouveau Nouveaux Nouvelles " +
    "Ce Cet Cette Ces Son Sa Ses Leur Leurs Il Elle Ils Elles On Mais Encore Déjà Rien Tout Tous Toute Toutes Plus Moins Trop Très Pas Aucun Aucune Chaque " +
    "Certains Plusieurs Quel Quelle Quels Quelles Voici Voilà Enfin Ainsi Alors Hier Aujourd Demain Ici Là Si Ne Faut Peut Fin Début Retour Hausse Baisse " +
    "Record Incident Alerte Mise Point Bilan Guide Test Essai Analyse Enquête Officiel Officielle Grand Grande Petit Petite Blessure Blessé Blessée Transfert " +
    "Mercato Grève Accord Victoire Défaite Match Annonce Sortie Lancement Mise Prix Vente Ventes Rachat Fuite Cyberattaque Panne Polémique Exclusif Exclusivité " +
    "Breaking Urgent Direct Vidéo Photos Interview Entretien Opinion Tribune Le Les Premier Première Premiers Dernier Dernière Derniers Deux Trois Quatre " +
    "Mort Décès Arrivée Départ Prolongation Signature Prêt Retard Report Reprise Fermeture Ouverture Hommage Victoires Défaites Selon Exemple Bonne Mauvaise " +
    "Janvier Février Mars Avril Mai Juin Juillet Août Septembre Octobre Novembre Décembre Lundi Mardi Mercredi Jeudi Vendredi Samedi Dimanche"
  ).split(/\s+/),
);

/** Sigles qui ne désignent pas un sujet illustrable seul. */
const WEAK_ACRONYMS = new Set(["IA", "AI", "GPU", "CPU", "LLM", "RER", "TGV", "PDG", "CEO", "USA", "FAQ", "API", "VR", "AR", "OS", "PC", "TV", "HD", "UHD", "MAJ", "DLC", "FPS", "RPG", "MMO", "SDK", "UE", "OM", "OL", "PSG", "AMD", "UE5"]);

export function normalize(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/** Groupes de mots à majuscule (noms propres) et sigles d'un texte, avec un nombre éventuel (« Switch 2 »). */
export function properNouns(text: string): string[] {
  // La ponctuation sépare deux groupes (« Paris : la Seine » → « Paris », « Seine »).
  const words = text.replace(/[«»"“”:;,!?()[\]…/|]|\.(?=\s|$)|\s[–—-]\s/g, " ¦ ").split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let current: string[] = [];
  const flush = () => {
    if (current.length) out.push(current.join(" "));
    current = [];
  };
  for (const w of words) {
    const clean = w.replace(/^(?:[ldjnmstc]|qu)['’]/i, "").replace(/['’]s$/, "").replace(/[.'’]+$/, "");
    const isAcronym = /^[A-Z0-9][A-Z0-9&.-]{1,}$/.test(clean) && /[A-Z]/.test(clean);
    const isProper = /^[A-ZÀ-Ý][\p{Ll}]/u.test(clean) && !STOP.has(clean);
    const isNumberAfter = /^(?:\d{1,4}|[IVX]{1,4})$/.test(clean) && current.length > 0;
    const isLink = /^(?:de|du|des|d|von|van|da|di|dos|ibn|bin|al)$/.test(clean) && current.length > 0 && current.length < 3;
    if (w === "¦") flush();
    else if (isAcronym || isProper || isNumberAfter) current.push(clean);
    else if (isLink) current.push(clean);
    else flush();
  }
  flush();
  // Un groupe ne se termine pas par une particule (« Saint-Germain de » → « Saint-Germain »).
  return [...new Set(out.map((g) => g.replace(/(?:\s(?:de|du|des|d|von|van|da|di|dos|ibn|bin|al))+$/, "").trim()).filter((g) => g.length >= 2 && g.length <= 80))];
}

function push(list: Subject[], s: Subject) {
  const key = normalize(s.query);
  if (!list.some((x) => normalize(x.query) === key)) list.push(s);
}

/** Lit les champs explicites éventuels d'un article (subjects, people, teams…), sans dépendre du schéma exact. */
export function explicitSubjects(article: Record<string, unknown>): Array<{ name: string; kind?: SubjectKind }> {
  const out: Array<{ name: string; kind?: SubjectKind }> = [];
  const fields: Array<[string, SubjectKind | undefined]> = [
    ["subjects", undefined],
    ["people", "person"],
    ["persons", "person"],
    ["players", "person"],
    ["teams", "team"],
    ["companies", "company"],
    ["products", "product"],
    ["games", "game"],
    ["places", "place"],
  ];
  for (const [field, kind] of fields) {
    const value = article[field];
    if (!Array.isArray(value)) continue;
    for (const v of value) {
      if (typeof v === "string" && v.trim()) out.push({ name: v.trim().slice(0, 120), kind });
      else if (v && typeof v === "object" && typeof (v as { name?: unknown }).name === "string") out.push({ name: String((v as { name: string }).name).trim().slice(0, 120), kind });
    }
  }
  return out;
}

/**
 * Sujets ordonnés du plus pertinent au moins pertinent.
 * Exacts : champs explicites > alias reconnus > noms propres du titre (complétés par le résumé ou les
 * entités connues) > étiquettes > noms complets cités dans le sous-titre. Thèmes : règles puis défaut de rubrique.
 */
export function extractSubjects(input: SubjectInput): Subjects {
  const exact: Subject[] = [];
  const thematic: Subject[] = [];
  const sport = SPORT_SECTIONS.has(input.section);
  const title = input.title;
  const headline = [title, input.subtitle ?? ""].join(" ");
  const hints = [title, input.subtitle ?? "", input.category ?? "", ...(input.tags ?? [])].join(" ");
  // Noms complets disponibles pour compléter un nom partiel du titre.
  const fullNames = [
    ...(input.explicit ?? []).map((e) => ({ name: e.name, kind: e.kind ?? ("unknown" as SubjectKind) })),
    ...(input.known ?? []),
    ...properNouns([input.subtitle ?? "", input.summary ?? ""].join(" ")).filter((g) => g.split(" ").length >= 2).map((name) => ({ name, kind: "unknown" as SubjectKind })),
  ];

  for (const e of input.explicit ?? []) push(exact, { query: e.name, kind: e.kind ?? "unknown", exact: true, from: "explicit" });

  // Alias : on retient leur position dans le titre pour garder l'ordre de lecture.
  const aliasHits = ALIASES.map((a) => ({ a, idx: headline.search(a.re) })).filter((h) => h.idx >= 0).sort((x, y) => x.idx - y.idx);
  const titleGroups = properNouns(title);
  const covered = (group: string) => aliasHits.some((h) => h.a.re.test(group)) || /^(?:GTA|Grand Theft Auto)\b/i.test(group);

  const titleSubjects: Subject[] = [];
  for (const group of titleGroups) {
    if (covered(group)) continue;
    if (WEAK_ACRONYMS.has(group)) continue;
    const words = group.split(" ");
    // Nom partiel (souvent un nom de famille) : on cherche un nom complet qui se termine par lui.
    if (words.length === 1) {
      const n = normalize(group);
      const full = fullNames.find((f) => {
        const parts = normalize(f.name).split(/\s+/);
        return parts.length >= 2 && parts[parts.length - 1] === n;
      });
      if (full) {
        titleSubjects.push({ query: full.name, kind: full.kind !== "unknown" ? full.kind : sport ? "person" : "unknown", exact: true, from: "title+context" });
        continue;
      }
    }
    titleSubjects.push({ query: group, kind: sport && words.length <= 3 && !/\d/.test(group) ? "person" : "unknown", exact: true, from: "title" });
  }

  // Les noms propres du titre passent avant les alias quand ils sont plus précis (« Dembélé » avant « PSG »).
  const titleFirst = titleSubjects.filter((s) => s.from === "title+context" || s.kind === "person");
  const titleRest = titleSubjects.filter((s) => !titleFirst.includes(s));
  for (const s of titleFirst) push(exact, s);
  for (const h of aliasHits) push(exact, { query: h.a.query, kind: h.a.kind, exact: true, from: "alias", lang: h.a.lang });
  for (const s of titleRest) push(exact, s);

  for (const tag of input.tags ?? []) {
    const t = tag.trim();
    if (!t || WEAK_ACRONYMS.has(t)) continue;
    const alias = ALIASES.find((a) => a.re.test(t));
    if (alias) push(exact, { query: alias.query, kind: alias.kind, exact: true, from: "tags" });
    else if (/^[A-ZÀ-Ý0-9]/.test(t) && !THEMES.some((th) => th.re.test(t))) push(exact, { query: t, kind: "unknown", exact: true, from: "tags" });
  }
  // Noms complets cités dans le sous-titre (jamais le résumé seul : trop éloigné du sujet principal).
  for (const g of properNouns(input.subtitle ?? "")) {
    if (g.split(" ").length >= 2 && !covered(g)) push(exact, { query: g, kind: "unknown", exact: true, from: "subtitle" });
  }

  for (const th of THEMES) if (th.re.test(hints)) push(thematic, { query: th.query, kind: "topic", exact: false, en: th.en, from: "theme" });
  const themes = thematic.slice(0, 4);
  for (const def of SECTION_DEFAULT[input.section] ?? []) push(themes, { query: def.query, kind: def.kind, exact: false, en: def.en, from: "section" });

  return { exact: exact.slice(0, 6), thematic: themes };
}
