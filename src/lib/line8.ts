/** Stations de la ligne 8 du métro parisien, de Balard à Pointe du Lac. */
export const LINE8 = [
  "Balard", "Lourmel", "Boucicaut", "Félix Faure", "Commerce", "La Motte-Picquet - Grenelle", "École Militaire", "La Tour-Maubourg", "Invalides", "Concorde",
  "Madeleine", "Opéra", "Richelieu - Drouot", "Grands Boulevards", "Bonne Nouvelle", "Strasbourg - Saint-Denis", "République", "Filles du Calvaire",
  "Saint-Sébastien - Froissart", "Chemin Vert", "Bastille", "Ledru-Rollin", "Faidherbe - Chaligny", "Reuilly - Diderot", "Montgallet", "Daumesnil",
  "Michel Bizot", "Porte Dorée", "Porte de Charenton", "Liberté", "Charenton - Écoles", "École Vétérinaire de Maisons-Alfort", "Maisons-Alfort - Stade",
  "Maisons-Alfort - Les Juilliottes", "Créteil - L'Échat", "Créteil - Université", "Créteil - Préfecture", "Pointe du Lac",
] as const;

/** Zones d'arrêt officielles de chaque station (Île-de-France Mobilités, jeu ouvert « arrets »), dans le même ordre. */
const AREAS = [
  463354, 45363, 42370, 42984, 42734, 43566, 42885, 43409, 43407, 45676,
  43898, 42237, 44642, 43310, 45100, 44909, 44617, 58727,
  45208, 45097, 42288, 43674, 42980, 44637, 44160, 45229,
  44140, 44532, 44512, 43811, 42545, 42889, 44066,
  44067, 45712, 42779, 42778, 44453,
];

/** Identifiant à interroger pour les prochains passages d'une station. */
export const stationRef = (index: number): string | null => (AREAS[index] ? `STIF:StopArea:SP:${AREAS[index]}:` : null);

export const LINE8_COLOR = "#CEADD2";

function normalize(name: string): string {
  return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/** Retrouve l'index d'une station à partir d'un nom approximatif (accents, tirets, forme courte). */
export function stationIndex(name: string | undefined): number {
  if (!name) return -1;
  const n = normalize(name);
  if (!n) return -1;
  const exact = LINE8.findIndex((s) => normalize(s) === n);
  if (exact >= 0) return exact;
  return LINE8.findIndex((s) => normalize(s).startsWith(n) || n.startsWith(normalize(s)));
}

export type Trip = { from: string; to: string; range: [number, number] };

/**
 * Trajet habituel, configuré côté serveur (DAILY_TRIP_FROM / DAILY_TRIP_TO) :
 * il n'apparaît ni dans le code public ni dans le navigateur. Null s'il n'est pas configuré.
 */
export function tripConfig(env: Record<string, string | undefined> = process.env): Trip | null {
  const a = stationIndex(env.DAILY_TRIP_FROM);
  const b = stationIndex(env.DAILY_TRIP_TO);
  if (a < 0 || b < 0 || a === b) return null;
  return { from: LINE8[a], to: LINE8[b], range: [Math.min(a, b), Math.max(a, b)] };
}

export function segmentRange(from?: string, to?: string): [number, number] | null {
  const a = stationIndex(from);
  const b = stationIndex(to);
  if (a < 0 && b < 0) return null;
  const start = a < 0 ? b : a;
  const end = b < 0 ? a : b;
  return [Math.min(start, end), Math.max(start, end)];
}

export function overlapsTrip(range: [number, number] | null, trip: Trip | null = tripConfig()): boolean {
  if (!range || !trip) return false;
  return range[0] <= trip.range[1] && range[1] >= trip.range[0];
}
