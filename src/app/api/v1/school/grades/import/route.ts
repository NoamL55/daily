import { NextResponse } from "next/server";
import { dbFailure } from "@/lib/api-db";
import { jsonError } from "@/lib/auth/guard";
import { importMygesGrades } from "@/lib/grades/repo";
import type { MygesGrade } from "@/lib/myges/client";
import { storedData } from "@/lib/myges/sync";
import { noStore, ownerOnly } from "@/lib/school/api";

export const dynamic = "force-dynamic";

/** Réimporte les notes MyGES déjà synchronisées (aucun appel à MyGES ici). */
export async function POST(request: Request) {
  const denied = await ownerOnly(request, "write");
  if (denied) return denied;
  try {
    const grades = await storedData<MygesGrade[]>("grades");
    if (!grades) return jsonError(409, "Aucune note MyGES synchronisée : connecte MyGES puis actualise");
    return NextResponse.json({ ...(await importMygesGrades(grades.data)), fetchedAt: grades.fetchedAt }, { headers: noStore });
  } catch (error) {
    return dbFailure(error);
  }
}
