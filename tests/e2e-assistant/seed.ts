import { db } from "../../src/lib/db/client";
import { applyAgenda } from "../../src/lib/myges/sync";

/** Base temporaire : deux séances fictives d'une même matière, terminées hier, puis un changement de salle. */
async function main() {
  await db();
  const day = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const at = (t: string) => `${day}T${t}:00.000Z`;
  const s = (reservationId: string, from: string, to: string, room: string) => ({ reservationId, name: "Réseaux fictifs", teacher: null, room, startAt: at(from), endAt: at(to), comment: null });
  const window = [new Date(at("00:00")), new Date(at("23:00"))] as const;
  await applyAgenda([s("c1", "08:30", "10:00", "A1"), s("c2", "10:15", "12:00", "A1")] as never, ...window, new Date(at("06:00")));
  await applyAgenda([s("c1", "08:30", "10:00", "B2"), s("c2", "10:15", "12:00", "A1")] as never, ...window, new Date(at("06:30")));
  // Semaine prochaine : deux campus fictifs, des intitulés longs et un cours annulé.
  const today = new Date(`${new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date())}T12:00:00Z`);
  const monday = new Date(today.getTime() + (7 - ((today.getUTCDay() + 6) % 7)) * 86_400_000);
  const on = (offset: number, t: string) => `${new Date(monday.getTime() + offset * 86_400_000).toISOString().slice(0, 10)}T${t}:00.000Z`;
  const c = (reservationId: string, name: string, offset: number, from: string, to: string, room: string, campus: string) => ({ reservationId, name, teacher: "Prof. Exemple-Démonstration", room, campus, modality: "Présentiel", startAt: on(offset, from), endAt: on(offset, to), comment: null });
  const week = [
    c("n1", "Architecture des systèmes distribués fictifs et méthodes de conception avancées", 0, "08:00", "09:30", "Salle A12", "Campus Alpha"),
    c("n2", "Anglais professionnel fictif", 0, "09:45", "11:15", "Salle A14", "Campus Alpha"),
    c("n3", "Gestion de projet fictive", 0, "13:00", "16:30", "Amphithéâtre 2", "Campus Bêta Rive Droite"),
    c("n4", "Sécurité fictive", 1, "09:00", "12:00", "Salle B03", "Campus Bêta Rive Droite"),
    c("n5", "Droit fictif", 2, "14:00", "15:30", "Salle A02", "Campus Alpha"),
  ];
  const nextWeek = [new Date(on(0, "00:00")), new Date(on(6, "23:00"))] as const;
  await applyAgenda(week as never, ...nextWeek);
  await applyAgenda(week.slice(0, 4) as never, ...nextWeek);
  process.exit(0);
}
void main();
