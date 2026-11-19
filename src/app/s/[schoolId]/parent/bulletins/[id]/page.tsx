import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSchoolAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Card } from "@/components/ui";
import { fullName } from "@/lib/utils";

export default async function ParentBulletinDetailPage({
  params,
}: {
  params: Promise<{ schoolId: string; id: string }>;
}) {
  const { schoolId, id } = await params;
  const { user, school } = await requireSchoolAccess(schoolId, [
    "PARENT",
    "SCHOOL_ADMIN",
  ]);

  const parent = await prisma.parent.findFirst({
    where: { schoolId, userId: user.id },
    include: { children: true },
  });
  const allowed = new Set(parent?.children.map((c) => c.studentId) || []);

  const card = await prisma.reportCard.findFirst({
    where: { id, schoolId, published: true },
    include: {
      student: true,
      term: true,
      academicYear: true,
      lines: { include: { subject: true }, orderBy: { subject: { name: "asc" } } },
    },
  });

  if (!card || (!allowed.has(card.studentId) && user.globalRole !== "SUPER_ADMIN")) {
    // SCHOOL_ADMIN bypass via membership role SCHOOL_ADMIN already allowed above
    if (!card) notFound();
    if (parent && !allowed.has(card.studentId)) notFound();
  }

  return (
    <div className="space-y-6">
      <Link
        href={`/s/${schoolId}/parent/bulletins`}
        className="no-print inline-flex items-center gap-1.5 text-sm font-semibold text-[#002b5b] hover:underline"
      >
        ← Retour aux bulletins
      </Link>
      <Card className="mx-auto max-w-3xl overflow-hidden border border-line bg-surface p-8 shadow-sm">
        <div className="border-b border-line pb-6 text-center">
          <p className="text-xs font-bold uppercase tracking-wider text-[#8fe3cf]">Établissement scolaire</p>
          <h1 className="mt-1 text-2xl font-extrabold text-[#002b5b]">
            {school.name}
          </h1>
          <p className="mt-1 text-sm font-medium text-[#4b6485]">
            Bulletin de notes officiel · {card!.term.name} · {card!.academicYear.name}
          </p>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-[#f4f8fc] p-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#4b6485]">Élève</p>
            <p className="text-base font-bold text-[#002b5b]">
              {fullName(card!.student.firstName, card!.student.lastName)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#4b6485]">Matricule</p>
            <p className="text-sm font-bold text-[#002b5b]">
              {card!.student.matricule || "—"}
            </p>
          </div>
        </div>

        <div className="mt-6 overflow-x-auto rounded-xl border border-line">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#f8fafc] text-[#4b6485] border-b border-line">
              <tr>
                <th className="px-4 py-3 font-semibold text-xs uppercase tracking-wider">Matière</th>
                <th className="px-4 py-3 font-semibold text-xs uppercase tracking-wider text-center">Coefficient</th>
                <th className="px-4 py-3 font-semibold text-xs uppercase tracking-wider text-right">Moyenne</th>
              </tr>
            </thead>
            <tbody>
              {card!.lines.map((line) => (
                <tr key={line.id} className="border-b border-line hover:bg-slate-50/60 transition">
                  <td className="px-4 py-3.5 font-semibold text-[#002b5b]">{line.subject.name}</td>
                  <td className="px-4 py-3.5 text-center text-xs text-[#4b6485]">{line.coefficient}</td>
                  <td className="px-4 py-3.5 text-right font-bold text-[#002b5b]">
                    {line.average != null ? `${line.average} / 20` : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-6 flex items-center justify-between rounded-xl border border-[#8fe3cf]/40 bg-[#e5f8f3]/60 px-5 py-4">
          <span className="font-bold text-[#002b5b]">Moyenne générale</span>
          <span className="text-xl font-extrabold text-[#002b5b]">
            {card!.average != null ? `${card!.average} / 20` : "—"}
          </span>
        </div>
      </Card>
    </div>
  );
}
