import { requireSchoolAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { resolveClassFiliere } from "@/lib/analytics";
import { GradesExportClient } from "@/components/grades-export-client";

export default async function GradesExportPage({
  params,
}: {
  params: Promise<{ schoolId: string }>;
}) {
  const { schoolId } = await params;
  const { school } = await requireSchoolAccess(schoolId, [
    "SCHOOL_ADMIN",
    "DIRECTOR",
  ]);

  const [classes, academicYears, subjects, terms] = await Promise.all([
    prisma.class.findMany({ where: { schoolId }, orderBy: { name: "asc" } }),
    prisma.academicYear.findMany({ where: { schoolId }, orderBy: { startDate: "desc" } }),
    prisma.subject.findMany({ where: { schoolId }, orderBy: { name: "asc" } }),
    prisma.term.findMany({
      where: { academicYear: { schoolId } },
      orderBy: { order: "asc" },
    }),
  ]);

  const classesWithFiliere = classes.map((c) => ({
    id: c.id,
    name: c.name,
    filiere: resolveClassFiliere(c),
    level: c.level || "Général",
  }));

  const distinctFilieres = Array.from(new Set(classesWithFiliere.map((c) => c.filiere))).sort();
  const distinctLevels = Array.from(new Set(classesWithFiliere.map((c) => c.level))).sort();

  return (
    <GradesExportClient
      schoolId={schoolId}
      schoolName={school.name}
      options={{
        filieres: distinctFilieres,
        academicYears: academicYears.map((ay) => ({ id: ay.id, name: ay.name, isCurrent: ay.isCurrent })),
        levels: distinctLevels,
        classes: classesWithFiliere,
        subjects: subjects.map((s) => ({ id: s.id, name: s.name })),
        terms: terms.map((t) => ({ id: t.id, name: t.name })),
      }}
    />
  );
}
