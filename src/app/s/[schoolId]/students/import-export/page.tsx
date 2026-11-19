import Link from "next/link";
import { requireSchoolAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/ui";
import { schoolTrail } from "@/components/breadcrumbs";
import { StudentsImportExportClient } from "@/components/students-import-export-client";

export default async function StudentsImportExportPage({
  params,
}: {
  params: Promise<{ schoolId: string }>;
}) {
  const { schoolId } = await params;
  await requireSchoolAccess(schoolId, ["SCHOOL_ADMIN"]);

  const [classes, students, year] = await Promise.all([
    prisma.class.findMany({
      where: { schoolId },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.student.findMany({
      where: { schoolId },
      include: {
        enrollments: {
          include: { class: true },
          take: 1,
        },
      },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    }),
    prisma.academicYear.findFirst({
      where: { schoolId, isCurrent: true },
    }),
  ]);

  const mappedStudents = students.map((s) => ({
    id: s.id,
    matricule: s.matricule || "",
    firstName: s.firstName,
    lastName: s.lastName,
    email: s.email,
    className: s.enrollments[0]?.class?.name || "Sans classe",
    active: s.active,
  }));

  return (
    <div>
      <PageHeader
        title="Import / Export en Masse des Élèves"
        description="Intégrez ou exportez rapidement les effectifs d'élèves via des fichiers CSV / Excel tabulaires."
        breadcrumbs={schoolTrail(
          schoolId,
          { label: "Élèves", path: "/students" },
          "Import / Export"
        )}
        actions={
          <Link
            href={`/s/${schoolId}/students`}
            className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[#002b5b] transition"
          >
            ← Retour à la liste des élèves
          </Link>
        }
      />

      <StudentsImportExportClient
        schoolId={schoolId}
        classes={classes}
        currentStudents={mappedStudents}
      />
    </div>
  );
}
