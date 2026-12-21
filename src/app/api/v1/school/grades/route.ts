import { NextResponse } from "next/server";
import { dbFailure } from "@/lib/api-db";
import { buildGradeBook } from "@/lib/grades/compute";
import { loadGradeState } from "@/lib/grades/repo";
import { noStore, ownerOnly } from "@/lib/school/api";

export const dynamic = "force-dynamic";

/** Carnet de notes complet : blocs, matières, notes, réglage global et moyennes calculées. */
export async function GET(request: Request) {
  const denied = await ownerOnly(request, "read");
  if (denied) return denied;
  try {
    const state = await loadGradeState();
    return NextResponse.json({ ...state, book: buildGradeBook(state.blocks, state.subjects, state.entries, state.weighting) }, { headers: noStore });
  } catch (error) {
    return dbFailure(error);
  }
}
