import { NextResponse } from "next/server";
import { dbFailure } from "@/lib/api-db";
import type { MygesAnnualProject, MygesYearCourse } from "@/lib/myges/client";
import { storedData, type CourseFilesPayload } from "@/lib/myges/sync";
import { noStore, ownerOnly } from "@/lib/school/api";

export const dynamic = "force-dynamic";

/** Cours de l'année, supports (métadonnées) et projets annuels tels que synchronisés. */
export async function GET(request: Request) {
  const denied = await ownerOnly(request, "read");
  if (denied) return denied;
  try {
    const [courses, files, projects] = await Promise.all([storedData<MygesYearCourse[]>("courses"), storedData<CourseFilesPayload>("course-files"), storedData<MygesAnnualProject[]>("annual-projects")]);
    return NextResponse.json({ courses, files, projects }, { headers: noStore });
  } catch (error) {
    return dbFailure(error);
  }
}
