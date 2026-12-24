import type { Metadata } from "next";
import { MemoryBoard } from "@/components/sections/MemoryBoard";
import { PageTitle } from "@/components/ui/Card";
import { requireSession } from "@/lib/auth/guard";
import { databaseConfigured } from "@/lib/db/client";
import { loadMachines } from "@/lib/hardware";
import { loadMemoryStart } from "@/lib/memory-store";

export const metadata: Metadata = { title: "Ma mémoire" };

export default async function MemoirePage() {
  await requireSession();
  const [start, machines] = await Promise.all([loadMemoryStart(), loadMachines().catch(() => ({}))]);
  return (
    <div>
      <PageTitle title="Ma mémoire" subtitle="Ce que ChatGPT sait de toi pour écrire ton journal. Toi seul confirmes, modifies ou supprimes." />
      <MemoryBoard start={start} machines={Object.values(machines).map((m) => m.label)} writable={databaseConfigured()} />
    </div>
  );
}
