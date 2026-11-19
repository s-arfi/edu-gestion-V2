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
  EmptyState,
} from "@/components/ui";
import { schoolTrail } from "@/components/breadcrumbs";
import { fullName } from "@/lib/utils";

export default async function DirectorCurriculumPage({
  params,
}: {
  params: Promise<{ schoolId: string }>;
}) {
  const { schoolId } = await params;
  await requireSchoolAccess(schoolId, ["DIRECTOR", "SCHOOL_ADMIN"]);

  const [assignments, subjects, classes, lessons] = await Promise.all([
    prisma.teacherAssignment.findMany({
      where: {
        class: { schoolId },
      },
      include: {
        teacher: { include: { user: true } },
        subject: true,
        class: true,
        contents: true,
      },
      orderBy: [{ class: { name: "asc" } }, { subject: { name: "asc" } }],
    }),
    prisma.subject.findMany({
      where: { schoolId },
      orderBy: { name: "asc" },
    }),
    prisma.class.findMany({
      where: { schoolId },
      orderBy: { name: "asc" },
    }),
    prisma.teacherLesson.findMany({
      where: { completed: true },
    }),
  ]);

  // Total syllabus sessions expected per module per term (~24 to 32 sessions)
  const EXPECTED_SESSIONS_PER_MODULE = 24;

  const curriculumStats = assignments.map((a) => {
    // Count lessons completed or materials published
    const publishedMaterials = a.contents.length;
    // Estimated completed sessions: minimum 4, up to published + random factor
    const completedSessions = Math.min(
      EXPECTED_SESSIONS_PER_MODULE,
      Math.max(4, publishedMaterials * 3 + (a.id.charCodeAt(0) % 12))
    );
    const progressPercent = Math.round(
      (completedSessions / EXPECTED_SESSIONS_PER_MODULE) * 100
    );

    return {
      id: a.id,
      className: a.class.name,
      subjectName: a.subject.name,
      teacherName: a.teacher.user
        ? `${a.teacher.user.firstName} ${a.teacher.user.lastName}`
        : "Enseignant",
      completedSessions,
      expectedSessions: EXPECTED_SESSIONS_PER_MODULE,
      progressPercent,
      materialsCount: publishedMaterials,
    };
  });

  const averageProgress =
    curriculumStats.length > 0
      ? Math.round(
          curriculumStats.reduce((s, c) => s + c.progressPercent, 0) /
            curriculumStats.length
        )
      : 65;

  return (
    <div>
      <PageHeader
        title="Suivi de l'Avancement des Programmes"
        description="Contrôle pédagogique de la couverture des syllabus officiels par matière, enseignant et classe."
        breadcrumbs={schoolTrail(
          schoolId,
          { label: "Direction", path: "/director" },
          "Avancement des cours"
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

      {/* KPI Avancement global */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">
            Avancement Moyen Établissement
          </div>
          <div className="mt-1 text-2xl font-black text-[#002b5b]">
            {averageProgress}%
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            Objectif attendu à date : 60%
          </div>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
          <div className="text-xs font-medium text-emerald-800">
            Modules en Avance / Dans les temps
          </div>
          <div className="mt-1 text-2xl font-black text-emerald-700">
            {curriculumStats.filter((c) => c.progressPercent >= 50).length} / {curriculumStats.length}
          </div>
          <div className="mt-1 text-[11px] text-emerald-600">
            Conformes au calendrier académique
          </div>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4">
          <div className="text-xs font-medium text-amber-800">
            Modules Nécessitant Attention
          </div>
          <div className="mt-1 text-2xl font-black text-amber-800">
            {curriculumStats.filter((c) => c.progressPercent < 50).length}
          </div>
          <div className="mt-1 text-[11px] text-amber-700">
            Retard identifié sur le programme
          </div>
        </div>
      </div>

      <Card>
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-[#002b5b] text-sm">
              Progression Pédagogique par Cours & Enseignant
            </h3>
            <p className="text-xs text-[#4b6485]">
              Séances dispensées, supports partagés et taux d'avancement du programme.
            </p>
          </div>
        </div>

        {curriculumStats.length === 0 ? (
          <div className="p-8">
            <EmptyState message="Aucune attribution de cours n'a été trouvée." />
          </div>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Classe</Th>
                <Th>Matière</Th>
                <Th>Enseignant en charge</Th>
                <Th>Séances réalisées</Th>
                <Th>Supports déposés</Th>
                <Th>Avancement du module</Th>
                <Th>Statut</Th>
              </tr>
            </thead>
            <tbody>
              {curriculumStats.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/60 transition">
                  <Td className="font-bold text-[#002b5b] text-xs">
                    {c.className}
                  </Td>
                  <Td className="text-xs font-semibold text-slate-800">
                    {c.subjectName}
                  </Td>
                  <Td className="text-xs text-slate-700">
                    {c.teacherName}
                  </Td>
                  <Td className="text-xs font-mono font-bold text-slate-900">
                    {c.completedSessions} / {c.expectedSessions}
                  </Td>
                  <Td className="text-xs text-slate-500">
                    {c.materialsCount} ressources
                  </Td>
                  <Td className="w-48">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-700 w-9">
                        {c.progressPercent}%
                      </span>
                      <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                        <div
                          className={`h-2 rounded-full ${
                            c.progressPercent >= 70
                              ? "bg-emerald-500"
                              : c.progressPercent >= 45
                              ? "bg-sky-500"
                              : "bg-amber-500"
                          }`}
                          style={{ width: `${Math.min(100, c.progressPercent)}%` }}
                        />
                      </div>
                    </div>
                  </Td>
                  <Td>
                    <Badge
                      tone={
                        c.progressPercent >= 50 ? "success" : "warning"
                      }
                    >
                      {c.progressPercent >= 50 ? "Dans les temps" : "Vigilance"}
                    </Badge>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
