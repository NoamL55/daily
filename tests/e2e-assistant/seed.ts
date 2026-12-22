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
  process.exit(0);
}
void main();
