import Link from "next/link";
import { requireSchoolAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/ui";
import { schoolTrail } from "@/components/breadcrumbs";
import { DirectorBulletinsClient } from "@/components/director-bulletins-client";
import { fullName } from "@/lib/utils";

export default async function DirectorBulletinsPage({
  params,
}: {
  params: Promise<{ schoolId: string }>;
}) {
  const { schoolId } = await params;
  const { user } = await requireSchoolAccess(schoolId, [
    "DIRECTOR",
    "SCHOOL_ADMIN",
  ]);

  const [bulletins, classes, year] = await Promise.all([
    prisma.reportCard.findMany({
      where: { schoolId },
      include: {
        student: {
          include: {
            enrollments: {
              include: { class: true },
              take: 1,
            },
          },
        },
        term: true,
      },
      orderBy: [
        { signedByDirector: "asc" },
        { student: { lastName: "asc" } },
      ],
    }),
    prisma.class.findMany({
      where: { schoolId },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.academicYear.findFirst({
      where: { schoolId, isCurrent: true },
      include: {
        terms: { orderBy: { order: "asc" } },
      },
    }),
  ]);

  const terms =
    year?.terms.map((t) => ({ id: t.id, name: t.name })) || [
      { id: "t1", name: "Trimestre 1" },
    ];

  const formattedBulletins = bulletins.map((b) => ({
    id: b.id,
    studentId: b.studentId,
    studentName: fullName(b.student.firstName, b.student.lastName),
    studentMatricule: b.student.matricule || "",
    className: b.student.enrollments[0]?.class?.name || "Sans classe",
    classId: b.student.enrollments[0]?.classId || "",
    termId: b.termId,
    termName: b.term.name,
    average: b.average,
    signedByDirector: b.signedByDirector,
    signedAt: b.signedAt ? b.signedAt.toISOString() : null,
    directorSignature: b.directorSignature,
    published: b.published,
  }));

  const directorName = `${user.firstName} ${user.lastName}`;

  return (
    <div>
      <PageHeader
        title="Signature Électronique des Bulletins"
        description="Contrôle institutionnel et apposition du visa officiel de la Direction Générale avant parution aux familles."
        breadcrumbs={schoolTrail(
          schoolId,
          { label: "Direction", path: "/director" },
          "Signature des bulletins"
        )}
        actions={
          <Link
            href={`/s/${schoolId}/director`}
            className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[#002b5b] transition"
          >
            ← Tableau de bord
          </Link>
        }
      />

      <DirectorBulletinsClient
        schoolId={schoolId}
        bulletins={formattedBulletins}
        classes={classes}
        terms={terms}
        directorName={directorName}
      />
    </div>
  );
}
