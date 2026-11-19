import Link from "next/link";
import { requireSchoolAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  Badge,
  EmptyState,
  PageHeader,
  Table,
  Td,
  Th,
} from "@/components/ui";
import { fullName } from "@/lib/utils";

export default async function ParentBulletinsPage({
  params,
}: {
  params: Promise<{ schoolId: string }>;
}) {
  const { schoolId } = await params;
  const { user } = await requireSchoolAccess(schoolId, ["PARENT", "SCHOOL_ADMIN"]);

  const parent = await prisma.parent.findFirst({
    where: { schoolId, userId: user.id },
    include: { children: true },
  });

  const studentIds = parent?.children.map((c) => c.studentId) || [];

  const cards = await prisma.reportCard.findMany({
    where: {
      schoolId,
      studentId: { in: studentIds },
      published: true,
    },
    include: { student: true, term: true, academicYear: true },
    orderBy: { publishedAt: "desc" },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bulletins scolaires"
        description="Consultez et téléchargez les bulletins publiés de vos enfants."
      />
      {cards.length === 0 ? (
        <EmptyState message="Aucun bulletin publié pour le moment." />
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Élève</Th>
              <Th>Période</Th>
              <Th>Moyenne générale</Th>
              <Th></Th>
            </tr>
          </thead>
          <tbody>
            {cards.map((c) => (
              <tr key={c.id} className="hover:bg-slate-50/60 transition">
                <Td className="font-bold text-[#002b5b] text-sm">
                  {fullName(c.student.firstName, c.student.lastName)}
                </Td>
                <Td className="text-xs font-medium text-[#4b6485]">
                  {c.term.name} · {c.academicYear.name}
                </Td>
                <Td>
                  <Badge tone={c.average != null && c.average >= 10 ? "success" : "warning"}>
                    {c.average != null ? `${c.average} / 20` : "—"}
                  </Badge>
                </Td>
                <Td className="text-right">
                  <Link
                    href={`/s/${schoolId}/parent/bulletins/${c.id}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-[#f4f8fc] px-3.5 py-1.5 text-xs font-semibold text-[#002b5b] hover:border-[#8fe3cf] hover:bg-[#8fe3cf]/20 transition"
                  >
                    Consulter le bulletin →
                  </Link>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </div>
  );
}
