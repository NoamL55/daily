import type { Metadata } from "next";
import { FavoritesList } from "@/components/sections/FavoritesList";
import { PageTitle } from "@/components/ui/Card";
import { requireSession } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "Favoris" };

export default async function FavorisPage() {
  await requireSession();
  return (
    <div>
      <PageTitle title="Favoris" subtitle="Les articles que tu as mis de côté, toutes éditions confondues." />
      <FavoritesList />
    </div>
  );
}
