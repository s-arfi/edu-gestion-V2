import Link from "next/link";
import { requireSchoolAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  Badge,
  Button,
  Card,
  Field,
  Input,
  PageHeader,
  Table,
  Td,
  Th,
  EmptyState,
} from "@/components/ui";
import {
  createAcademicYearAction,
  setCurrentYearAction,
  closeAcademicYearAction,
  archiveAcademicYearAction,
  reactivateAcademicYearAction,
} from "@/app/actions/academic";
import { formatDate } from "@/lib/utils";
import { ConfirmSubmit } from "@/components/confirm-submit";

export default async function YearsPage({
  params,
  searchParams,
}: {
  params: Promise<{ schoolId: string }>;
  searchParams: Promise<{ yearId?: string; termId?: string }>;
}) {
  const { schoolId } = await params;
  const sp = await searchParams;
  await requireSchoolAccess(schoolId, ["SCHOOL_ADMIN"]);

  const years = await prisma.academicYear.findMany({
    where: { schoolId },
    orderBy: { startDate: "desc" },
    include: { terms: { orderBy: { order: "asc" } } },
  });

  const selectedYear =
    (sp.yearId && years.find((y) => y.id === sp.yearId)) ||
    years.find((y) => y.isCurrent) ||
    years[0];

  const selectedTerm =
    (sp.termId && selectedYear?.terms.find((t) => t.id === sp.termId)) ||
    selectedYear?.terms[0];

  const isClosed = selectedYear?.status === "CLOSED" || selectedYear?.status === "ARCHIVED";

  // Charger les notes associées au trimestre et à l'année sélectionnés
  const grades = selectedTerm
    ? await prisma.grade.findMany({
        where: {
          schoolId,
          termId: selectedTerm.id,
        },
        include: {
          subject: {
            include: {
              teacherAssignments: {
                include: {
                  teacher: true,
                },
              },
            },
          },
          createdBy: true,
          student: true,
          term: true,
        },
        orderBy: [{ subject: { name: "asc" } }, { createdAt: "desc" }],
      })
    : [];

  type SubjectSummary = {
    subjectId: string;
    subjectName: string;
    subjectCode: string;
    teachers: string[];
    gradesCount: number;
    average: number | null;
    minScore: number | null;
    maxScore: number | null;
  };

  const subjectMap = new Map<string, SubjectSummary>();

  for (const g of grades) {
    let entry = subjectMap.get(g.subjectId);
    if (!entry) {
      const teachersList: string[] = [];
      if (g.createdBy) {
        teachersList.push(`${g.createdBy.firstName} ${g.createdBy.lastName}`);
      }
      for (const ta of g.subject.teacherAssignments) {
        const name = `${ta.teacher.firstName} ${ta.teacher.lastName}`;
        if (!teachersList.includes(name)) teachersList.push(name);
      }

      entry = {
        subjectId: g.subjectId,
        subjectName: g.subject.name,
        subjectCode: g.subject.code || "GEN",
        teachers: teachersList.length > 0 ? teachersList : ["Corps professoral assigné"],
        gradesCount: 0,
        average: null,
        minScore: null,
        maxScore: null,
      };
      subjectMap.set(g.subjectId, entry);
    }
    entry.gradesCount++;
  }

  for (const entry of Array.from(subjectMap.values())) {
    const subjectGrades = grades.filter((g) => g.subjectId === entry.subjectId);
    if (subjectGrades.length > 0) {
      const sum = subjectGrades.reduce(
        (acc, curr) => acc + (curr.score / curr.maxScore) * 20,
        0
      );
      entry.average = Math.round((sum / subjectGrades.length) * 100) / 100;
      const scores20 = subjectGrades.map(
        (curr) => (curr.score / curr.maxScore) * 20
      );
      entry.minScore = Math.round(Math.min(...scores20) * 100) / 100;
      entry.maxScore = Math.round(Math.max(...scores20) * 100) / 100;
    }
  }

  const subjectSummaries = Array.from(subjectMap.values());

  return (
    <div>
      <PageHeader
        title="Années Scolaires & Clôture"
        description="Gestion du cycle de vie des années scolaires : ouverture, suivi des notes par matière et enseignant, clôture officielle et archivage."
      />

      {/* Guide informatif */}
      <div className="mb-6 rounded-xl border border-blue-200 bg-blue-50/60 p-4 text-xs text-[#002b5b]">
        <span className="font-bold">Règles de clôture et verrouillage des notes :</span>
        <ul className="list-disc pl-4 mt-1 space-y-0.5 text-[#4b6485]">
          <li>
            <strong>Année active :</strong> Les enseignants et l'administration peuvent saisir, modifier et ajuster les notes et évaluations.
          </li>
          <li>
            <strong>Année clôturée :</strong> Verrouillage définitif. Dès que l'année est clôturée, toutes les notes sont figées et certifiées : aucune modification n'est permise.
          </li>
          <li>
            <strong>Archivée :</strong> Registre historique conservé en lecture seule.
          </li>
        </ul>
      </div>

      <div className="grid gap-8 lg:grid-cols-[1.3fr_0.7fr] mb-8">
        <div>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#002b5b]">
              Registres des Années Scolaires
            </h3>
            <span className="text-xs text-slate-500">
              Cliquez sur une année pour auditer ses notes
            </span>
          </div>

          {years.length === 0 ? (
            <EmptyState message="Aucune année scolaire enregistrée." />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Année</Th>
                  <Th>Période</Th>
                  <Th>Trimestres</Th>
                  <Th>Statut</Th>
                  <Th><div className="text-right">Actions de cycle</div></Th>
                </tr>
              </thead>
              <tbody>
                {years.map((y) => {
                  const isYClosed = y.status === "CLOSED";
                  const isYArchived = y.status === "ARCHIVED";
                  const isSelected = selectedYear?.id === y.id;

                  return (
                    <tr
                      key={y.id}
                      className={`transition ${
                        isSelected
                          ? "bg-sky-50/80 font-medium"
                          : "hover:bg-slate-50/60"
                      }`}
                    >
                      <Td className="font-bold text-[#002b5b] text-sm">
                        <Link
                          href={`/s/${schoolId}/years?yearId=${y.id}`}
                          className="hover:underline flex items-center gap-1.5"
                        >
                          {y.name}
                          {y.isCurrent && (
                            <span className="text-[10px] uppercase font-extrabold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
                              En cours
                            </span>
                          )}
                          {isSelected && (
                            <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#002b5b] text-white">
                              Sélectionnée
                            </span>
                          )}
                        </Link>
                      </Td>
                      <Td className="text-xs text-[#4b6485]">
                        {formatDate(y.startDate)} → {formatDate(y.endDate)}
                      </Td>
                      <Td className="text-xs font-semibold text-[#002b5b]">
                        {y.terms.map((t) => t.name).join(", ")}
                      </Td>
                      <Td>
                        {isYArchived ? (
                          <Badge tone="neutral">Archivée</Badge>
                        ) : isYClosed ? (
                          <Badge tone="warning">Clôturée</Badge>
                        ) : y.isCurrent ? (
                          <Badge tone="success">Active</Badge>
                        ) : (
                          <Badge tone="neutral">Inactive</Badge>
                        )}
                      </Td>
                      <Td className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          {!y.isCurrent && !isYArchived && (
                            <form
                              action={async () => {
                                "use server";
                                await setCurrentYearAction(schoolId, y.id);
                              }}
                            >
                              <button
                                type="submit"
                                className="px-2.5 py-1 text-xs font-semibold rounded border border-slate-300 hover:bg-slate-100 text-slate-700 transition"
                              >
                                Définir courante
                              </button>
                            </form>
                          )}

                          {!isYClosed && !isYArchived && y.isCurrent && (
                            <form
                              action={async () => {
                                "use server";
                                await closeAcademicYearAction(schoolId, y.id);
                              }}
                            >
                              <ConfirmSubmit
                                message={`Êtes-vous certain de vouloir clôturer l'année ${y.name} ? Cette action verrouillera définitivement la saisie des notes.`}
                                className="px-2.5 py-1 text-xs font-semibold rounded bg-amber-50 border border-amber-300 text-amber-800 hover:bg-amber-100 transition"
                              >
                                Clôturer
                              </ConfirmSubmit>
                            </form>
                          )}

                          {isYClosed && !isYArchived && (
                            <>
                              <form
                                action={async () => {
                                  "use server";
                                  await archiveAcademicYearAction(schoolId, y.id);
                                }}
                              >
                                <ConfirmSubmit
                                  message={`Voulez-vous archiver définitivement l'année ${y.name} ? Elle passera en historique.`}
                                  className="px-2.5 py-1 text-xs font-semibold rounded bg-slate-100 border border-slate-300 text-slate-800 hover:bg-slate-200 transition"
                                >
                                  Archiver
                                </ConfirmSubmit>
                              </form>

                              <form
                                action={async () => {
                                  "use server";
                                  await reactivateAcademicYearAction(schoolId, y.id);
                                }}
                              >
                                <button
                                  type="submit"
                                  className="px-2 py-1 text-xs font-medium rounded text-slate-600 hover:underline"
                                >
                                  Réouvrir
                                </button>
                              </form>
                            </>
                          )}
                        </div>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </div>

        <Card className="p-6">
          <h3 className="font-bold text-[#002b5b] text-base mb-1">
            Créer une nouvelle année scolaire
          </h3>
          <p className="text-xs text-[#4b6485] mb-4">
            Initialise l'année et génère automatiquement les 3 trimestres scolaires.
          </p>
          <form
            action={createAcademicYearAction.bind(null, schoolId)}
            className="space-y-4"
          >
            <Field label="Libellé de l'année *">
              <Input name="name" placeholder="Ex: 2026-2027" required />
            </Field>
            <Field label="Date de début *">
              <Input name="startDate" type="date" required />
            </Field>
            <Field label="Date de fin *">
              <Input name="endDate" type="date" required />
            </Field>
            <label className="flex items-center gap-2 text-xs font-semibold text-[#002b5b] cursor-pointer">
              <input
                type="checkbox"
                name="isCurrent"
                className="rounded border-slate-300 text-[#002b5b] focus:ring-[#002b5b]"
              />
              Définir immédiatement comme année courante
            </label>
            <Button type="submit" variant="primary" className="w-full">
              Créer l'année scolaire
            </Button>
          </form>
        </Card>
      </div>

      {/* SECTION VÉRIFICATION ET ÉTAT DES NOTES AVANT / APRÈS CLÔTURE */}
      {selectedYear && (
        <Card className="p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#4b6485]">
                  Contrôle des évaluations
                </span>
                <span className="text-slate-300">·</span>
                <span className="text-xs font-bold text-[#002b5b]">
                  Année {selectedYear.name}
                </span>
              </div>
              <h3 className="text-lg font-black text-[#002b5b] mt-0.5">
                Notes des Matières et Enseignants avant Clôture
              </h3>
            </div>

            {/* Onglets de trimestres */}
            <div className="flex flex-wrap items-center gap-1.5">
              {selectedYear.terms.map((t) => {
                const isTermActive = selectedTerm?.id === t.id;
                return (
                  <Link
                    key={t.id}
                    href={`/s/${schoolId}/years?yearId=${selectedYear.id}&termId=${t.id}`}
                    className={`px-3 py-1.5 text-xs font-bold rounded-lg transition ${
                      isTermActive
                        ? "bg-[#002b5b] text-white shadow-2xs"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {t.name}
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Bannière de statut de clôture */}
          <div className="mt-4 mb-6">
            {isClosed ? (
              <div className="rounded-xl border border-amber-300 bg-amber-50/80 p-4 text-xs text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <span className="font-bold text-sm block text-amber-950">
                    Année scolaire clôturée — Notes figées définitivement
                  </span>
                  <p className="mt-0.5 text-amber-800">
                    Toutes les notes de chaque matière et de chaque professeur sont verrouillées. Aucune modification n'est permise.
                  </p>
                </div>
                <Badge tone="warning">Verrouillé / Immuable</Badge>
              </div>
            ) : (
              <div className="rounded-xl border border-emerald-300 bg-emerald-50/80 p-4 text-xs text-emerald-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <span className="font-bold text-sm block text-emerald-950">
                    Saisie ouverte — Notes modifiables avant clôture
                  </span>
                  <p className="mt-0.5 text-emerald-800">
                    Les professeurs peuvent enregistrer et corriger les notes de {selectedTerm?.name || "la période"}. Dès clôture officielle par l'administration, aucun changement ne sera possible.
                  </p>
                </div>
                <Badge tone="success">Saisie autorisée</Badge>
              </div>
            )}
          </div>

          {/* Tableau synthétique des notes par matière et enseignant */}
          {subjectSummaries.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              Aucune évaluation ou note enregistrée pour {selectedTerm?.name || "ce trimestre"}. Les professeurs peuvent renseigner les notes tant que l'année est ouverte.
            </div>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Matière</Th>
                  <Th>Enseignant(s) Responsable(s)</Th>
                  <Th>Trimestre</Th>
                  <Th>Notes Saisies</Th>
                  <Th>Moyenne Période</Th>
                  <Th>Note Min / Max</Th>
                  <Th><div className="text-right">État Verrouillage</div></Th>
                </tr>
              </thead>
              <tbody>
                {subjectSummaries.map((sub) => (
                  <tr key={sub.subjectId} className="hover:bg-slate-50/60 transition">
                    <Td className="font-bold text-[#002b5b] text-xs">
                      {sub.subjectName}
                      <span className="block text-[10px] font-normal text-slate-400">
                        Code: {sub.subjectCode}
                      </span>
                    </Td>
                    <Td className="text-xs text-slate-700 font-medium">
                      {sub.teachers.join(", ")}
                    </Td>
                    <Td className="text-xs font-semibold text-[#002b5b]">
                      {selectedTerm?.name}
                    </Td>
                    <Td className="text-xs font-bold text-slate-900">
                      {sub.gradesCount} note(s)
                    </Td>
                    <Td className="text-xs font-extrabold text-[#002b5b]">
                      {sub.average !== null ? `${sub.average} / 20` : "-"}
                    </Td>
                    <Td className="text-xs text-slate-500 font-mono">
                      {sub.minScore !== null && sub.maxScore !== null
                        ? `[ ${sub.minScore} - ${sub.maxScore} ]`
                        : "-"}
                    </Td>
                    <Td className="text-right">
                      {isClosed ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-amber-100 text-amber-900">
                          Figé (Clôturé)
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-100 text-emerald-800">
                          Modifiable
                        </span>
                      )}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      )}
    </div>
  );
}
