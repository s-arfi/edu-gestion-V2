import { Fragment } from "react";
import Link from "next/link";
import { requireSchoolAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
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
import { fullName } from "@/lib/utils";
import { PrintButton } from "@/components/print-button";

export default async function ParentGradesPage({
  params,
  searchParams,
}: {
  params: Promise<{ schoolId: string }>;
  searchParams: Promise<{ studentId?: string; termId?: string }>;
}) {
  const { schoolId } = await params;
  const sp = await searchParams;
  const { user } = await requireSchoolAccess(schoolId, ["PARENT", "SCHOOL_ADMIN"]);

  const parent = await prisma.parent.findFirst({
    where: { schoolId, userId: user.id },
    include: {
      children: {
        include: {
          student: {
            include: {
              enrollments: {
                include: { class: true, academicYear: true },
                orderBy: { createdAt: "desc" },
                take: 1,
              },
            },
          },
        },
      },
    },
  });

  if (!parent || parent.children.length === 0) {
    return <EmptyState message="Aucun enfant rattaché à votre compte parent." />;
  }

  const children = parent.children.map((c) => c.student);

  // Enfant sélectionné (par défaut le premier)
  const selectedStudentId = sp.studentId || children[0].id;
  const activeStudent = children.find((c) => c.id === selectedStudentId) || children[0];
  const activeEnrollment = activeStudent.enrollments[0];
  const academicYearId = activeEnrollment?.academicYearId;

  // Semestres de l'année scolaire de l'enfant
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

  // Matières de la classe de l'enfant
  const subjects = await getClassRelevantSubjects(
    schoolId,
    activeStudent.id,
    activeEnrollment?.classId
  );

  // Notes de l'enfant pour la période
  const grades = selectedTermId
    ? await prisma.grade.findMany({
        where: {
          schoolId,
          studentId: activeStudent.id,
          termId: selectedTermId,
        },
        include: {
          subject: true,
          term: true,
        },
        orderBy: { createdAt: "asc" },
      })
    : [];

  // Bulletins officiels publiés pour cet enfant
  const reportCards = await prisma.reportCard.findMany({
    where: {
      schoolId,
      studentId: activeStudent.id,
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

  // Moyenne officielle du semestre (si bulletin publié)
  const publishedReportCard = reportCards.find((r) => r.termId === selectedTermId);
  const publishedSemesterAverage =
    publishedReportCard?.average !== null && publishedReportCard?.average !== undefined
      ? publishedReportCard.average
      : null;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Relevé de notes & Évaluations"
        description="Consultez les notes des contrôles continus, coefficients et moyennes de vos enfants."
        actions={<PrintButton />}
      />

      {/* Sélecteur d'enfant (si le parent a plusieurs enfants) */}
      {children.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-surface p-2 shadow-xs">
          <span className="px-3 text-xs font-bold uppercase tracking-wider text-[#4b6485]">
            Enfant :
          </span>
          {children.map((child) => {
            const isSelected = child.id === activeStudent.id;
            const childEnrollment = child.enrollments[0];
            return (
              <Link
                key={child.id}
                href={`/s/${schoolId}/parent/grades?studentId=${child.id}${selectedTermId ? `&termId=${selectedTermId}` : ""}`}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition shadow-xs ${
                  isSelected
                    ? "bg-[#002b5b] text-white"
                    : "bg-[#f4f8fc] text-[#002b5b] hover:bg-[#8fe3cf]/20 border border-line"
                }`}
              >
                <span>👤 {fullName(child.firstName, child.lastName)}</span>
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                    isSelected ? "bg-white/20 text-white" : "bg-white text-[#4b6485] border border-line"
                  }`}
                >
                  {childEnrollment ? childEnrollment.class.name : "Non inscrit"}
                </span>
              </Link>
            );
          })}
        </div>
      )}

      {/* Fiche d'identification de l'élève */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#8fe3cf]/40 bg-gradient-to-r from-[#eef8ff] to-[#f4fbf8] p-5 shadow-xs">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#002b5b] text-lg font-bold text-white shadow-sm">
            {activeStudent.firstName[0]}
            {activeStudent.lastName[0]}
          </div>
          <div>
            <h2 className="text-xl font-bold text-[#002b5b]">
              {fullName(activeStudent.firstName, activeStudent.lastName)}
            </h2>
            <p className="text-xs font-semibold text-[#4b6485]">
              Matricule : <span className="font-mono text-[#002b5b]">{activeStudent.matricule}</span> · Classe :{" "}
              <span className="font-bold text-[#002b5b]">
                {activeEnrollment ? activeEnrollment.class.name : "—"}
              </span>{" "}
              · {activeEnrollment ? `Année ${activeEnrollment.academicYear.name}` : ""}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/s/${schoolId}/parent/bulletins`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-white px-3.5 py-2 text-xs font-bold text-[#002b5b] shadow-2xs hover:bg-[#8fe3cf]/20 transition"
          >
            📜 Voir bulletins officiels
          </Link>
          <Link
            href={`/s/${schoolId}/parent/attendance`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-white px-3.5 py-2 text-xs font-bold text-[#002b5b] shadow-2xs hover:bg-[#8fe3cf]/20 transition"
          >
            ⏱️ Absences de l'enfant
          </Link>
        </div>
      </div>

      {/* Sélecteur de Semestre */}
      {terms.length > 0 ? (
        <div className="flex flex-wrap items-center gap-3 border-b border-[#c9d7ee] pb-4">
          <span className="text-sm font-semibold text-[#1a3d6e]">Semestre :</span>
          {terms.map((t) => {
            const isSelected = t.id === selectedTermId;
            return (
              <Link
                key={t.id}
                href={`/s/${schoolId}/parent/grades?studentId=${activeStudent.id}&termId=${t.id}`}
                className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
                  isSelected
                    ? "bg-[#002b5b] text-white shadow-xs"
                    : "bg-[#eaf2fb] text-[#1a3d6e] hover:bg-[#8fe3cf]/30"
                }`}
              >
                {t.name}
              </Link>
            );
          })}
        </div>
      ) : null}

      {/* Cartes d'indicateurs synthétiques */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-2xl border border-line bg-white p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#4b6485]">
            Matières au programme
          </p>
          <p className="mt-1 text-2xl font-black text-[#002b5b]">{subjects.length}</p>
          <p className="mt-0.5 text-[11px] text-[#4b6485]">
            {evaluatedSubjectsCount} déjà évaluée(s)
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-white p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#4b6485]">
            Notes enregistrées
          </p>
          <p className="mt-1 text-2xl font-black text-[#002b5b]">{grades.length}</p>
          <p className="mt-0.5 text-[11px] text-[#4b6485]">sur {currentTerm?.name || "la période"}</p>
        </div>

        <div className="rounded-2xl border border-line bg-white p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#4b6485]">
            Total des coefficients
          </p>
          <p className="mt-1 text-2xl font-black text-[#002b5b]">{totalCoeff}</p>
          <p className="mt-0.5 text-[11px] text-[#4b6485]">pondération académique</p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
            Moyenne du semestre
          </p>
          <p className="mt-1 text-2xl font-black text-emerald-700">
            {publishedSemesterAverage !== null ? `${publishedSemesterAverage} / 20` : "—"}
          </p>
          <p className="mt-0.5 text-[11px] text-emerald-800 font-medium">
            {publishedSemesterAverage !== null
              ? "✓ Bulletin officiel publié"
              : "En attente de publication officielle"}
          </p>
        </div>
      </div>

      {/* Tableau détaillé du relevé de notes */}
      <Card className="overflow-hidden border border-line bg-surface p-0 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-[#f8fafc] px-6 py-4">
          <div>
            <h3 className="text-base font-bold text-[#002b5b]">
              Relevé officiel des contrôles continus & examens
            </h3>
            <p className="text-xs text-[#4b6485]">
              Affichage synchronisé en temps réel avec les saisies des enseignants
            </p>
          </div>
          <span className="rounded-lg bg-[#8fe3cf]/25 border border-[#8fe3cf] px-3 py-1 text-xs font-bold text-[#002b5b]">
            {currentTerm?.name || "Semestre actif"}
          </span>
        </div>

        {rows.length === 0 ? (
          <div className="p-8">
            <EmptyState message="Aucune matière configurée pour cette classe." />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-[#f4f8fc] border-b border-line text-[11px] font-bold uppercase tracking-wider text-[#4b6485]">
                <tr>
                  <th className="px-5 py-3.5">Matière</th>
                  <th className="px-5 py-3.5">Coefficient</th>
                  <th className="px-5 py-3.5 text-center">Contrôle Continu 1</th>
                  <th className="px-5 py-3.5 text-center">Contrôle Continu 2</th>
                  <th className="px-5 py-3.5 text-center">Contrôle Continu 3</th>
                  <th className="px-5 py-3.5 text-right">Moyenne Matière</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/60">
                {rows.map((r) => {
                  const slots = [r.cc1, r.cc2, r.cc3];
                  return (
                    <Fragment key={r.subjectId}>
                      <tr className="transition hover:bg-[#f8fafc]/80">
                        <td className="px-5 py-3.5 font-bold text-[#002b5b]">
                          {r.subjectName}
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

                      {/* Lignes complémentaires si CC4, CC5 etc. */}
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
              {/* Ligne officielle en bas de tableau */}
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
                      : "Moyenne non calculée · En attente de publication officielle par l'établissement"}
                  </td>
                  <td className="px-5 py-4 text-right">
                    <div className="inline-flex items-baseline gap-1.5 rounded-lg bg-[#002b5b] px-4 py-2 text-white shadow-sm">
                      <span className="text-[11px] font-medium uppercase text-white/80">Moyenne :</span>
                      <span className="text-base font-black">
                        {publishedSemesterAverage !== null ? `${publishedSemesterAverage} / 20` : "—"}
                      </span>
                    </div>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
