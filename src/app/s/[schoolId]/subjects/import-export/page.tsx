import Link from "next/link";
import { requireSchoolAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/ui";
import { schoolTrail } from "@/components/breadcrumbs";
import { SubjectsImportExportClient } from "@/components/subjects-import-export-client";

export default async function SubjectsImportExportPage({
  params,
}: {
  params: Promise<{ schoolId: string }>;
}) {
  const { schoolId } = await params;
  await requireSchoolAccess(schoolId, ["SCHOOL_ADMIN"]);

  const subjects = await prisma.subject.findMany({
    where: { schoolId },
    orderBy: { name: "asc" },
  });

  return (
    <div>
      <PageHeader
        title="Import / Export en Masse des Matières"
        description="Gérez le catalogue officiel des matières et disciplines scolaires en masse (CSV / Excel)."
        breadcrumbs={schoolTrail(
          schoolId,
          { label: "Matières", path: "/subjects" },
          "Import / Export"
        )}
        actions={
          <Link
            href={`/s/${schoolId}/subjects`}
            className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[#002b5b] transition"
          >
            ← Retour aux matières
          </Link>
        }
      />

      <SubjectsImportExportClient
        schoolId={schoolId}
        currentSubjects={subjects}
      />
    </div>
  );
}
