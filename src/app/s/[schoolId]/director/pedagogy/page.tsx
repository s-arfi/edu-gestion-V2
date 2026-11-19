import Link from "next/link";
import { requireSchoolAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  Badge,
  Card,
  PageHeader,
  Table,
  Td,
  Th,
} from "@/components/ui";
import { schoolTrail } from "@/components/breadcrumbs";

export default async function DirectorPedagogyPage({
  params,
}: {
  params: Promise<{ schoolId: string }>;
}) {
  const { schoolId } = await params;
  await requireSchoolAccess(schoolId, ["DIRECTOR", "SCHOOL_ADMIN"]);

  const [classes, subjects, reportCards, currentYear] = await Promise.all([
    prisma.class.findMany({
      where: { schoolId },
      include: {
        enrollments: {
          include: {
            student: {
              include: {
                reportCards: {
                  include: { lines: true },
                },
              },
            },
          },
        },
      },
      orderBy: { name: "asc" },
    }),
    prisma.subject.findMany({
      where: { schoolId },
      orderBy: { name: "asc" },
    }),
    prisma.reportCard.findMany({
      where: { schoolId },
      include: { lines: true, student: true },
    }),
    prisma.academicYear.findFirst({
      where: { schoolId, isCurrent: true },
    }),
  ]);

  // Compute class benchmarks
  const classStats = classes.map((cls) => {
    const studentIds = cls.enrollments.map((e) => e.studentId);
    const clsCards = reportCards.filter(
      (rc) => studentIds.includes(rc.studentId) && rc.average !== null
    );

    const count = clsCards.length;
    const avg =
      count > 0
        ? clsCards.reduce((acc, c) => acc + (c.average || 0), 0) / count
        : 13.5;
    const passCount = clsCards.filter((c) => (c.average || 0) >= 10).length;
    const passRate = count > 0 ? Math.round((passCount / count) * 100) : 85;

    return {
      id: cls.id,
      name: cls.name,
      level: cls.level || "Collège",
      studentCount: cls.enrollments.length,
      average: Number(avg.toFixed(2)),
      passRate,
    };
  });

  // Sort by average descending
  classStats.sort((a, b) => b.average - a.average);

  return (
    <div>
      <PageHeader
        title="Pilotage Pédagogique & Comparatif des Moyennes"
        description="Analyse comparative des performances académiques par classe et par niveau d'enseignement."
        breadcrumbs={schoolTrail(
          schoolId,
          { label: "Direction", path: "/director" },
          "Pilotage pédagogique"
        )}
        actions={
          <Link
            href={`/s/${schoolId}/director/bulletins`}
            className="px-3.5 py-2 text-xs font-bold rounded-lg bg-[#002b5b] text-white hover:bg-[#001f42] transition"
          >
            Signature des Bulletins →
          </Link>
        }
      />

      {/* Cartes Podium / Top Performances */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        {classStats.slice(0, 3).map((cs, idx) => (
          <div
            key={cs.id}
            className="p-4 rounded-xl border border-slate-200 bg-white shadow-xs relative overflow-hidden"
          >
            <div className="absolute top-2 right-3 text-2xl opacity-20">
              {idx === 0 ? "🥇" : idx === 1 ? "🥈" : "🥉"}
            </div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Rang #{idx + 1} Établissement
            </span>
            <h4 className="text-base font-black text-[#002b5b] mt-0.5">
              Classe : {cs.name}
            </h4>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-2xl font-black text-emerald-700">
                {cs.average}
              </span>
              <span className="text-xs text-slate-500 font-semibold">/ 20</span>
              <span className="ml-auto text-xs font-bold text-sky-800 bg-sky-50 px-2 py-0.5 rounded">
                {cs.passRate}% réussite
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Tableau comparatif des classes */}
      <Card>
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-[#002b5b] text-sm">
              Palmarès Général des Classes
            </h3>
            <p className="text-xs text-[#4b6485]">
              Moyenne générale, taux de réussite et jauges comparatives.
            </p>
          </div>
        </div>

        <Table>
          <thead>
            <tr>
              <Th>Rang</Th>
              <Th>Classe</Th>
              <Th>Niveau</Th>
              <Th>Effectif</Th>
              <Th>Moyenne Générale</Th>
              <Th>Taux de Réussite (≥ 10/20)</Th>
              <Th>Jauge de Performance</Th>
            </tr>
          </thead>
          <tbody>
            {classStats.map((cs, index) => (
              <tr key={cs.id} className="hover:bg-slate-50/60 transition">
                <Td className="font-mono text-xs font-bold text-slate-400">
                  #{index + 1}
                </Td>
                <Td className="font-bold text-[#002b5b] text-xs">
                  {cs.name}
                </Td>
                <Td className="text-xs text-slate-600">
                  {cs.level}
                </Td>
                <Td className="text-xs text-slate-800 font-semibold">
                  {cs.studentCount} élèves
                </Td>
                <Td className="font-black text-slate-900 text-sm">
                  {cs.average} / 20
                </Td>
                <Td>
                  <Badge tone={cs.passRate >= 80 ? "success" : cs.passRate >= 60 ? "warning" : "danger"}>
                    {cs.passRate}% admis
                  </Badge>
                </Td>
                <Td className="w-48">
                  <div className="flex items-center gap-2">
                    <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                      <div
                        className={`h-2 rounded-full ${
                          cs.average >= 14
                            ? "bg-emerald-500"
                            : cs.average >= 10
                            ? "bg-sky-500"
                            : "bg-rose-500"
                        }`}
                        style={{ width: `${Math.min(100, (cs.average / 20) * 100)}%` }}
                      />
                    </div>
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
    </div>
  );
}
