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
}: {
  params: Promise<{ schoolId: string }>;
}) {
  const { schoolId } = await params;
  await requireSchoolAccess(schoolId, ["SCHOOL_ADMIN"]);

  const years = await prisma.academicYear.findMany({
    where: { schoolId },
    orderBy: { startDate: "desc" },
    include: { terms: { orderBy: { order: "asc" } } },
  });

  return (
    <div>
      <PageHeader
        title="Années Scolaires & Clôture"
        description="Gestion du cycle de vie des années scolaires : ouverture, verrouillage des notes, clôture officielle et archivage."
      />

      {/* Guide informatif */}
      <div className="mb-6 rounded-xl border border-blue-200 bg-blue-50/60 p-4 text-xs text-[#002b5b] flex items-start gap-3">
        <span className="text-xl">ℹ️</span>
        <div>
          <span className="font-bold">Cycle de vie d'une année scolaire :</span>
          <ul className="list-disc pl-4 mt-1 space-y-0.5 text-[#4b6485]">
            <li><strong>Active / Courante :</strong> Saisie des notes, absences et encaissements opérationnels.</li>
            <li><strong>Clôturée :</strong> Verrouillage définitif des saisies d'évaluations et calcul figé des moyennes annuelles.</li>
            <li><strong>Archivée :</strong> Année basculée dans les registres d'archives historiques en consultation seule.</li>
          </ul>
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-[1.3fr_0.7fr]">
        <div>
          {years.length === 0 ? (
            <EmptyState message="Aucune année scolaire." />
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
                  const isClosed = y.status === "CLOSED";
                  const isArchived = y.status === "ARCHIVED";

                  return (
                    <tr key={y.id} className="hover:bg-slate-50/60 transition">
                      <Td className="font-bold text-[#002b5b] text-sm">
                        {y.name}
                        {y.isCurrent && (
                          <span className="ml-2 text-[10px] uppercase font-extrabold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
                            En cours
                          </span>
                        )}
                      </Td>
                      <Td className="text-xs text-[#4b6485]">
                        {formatDate(y.startDate)} → {formatDate(y.endDate)}
                      </Td>
                      <Td className="text-xs font-semibold text-[#002b5b]">
                        {y.terms.map((t) => t.name).join(", ")}
                      </Td>
                      <Td>
                        {isArchived ? (
                          <Badge tone="neutral">Archivée</Badge>
                        ) : isClosed ? (
                          <Badge tone="warning">Clôturée</Badge>
                        ) : y.isCurrent ? (
                          <Badge tone="success">Active</Badge>
                        ) : (
                          <Badge tone="neutral">Inactive</Badge>
                        )}
                      </Td>
                      <Td className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          {!y.isCurrent && !isArchived && (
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

                          {!isClosed && !isArchived && y.isCurrent && (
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
                                🔒 Clôturer
                              </ConfirmSubmit>
                            </form>
                          )}

                          {isClosed && !isArchived && (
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
                                  📦 Archiver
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
    </div>
  );
}
