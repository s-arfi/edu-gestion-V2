import { requireSchoolAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { resolveClassFiliere } from "@/lib/analytics";
import { AttendanceExportClient } from "@/components/attendance-export-client";

export default async function AttendanceExportPage({
  params,
}: {
  params: Promise<{ schoolId: string }>;
}) {
  const { schoolId } = await params;
  const { school } = await requireSchoolAccess(schoolId, [
    "SCHOOL_ADMIN",
    "DIRECTOR",
  ]);

  const [classes, academicYears, subjects, teachers, students] = await Promise.all([
    prisma.class.findMany({ where: { schoolId }, orderBy: { name: "asc" } }),
    prisma.academicYear.findMany({ where: { schoolId }, orderBy: { startDate: "desc" } }),
    prisma.subject.findMany({ where: { schoolId }, orderBy: { name: "asc" } }),
    prisma.teacher.findMany({ where: { schoolId, active: true }, orderBy: { lastName: "asc" } }),
    prisma.student.findMany({
      where: { schoolId, active: true },
      include: {
        enrollments: {
          include: { class: true },
          take: 1,
        },
      },
      orderBy: { lastName: "asc" },
      take: 100,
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
    <AttendanceExportClient
      schoolId={schoolId}
      schoolName={school.name}
      options={{
        filieres: distinctFilieres,
        academicYears: academicYears.map((ay) => ({ id: ay.id, name: ay.name, isCurrent: ay.isCurrent })),
        levels: distinctLevels,
        classes: classesWithFiliere,
        subjects: subjects.map((s) => ({ id: s.id, name: s.name })),
        teachers: teachers.map((t) => ({ id: t.id, name: `${t.lastName.toUpperCase()} ${t.firstName}` })),
        students: students.map((s) => ({
          id: s.id,
          name: `${s.lastName.toUpperCase()} ${s.firstName}`,
          matricule: s.matricule || "—",
          className: s.enrollments[0]?.class?.name || "Sans groupe",
        })),
      }}
    />
  );
}
