import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSchoolAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Card } from "@/components/ui";
import { PrintButton } from "@/components/print-button";
import { fullName } from "@/lib/utils";

export default async function BulletinDetailPage({
  params,
}: {
  params: Promise<{ schoolId: string; id: string }>;
}) {
  const { schoolId, id } = await params;
  const { school } = await requireSchoolAccess(schoolId);

  const card = await prisma.reportCard.findFirst({
    where: { id, schoolId },
    include: {
      student: true,
      term: true,
      academicYear: true,
      lines: { include: { subject: true }, orderBy: { subject: { name: "asc" } } },
    },
  });

  if (!card) notFound();

  return (
    <div>
      <div className="no-print mb-6 flex items-center justify-between">
        <Link
          href={`/s/${schoolId}/bulletins`}
          className="text-sm font-medium text-brand hover:underline"
        >
          ← Retour
        </Link>
        <PrintButton />
      </div>

      <Card className="mx-auto max-w-3xl overflow-hidden border border-line bg-surface p-8 shadow-sm print:border-0 print:shadow-none">
        <div className="border-b border-line pb-6 text-center">
          <p className="text-xs font-bold uppercase tracking-wider text-[#8fe3cf]">Établissement scolaire</p>
          <h1 className="mt-1 text-2xl font-extrabold text-[#002b5b]">
            {school.name}
          </h1>
          <p className="mt-1 text-sm font-medium text-[#4b6485]">
            Bulletin scolaire officiel · {card.term.name} · {card.academicYear.name}
          </p>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-[#f4f8fc] p-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#4b6485]">Élève</p>
            <p className="text-base font-bold text-[#002b5b]">
              {fullName(card.student.firstName, card.student.lastName)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#4b6485]">Matricule</p>
            <p className="text-sm font-bold text-[#002b5b]">{card.student.matricule || "—"}</p>
          </div>
        </div>

        <div className="mt-6 overflow-x-auto rounded-xl border border-line">
          <table className="w-full text-sm">
            <thead className="bg-[#f8fafc] text-[#4b6485] border-b border-line">
              <tr>
                <th className="px-4 py-3 font-semibold text-xs uppercase tracking-wider text-left">Matière</th>
                <th className="px-4 py-3 font-semibold text-xs uppercase tracking-wider text-center">Coefficient</th>
                <th className="px-4 py-3 font-semibold text-xs uppercase tracking-wider text-right">Moyenne</th>
              </tr>
            </thead>
            <tbody>
              {card.lines.map((line) => (
                <tr key={line.id} className="border-b border-line hover:bg-slate-50/60 transition">
                  <td className="px-4 py-3.5 font-semibold text-[#002b5b]">{line.subject.name}</td>
                  <td className="px-4 py-3.5 text-center text-xs text-[#4b6485]">{line.coefficient}</td>
                  <td className="px-4 py-3.5 text-right font-bold text-[#002b5b]">{line.average}/20</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-6 flex items-center justify-between rounded-xl border border-[#8fe3cf]/40 bg-[#e5f8f3]/60 px-5 py-4">
          <span className="font-bold text-[#002b5b]">Moyenne générale</span>
          <span className="text-xl font-extrabold text-[#002b5b]">
            {card.average != null ? `${card.average}/20` : "—"}
          </span>
        </div>

        {card.appreciation ? (
          <div className="mt-6 rounded-xl border border-line bg-[#f4f8fc] p-4 text-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#4b6485]">Appréciation globale</p>
            <p className="mt-1 font-medium text-[#002b5b] leading-relaxed">{card.appreciation}</p>
          </div>
        ) : null}
      </Card>
    </div>
  );
}
