import { PGlite } from "@electric-sql/pglite";
import { expect, it, vi } from "vitest";

/** Au premier appel après une mise en ligne, plusieurs serveurs préparent la base en même temps. */
it("quatre serveurs migrent ensemble une base existante, sans erreur ni donnée perdue", async () => {
  const pg = new PGlite();
  await pg.exec(`CREATE TABLE innovation_decisions (project TEXT NOT NULL, item_id TEXT NOT NULL, decision TEXT NOT NULL CHECK (decision IN ('kept', 'dismissed')),
    decided_at TIMESTAMPTZ NOT NULL DEFAULT now(), edition_date TEXT NOT NULL DEFAULT '', PRIMARY KEY (project, item_id));
    INSERT INTO innovation_decisions (project, item_id, decision) VALUES ('dars', 'ancienne', 'kept');`);
  const query = async (text: string, params: unknown[] = []) => (await pg.query(text, params as never[])).rows as never;
  const servers = [];
  for (let i = 0; i < 4; i++) {
    vi.resetModules();
    const client = await import("@/lib/db/client");
    client.setDatabase({ query });
    servers.push(client);
  }
  await Promise.all(servers.map((s) => s.db()));
  await query("INSERT INTO innovation_decisions (project, item_id, decision, edition_date) VALUES ('dars', 'neuve', 'rejected', '')");
  expect(await query("SELECT item_id, decision FROM innovation_decisions ORDER BY item_id")).toEqual([{ item_id: "ancienne", decision: "kept" }, { item_id: "neuve", decision: "rejected" }]);
  await pg.close();
});
