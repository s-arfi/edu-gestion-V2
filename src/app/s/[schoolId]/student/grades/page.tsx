import { Fragment } from "react";
import Link from "next/link";
import { requireSchoolAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getStudentForUser } from "@/lib/student";
import {
  Badge,
  Card,
  EmptyState,
  PageHeader,
} from "@/components/ui";
import {
  computeTermGradesSummary,
  findCurrentTerm,
  getClassRelevantSubjects,
} from "@/lib/student-grades";
import { round2 } from "@/lib/utils";

export default async function StudentGradesPage({
  params,
  searchParams,
}: {
  params: Promise<{ schoolId: string }>;
  searchParams: Promise<{ termId?: string }>;
}) {
  const { schoolId } = await params;
  const sp = await searchParams;
  const { user } = await requireSchoolAccess(schoolId, ["STUDENT", "SCHOOL_ADMIN"]);

  const student = await getStudentForUser(schoolId, user);
  if (!student) {
    return <EmptyState message="Aucun dossier élève trouvé." />;
  }

  const enrollment = student.enrollments[0];
  const academicYearId = enrollment?.academicYearId;

  // Récupérer les semestres de l'année scolaire
  const terms = academicYearId
    ? await prisma.term.findMany({
        where: { academicYearId },
        orderBy: { order: "asc" },
      })
    : [];

  const currentTerm =
    (sp.termId ? terms.find((t) => t.id === sp.termId) : undefined) ||
    findCurrentTerm(terms);
  const selectedTermId = currentTerm?.id || "";

  // Récupérer les matières pertinentes pour la classe / l'élève
  const subjects = await getClassRelevantSubjects(
    schoolId,
    student.id,
    enrollment?.classId
  );

  // Récupérer les notes de l'élève pour le semestre sélectionné
  const grades = selectedTermId
    ? await prisma.grade.findMany({
        where: {
          schoolId,
          studentId: student.id,
          termId: selectedTermId,
        },
        include: {
          subject: true,
          term: true,
        },
        orderBy: { createdAt: "asc" },
      })
    : [];

  // Récupérer les bulletins publiés pour cet élève
  const reportCards = await prisma.reportCard.findMany({
    where: {
      schoolId,
      studentId: student.id,
      published: true,
    },
    include: {
      term: true,
      academicYear: true,
      lines: {
        include: { subject: true },
      },
    },
    orderBy: { term: { order: "desc" } },
  });

  const {
    rows,
    evaluatedSubjectsCount,
    totalCoefficient: totalCoeff,
  } = computeTermGradesSummary(subjects, grades);

  // Moyenne officielle du semestre : UNIQUEMENT si le bulletin a été publié par l'enseignant / l'établissement
  const publishedReportCard = reportCards.find((r) => r.termId === selectedTermId);
  const publishedSemesterAverage =
    publishedReportCard?.average !== null && publishedReportCard?.average !== undefined
      ? publishedReportCard.average
      : null;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Notes & Bulletins"
        description="Relevé des notes de contrôles continus et moyennes semestrielles."
      />

      {/* Sélecteur de Semestre */}
      {terms.length > 0 ? (
        <div className="flex flex-wrap items-center gap-3 border-b border-[#c9d7ee] pb-4">
          <span className="text-sm font-semibold text-[#1a3d6e]">Semestre :</span>
          {terms.map((t) => {
            const isSelected = t.id === selectedTermId;
            return (
              <Link
                key={t.id}
                href={`/s/${schoolId}/student/grades?termId=${t.id}`}
                className={`rounded-xl px-5 py-2.5 text-sm font-semibold transition ${
                  isSelected
                    ? "bg-[#002b5b] text-white shadow-md ring-2 ring-[#8fe3cf]"
                    : "bg-white text-[#002b5b] border border-[#c9d7ee] hover:bg-[#f4f8fc]"
                }`}
              >
                {t.name}
              </Link>
            );
          })}
        </div>
      ) : null}

      {/* Carte synthétique de la note du Semestre */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="border-l-4 border-l-[#002b5b] bg-gradient-to-br from-white to-[#f4f8fc]">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#4b6485]">
            Moyenne officielle du {currentTerm?.name || "Semestre"}
          </p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-4xl font-extrabold text-[#002b5b]">
              {publishedSemesterAverage !== null ? `${round2(publishedSemesterAverage)}` : "—"}
            </span>
            {publishedSemesterAverage !== null ? (
              <span className="text-base font-bold text-[#4b6485]">/ 20</span>
            ) : null}
          </div>
          <p className="mt-2 text-xs text-[#4b6485]">
            {publishedSemesterAverage !== null
              ? "Moyenne officielle validée et publiée"
              : "En attente de publication par le professeur"}
          </p>
        </Card>

        <Card className="border-l-4 border-l-[#8fe3cf]">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#4b6485]">
            Matières évaluées
          </p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-4xl font-extrabold text-[#002b5b]">
              {evaluatedSubjectsCount}
            </span>
            <span className="text-xs font-medium text-[#4b6485]">/ {rows.length} matières</span>
          </div>
          <p className="mt-2 text-xs text-[#4b6485]">Pour cette période</p>
        </Card>

        <Card className="border-l-4 border-l-[#002b5b]">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#4b6485]">
            Statut académique
          </p>
          <div className="mt-2">
            {publishedSemesterAverage !== null ? (
              <Badge
                tone={
                  publishedSemesterAverage >= 14
                    ? "success"
                    : publishedSemesterAverage >= 10
                      ? "warning"
                      : "danger"
                }
              >
                {publishedSemesterAverage >= 14
                  ? "Très bon travail"
                  : publishedSemesterAverage >= 10
                    ? "Admis / Satisfaisant"
                    : "En difficulté"}
              </Badge>
            ) : (
              <span className="text-sm font-semibold text-[#4b6485]">En attente de publication</span>
            )}
          </div>
          <p className="mt-3 text-xs text-[#4b6485]">
            {enrollment?.class.name || "Élève"}
            {enrollment?.academicYear.name ? ` · ${enrollment.academicYear.name}` : ""}
          </p>
        </Card>
      </div>

      {/* Tableau récapitulatif : Matière, CC1, CC2, CC3, Moyenne générale */}
      <Card className="p-0 overflow-hidden shadow-sm border-line">
        <div className="border-b border-line bg-[#e5f8f3] px-6 py-4">
          <h2 className="text-base font-bold text-[#002b5b]">
            Relevé des notes — {currentTerm?.name || "Semestre"}
          </h2>
          <p className="text-xs text-[#4b6485]">
            Contrôles continus et moyenne pondérée par matière
          </p>
        </div>

        {rows.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#4b6485]">
            Aucune matière configurée pour le moment.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead>
                <tr className="border-b border-line bg-[#f4f8fc]">
                  <th className="px-5 py-3.5 font-bold text-[#002b5b]">Matière</th>
                  <th className="px-5 py-3.5 font-semibold text-[#4b6485]">Coefficient</th>
                  <th className="px-5 py-3.5 font-semibold text-[#002b5b] text-center">
                    Contrôle Continu 1
                  </th>
                  <th className="px-5 py-3.5 font-semibold text-[#002b5b] text-center">
                    Contrôle Continu 2
                  </th>
                  <th className="px-5 py-3.5 font-semibold text-[#002b5b] text-center">
                    Contrôle Continu 3
                  </th>
                  <th className="px-5 py-3.5 font-bold text-[#002b5b] text-right">
                    Moyenne Matière
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, index) => {
                  const isEven = index % 2 === 0;
                  const slots = [r.cc1, r.cc2, r.cc3];
                  return (
                    <Fragment key={r.subjectId}>
                      <tr
                        className={`border-b border-line/60 transition hover:bg-slate-50/60 ${
                          isEven ? "bg-white" : "bg-[#fbfdff]"
                        }`}
                      >
                        <td className="px-5 py-3.5 font-semibold text-[#002b5b]">
                          <div>{r.subjectName}</div>
                        </td>
                        <td className="px-5 py-3.5 text-xs text-[#4b6485]">
                          Coeff. {r.coefficient}
                        </td>
                        {slots.map((slot, slotIdx) => (
                          <td key={slotIdx} className="px-5 py-3.5 text-center font-medium">
                            {slot !== null ? (
                              <span
                                title={slot.title || slot.type}
                                className="inline-block rounded-lg bg-[#f4f8fc] border border-line px-3 py-1 text-xs font-bold text-[#002b5b]"
                              >
                                {slot.score20} / 20
                              </span>
                            ) : (
                              <span className="text-slate-300 font-semibold">—</span>
                            )}
                          </td>
                        ))}
                        <td className="px-5 py-3.5 text-right font-bold">
                          {r.average !== null ? (
                            <Badge
                              tone={
                                r.average >= 12
                                  ? "success"
                                  : r.average >= 10
                                    ? "warning"
                                    : "danger"
                              }
                            >
                              {r.average} / 20
                            </Badge>
                          ) : (
                            <span className="text-slate-300 font-semibold">—</span>
                          )}
                        </td>
                      </tr>

                      {/* Lignes complémentaires automatiques si CC4, CC5 ou autre contrôle supplémentaire */}
                      {r.extraGrades.map((eg, extraIdx) => (
                        <tr
                          key={`${r.subjectId}-extra-${extraIdx}`}
                          className="border-b border-line/40 bg-[#f4f8fc]/80 transition hover:bg-[#eaf2fb]/60"
                        >
                          <td className="px-5 py-2.5 pl-8 text-xs font-semibold text-[#002b5b]">
                            <div className="flex items-center gap-2">
                              <span className="text-[#002b5b] font-bold">↳</span>
                              <span className="rounded-md bg-white border border-[#c9d7ee] px-2.5 py-0.5 text-xs font-bold text-[#002b5b] shadow-2xs">
                                {eg.title || `Contrôle Continu ${4 + extraIdx}`}
                              </span>
                              <span className="rounded bg-white/80 border border-line px-1.5 py-0.2 text-[10px] text-[#4b6485]">
                                Évaluation complémentaire
                              </span>
                            </div>
                          </td>
                          <td className="px-5 py-2.5 text-xs text-[#4b6485]">
                            Coeff. {eg.coefficient}
                          </td>
                          <td colSpan={3} className="px-5 py-2.5 text-center">
                            <span className="inline-block rounded-lg bg-white border border-[#8fe3cf] px-3.5 py-1 text-xs font-bold text-[#002b5b] shadow-2xs">
                              {eg.score20} / 20
                              {eg.maxScore !== 20 ? (
                                <span className="ml-1.5 text-[10px] text-[#4b6485] font-normal">
                                  (note brute : {eg.rawScore}/{eg.maxScore})
                                </span>
                              ) : null}
                            </span>
                          </td>
                          <td className="px-5 py-2.5 text-right text-[11px] font-medium text-[#4b6485] italic">
                            Inclus dans moyenne matière
                          </td>
                        </tr>
                      ))}
                    </Fragment>
                  );
                })}
              </tbody>
            {/* Ligne en bas du tableau : Note du Semestre */}
            <tfoot>
              <tr className="border-t-2 border-[#002b5b] bg-[#e5f8f3]/80">
                <td
                  colSpan={2}
                  className="px-5 py-4 font-bold text-[#002b5b] uppercase tracking-wider text-xs"
                >
                  Moyenne officielle du {currentTerm?.name || "Semestre"}
                </td>
                <td colSpan={3} className="px-5 py-4 text-xs font-semibold text-[#002b5b] text-center">
                  {publishedSemesterAverage !== null
                    ? `Total des coefficients : ${totalCoeff}`
                    : "Moyenne non calculée · En attente de publication par le professeur"}
                </td>
                <td className="px-5 py-4 text-right">
                  <div className="inline-flex items-baseline gap-1.5 rounded-lg bg-[#002b5b] px-4 py-2 text-white shadow-sm">
                    <span className="text-base font-extrabold">
                      {publishedSemesterAverage !== null ? `${round2(publishedSemesterAverage)}` : "—"}
                    </span>
                    {publishedSemesterAverage !== null ? (
                      <span className="text-xs font-semibold text-[#8fe3cf]">/ 20</span>
                    ) : null}
                  </div>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
        )}
      </Card>

      {/* Bulletins officiels */}
      <div className="space-y-4 pt-2">
        <h2 className="text-lg font-bold text-[#002b5b]">
          Bulletins officiels du semestre
        </h2>
        {reportCards.length === 0 ? (
          <EmptyState message="Aucun bulletin officiel n'a encore été publié pour ce semestre." />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {reportCards.map((card) => (
              <Card key={card.id} className="flex flex-col justify-between hover:border-[#8fe3cf] transition">
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-[#002b5b]">{card.term.name}</h3>
                    <Badge tone="success">Publié</Badge>
                  </div>
                  <p className="mt-1 text-xs text-[#4b6485]">
                    Année {card.academicYear.name}
                  </p>
                  <div className="my-4">
                    <span className="text-xs text-[#4b6485]">Moyenne générale :</span>
                    <p className="text-2xl font-extrabold text-[#002b5b]">
                      {card.average !== null ? `${round2(card.average)} / 20` : "—"}
                    </p>
                  </div>
                  {card.appreciation ? (
                    <p className="text-xs italic text-[#4b6485]">
                      « {card.appreciation} »
                    </p>
                  ) : null}
                </div>
                <div className="mt-4 pt-3 border-t border-line">
                  <Link
                    href={`/s/${schoolId}/student/bulletins/${card.id}`}
                    className="inline-block text-xs font-semibold text-[#002b5b] hover:underline"
                  >
                    Consulter et imprimer le bulletin &rarr;
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
