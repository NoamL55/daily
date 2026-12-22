import { PGlite } from "@electric-sql/pglite";
import { afterAll, expect, it } from "vitest";
import { db, MIGRATIONS, setDatabase } from "@/lib/db/client";

const pg = new PGlite();
let calls = 0;
const connect = () => setDatabase({ query: async (text, params = []) => { calls += 1; return (await pg.query(text, params as never[])).rows as never; } });
afterAll(async () => {
  setDatabase(null);
  await pg.close();
});

it("crée le schéma une fois, puis le reconnaît en une seule requête à chaque démarrage", async () => {
  connect();
  await db();
  expect(calls).toBeGreaterThan(MIGRATIONS.length);
  calls = 0;
  connect();
  await db();
  expect(calls).toBe(1);
  // Un schéma différent (nouvelle version) est rejoué en entier.
  await pg.query("DELETE FROM schema_versions");
  calls = 0;
  connect();
  await db();
  expect(calls).toBeGreaterThan(MIGRATIONS.length);
});

it("une base en panne n'est pas prise pour une base vide", async () => {
  setDatabase({ query: async () => { throw Object.assign(new Error("panne"), { code: "57P01" }); } });
  await expect(db()).rejects.toThrow("panne");
});
