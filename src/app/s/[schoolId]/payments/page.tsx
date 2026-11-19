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
  SectionTitle,
  Select,
  Table,
  Td,
  Th,
  EmptyState,
} from "@/components/ui";
import {
  assignFeeAction,
  createFeeTypeAction,
} from "@/app/actions/payments";
import { AutoFilterForm } from "@/components/auto-filter-form";
import { schoolTrail } from "@/components/breadcrumbs";
import { ExportMenu } from "@/components/export-menu";
import { PaginationBar } from "@/components/pagination-bar";
import { SortHeader } from "@/components/sort-header";
import {
  PAGE_SIZE,
  buildQuery,
  parsePage,
  parseSortDir,
} from "@/lib/list-query";
import { cn, formatDate, formatMoney, fullName } from "@/lib/utils";
import type { FeeStatus, Prisma } from "@prisma/client";

const STATUS_LABEL: Record<string, string> = {
  PAID: "Soldé",
  PARTIAL: "Partiel",
  OVERDUE: "En retard",
  PENDING: "En attente",
};

function feeTone(status: string) {
  if (status === "PAID") return "success" as const;
  if (status === "OVERDUE") return "danger" as const;
  if (status === "PARTIAL") return "warning" as const;
  return "neutral" as const;
}

const TABS = [
  { id: "supervision", label: "Supervision & Recouvrement" },
  { id: "liste", label: "Frais par élève" },
  { id: "types", label: "Grille tarifaire" },
  { id: "assigner", label: "Assigner des frais" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export default async function PaymentsPage({
  params,
  searchParams,
}: {
  params: Promise<{ schoolId: string }>;
  searchParams: Promise<{
    classId?: string;
    feeTypeId?: string;
    status?: string;
    q?: string;
    page?: string;
    sort?: string;
    dir?: string;
    tab?: string;
  }>;
}) {
  const { schoolId } = await params;
  const sp = await searchParams;
  await requireSchoolAccess(schoolId, ["SCHOOL_ADMIN"]);

  const classId = sp.classId || "";
  const feeTypeId = sp.feeTypeId || "";
  const status = (sp.status || "") as FeeStatus | "";
  const q = (sp.q || "").trim();
  const page = parsePage(sp.page);
  const sort = sp.sort || "name";
  const dir = parseSortDir(sp.dir);
  const tab = (TABS.some((t) => t.id === sp.tab) ? sp.tab : "supervision") as TabId;
  const basePath = `/s/${schoolId}/payments`;
  const query = {
    classId: classId || undefined,
    feeTypeId: feeTypeId || undefined,
    status: status || undefined,
    q: q || undefined,
    sort,
    dir,
    tab,
  };

  const [feeTypes, classes, year] = await Promise.all([
    prisma.feeType.findMany({ where: { schoolId }, orderBy: { name: "asc" } }),
    prisma.class.findMany({ where: { schoolId }, orderBy: { name: "asc" } }),
    prisma.academicYear.findFirst({ where: { schoolId, isCurrent: true } }),
  ]);

  // Overall financial stats for supervision
  const allSchoolFees = await prisma.studentFee.findMany({
    where: { schoolId },
    include: {
      payments: { where: { status: "VALIDATED" } },
      feeType: true,
      student: {
        include: {
          enrollments: {
            where: year ? { academicYearId: year.id } : undefined,
            include: { class: true },
            take: 1,
          },
        },
      },
    },
  });

  const totalFacture = allSchoolFees.reduce((sum, f) => sum + f.amount, 0);
  const totalEncaisse = allSchoolFees.reduce(
    (sum, f) => sum + f.payments.reduce((pSum, p) => pSum + p.amount, 0),
    0
  );
  const totalReste = Math.max(0, totalFacture - totalEncaisse);
  const recoveryRate =
    totalFacture > 0 ? Math.round((totalEncaisse / totalFacture) * 100) : 0;

  // Breakdown by Fee Type
  const feeTypeStats = feeTypes.map((ft) => {
    const feesForType = allSchoolFees.filter((f) => f.feeTypeId === ft.id);
    const invoiced = feesForType.reduce((acc, f) => acc + f.amount, 0);
    const collected = feesForType.reduce(
      (acc, f) => acc + f.payments.reduce((pAcc, p) => pAcc + p.amount, 0),
      0
    );
    const remaining = Math.max(0, invoiced - collected);
    const rate = invoiced > 0 ? Math.round((collected / invoiced) * 100) : 0;
    return { ...ft, invoiced, collected, remaining, rate, count: feesForType.length };
  });

  // Filtered fees for "liste" tab
  const feeWhere: Prisma.StudentFeeWhereInput = {
    schoolId,
    ...(feeTypeId ? { feeTypeId } : {}),
    ...(status ? { status } : {}),
    ...(classId || q
      ? {
          student: {
            ...(classId ? { enrollments: { some: { classId } } } : {}),
            ...(q
              ? {
                  OR: [
                    { firstName: { contains: q } },
                    { lastName: { contains: q } },
                  ],
                }
              : {}),
          },
        }
      : {}),
  };

  const orderBy: Prisma.StudentFeeOrderByWithRelationInput[] =
    sort === "amount"
      ? [{ amount: dir }]
      : sort === "due"
        ? [{ dueDate: dir }]
        : sort === "status"
          ? [{ status: dir }]
          : sort === "fee"
            ? [{ feeType: { name: dir } }]
            : [{ student: { lastName: dir } }, { student: { firstName: dir } }];

  const [students, total, fees] = await Promise.all([
    prisma.student.findMany({
      where: {
        schoolId,
        active: true,
        ...(classId ? { enrollments: { some: { classId } } } : {}),
      },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    }),
    prisma.studentFee.count({ where: feeWhere }),
    tab === "liste"
      ? prisma.studentFee.findMany({
          where: feeWhere,
          include: {
            student: {
              include: {
                enrollments: {
                  where: year ? { academicYearId: year.id } : undefined,
                  include: { class: true },
                  take: 1,
                },
              },
            },
            feeType: true,
            payments: { where: { status: "VALIDATED" } },
          },
          orderBy,
          skip: (page - 1) * PAGE_SIZE,
          take: PAGE_SIZE,
        })
      : Promise.resolve([]),
  ]);

  const selectedClass = classId
    ? classes.find((c) => c.id === classId)
    : undefined;
  const exportFeesQs = buildQuery(
    {},
    {
      classId: classId || undefined,
      feeTypeId: feeTypeId || undefined,
      status: status || undefined,
      q: q || undefined,
    }
  );

  return (
    <div>
      <PageHeader
        title="Supervision Financière Globale"
        description="Vue d'ensemble de la santé financière, facturation et taux de recouvrement de l'établissement."
        breadcrumbs={schoolTrail(
          schoolId,
          { label: "Finances", path: "/payments" },
          selectedClass?.name
        )}
        actions={
          <div className="flex items-center gap-3">
            <Link
              href={`/s/${schoolId}/finance`}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#002b5b] text-white hover:bg-[#001f42] transition shadow-sm"
            >
              <span>Portail Comptabilité</span>
              <span>→</span>
            </Link>
            <ExportMenu
              csvHref={`/s/${schoolId}/export/payments${exportFeesQs}`}
              pdfHref={`/s/${schoolId}/export/payments/print${exportFeesQs}`}
            />
          </div>
        }
      />

      {/* Bannière de délégation à l'Espace Comptable */}
      <div className="mb-6 rounded-xl border border-sky-200 bg-sky-50/80 p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-sky-100 text-sky-800 flex items-center justify-center font-bold text-lg shrink-0">
            💼
          </div>
          <div>
            <h4 className="text-sm font-bold text-[#002b5b]">
              Gestion de la caisse et encaissements déléguée au Comptable
            </h4>
            <p className="text-xs text-[#4b6485] mt-0.5">
              L'enregistrement des règlements (espèces, chèques, virements), l'émission des reçus certifiés, la tenue du journal de caisse et les avoirs s'effectuent dans l'Espace Comptable.
            </p>
          </div>
        </div>
        <Link
          href={`/s/${schoolId}/finance`}
          className="shrink-0 px-3 py-1.5 rounded-lg bg-white border border-sky-300 text-xs font-bold text-[#002b5b] hover:bg-sky-100/60 transition shadow-xs"
        >
          Ouvrir la Caisse & Émettre reçus →
        </Link>
      </div>

      {/* KPI Cards de supervision financière */}
      <div className="mb-6 grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Total Facturé</div>
          <div className="mt-1 text-2xl font-black text-[#002b5b]">
            {formatMoney(totalFacture)}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            {allSchoolFees.length} frais assignés
          </div>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 shadow-xs">
          <div className="text-xs font-medium text-emerald-800">Total Encaissé</div>
          <div className="mt-1 text-2xl font-black text-emerald-700">
            {formatMoney(totalEncaisse)}
          </div>
          <div className="mt-1 text-[11px] text-emerald-600 font-semibold">
            Règlements validés
          </div>
        </div>

        <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-4 shadow-xs">
          <div className="text-xs font-medium text-rose-800">Reste à Recouvrer</div>
          <div className="mt-1 text-2xl font-black text-rose-700">
            {formatMoney(totalReste)}
          </div>
          <div className="mt-1 text-[11px] text-rose-600 font-semibold">
            {allSchoolFees.filter((f) => f.status !== "PAID").length} dossiers en attente
          </div>
        </div>

        <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-4 shadow-xs">
          <div className="text-xs font-medium text-[#002b5b]">Taux de Recouvrement</div>
          <div className="mt-1 text-2xl font-black text-[#002b5b]">
            {recoveryRate}%
          </div>
          <div className="mt-2 w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
            <div
              className="bg-[#002b5b] h-1.5 rounded-full transition-all duration-500"
              style={{ width: `${Math.min(100, recoveryRate)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Navigation Onglets */}
      <div className="mb-6 border-b border-slate-200 flex gap-2">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={`${basePath}?${buildQuery(query, { tab: t.id, page: undefined })}`}
            className={cn(
              "px-4 py-2.5 text-xs font-bold border-b-2 -mb-px transition-colors",
              tab === t.id
                ? "border-[#002b5b] text-[#002b5b]"
                : "border-transparent text-slate-500 hover:text-slate-800"
            )}
          >
            {t.label}
          </Link>
        ))}
      </div>

      {/* TAB 1: SUPERVISION & RECOUVREMENT */}
      {tab === "supervision" && (
        <div className="space-y-6">
          <Card>
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-[#002b5b] text-base">
                  Répartition du Recouvrement par Ligne Tarifaire
                </h3>
                <p className="text-xs text-[#4b6485]">
                  Comparatif facturé / encaissé pour chaque catégorie de frais scolaire.
                </p>
              </div>
            </div>

            <Table>
              <thead>
                <tr>
                  <Th>Catégorie de frais</Th>
                  <Th>Élèves concernés</Th>
                  <Th>Total Facturé</Th>
                  <Th>Total Encaissé</Th>
                  <Th>Reste à percevoir</Th>
                  <Th>Taux</Th>
                </tr>
              </thead>
              <tbody>
                {feeTypeStats.map((ft) => (
                  <tr key={ft.id} className="hover:bg-slate-50/60 transition">
                    <Td className="font-bold text-[#002b5b]">{ft.name}</Td>
                    <Td className="text-xs text-slate-600">{ft.count} élèves</Td>
                    <Td className="font-semibold text-slate-900">{formatMoney(ft.invoiced)}</Td>
                    <Td className="font-bold text-emerald-700">{formatMoney(ft.collected)}</Td>
                    <Td className="font-bold text-rose-600">{formatMoney(ft.remaining)}</Td>
                    <Td>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-[#002b5b] w-9">
                          {ft.rate}%
                        </span>
                        <div className="w-20 bg-slate-100 rounded-full h-1.5 overflow-hidden">
                          <div
                            className={cn(
                              "h-1.5 rounded-full",
                              ft.rate >= 80 ? "bg-emerald-500" : ft.rate >= 50 ? "bg-amber-500" : "bg-rose-500"
                            )}
                            style={{ width: `${Math.min(100, ft.rate)}%` }}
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
      )}

      {/* TAB 2: LISTE DES FRAIS PAR ÉLÈVE */}
      {tab === "liste" && (
        <Card>
          <div className="p-4 border-b border-slate-100">
            <AutoFilterForm className="grid gap-3 sm:grid-cols-4">
              <input type="hidden" name="tab" value="liste" />
              <Field label="Classe">
                <Select name="classId" defaultValue={classId}>
                  <option value="">Toutes les classes</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Frais">
                <Select name="feeTypeId" defaultValue={feeTypeId}>
                  <option value="">Tous les frais</option>
                  {feeTypes.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Statut">
                <Select name="status" defaultValue={status}>
                  <option value="">Tous les statuts</option>
                  <option value="PAID">Soldé</option>
                  <option value="PARTIAL">Partiel</option>
                  <option value="OVERDUE">En retard</option>
                  <option value="PENDING">En attente</option>
                </Select>
              </Field>
              <Field label="Recherche">
                <Input
                  name="q"
                  type="search"
                  defaultValue={q}
                  placeholder="Nom ou prénom..."
                />
              </Field>
            </AutoFilterForm>
          </div>

          {fees.length === 0 ? (
            <div className="p-6">
              <EmptyState message="Aucun frais trouvé pour ces critères." />
            </div>
          ) : (
            <>
              <Table>
                <thead>
                  <tr>
                    <SortHeader
                      basePath={basePath}
                      column="name"
                      sort={sort}
                      dir={dir}
                      label="Élève"
                      query={query}
                    />
                    <Th>Classe</Th>
                    <SortHeader
                      basePath={basePath}
                      column="fee"
                      sort={sort}
                      dir={dir}
                      label="Frais"
                      query={query}
                    />
                    <SortHeader
                      basePath={basePath}
                      column="amount"
                      sort={sort}
                      dir={dir}
                      label="Montant dû"
                      query={query}
                    />
                    <Th>Payé</Th>
                    <Th>Reste</Th>
                    <Th>Échéance</Th>
                    <SortHeader
                      basePath={basePath}
                      column="status"
                      sort={sort}
                      dir={dir}
                      label="Statut"
                      query={query}
                    />
                  </tr>
                </thead>
                <tbody>
                  {fees.map((fee) => {
                    const studentClass = fee.student.enrollments[0]?.class?.name;
                    const paid = fee.payments.reduce((s, p) => s + p.amount, 0);
                    const remaining = Math.max(0, fee.amount - paid);

                    return (
                      <tr key={fee.id} className="hover:bg-slate-50/60 transition">
                        <Td className="font-bold text-[#002b5b]">
                          {fullName(fee.student.firstName, fee.student.lastName)}
                        </Td>
                        <Td className="text-xs text-slate-500">
                          {studentClass || "—"}
                        </Td>
                        <Td className="font-medium text-slate-800">
                          {fee.feeType.name}
                        </Td>
                        <Td className="font-semibold text-slate-900">
                          {formatMoney(fee.amount)}
                        </Td>
                        <Td className="font-bold text-emerald-700">
                          {formatMoney(paid)}
                        </Td>
                        <Td className="font-bold text-rose-600">
                          {formatMoney(remaining)}
                        </Td>
                        <Td className="text-xs text-slate-500">
                          {fee.dueDate ? formatDate(fee.dueDate) : "—"}
                        </Td>
                        <Td>
                          <Badge tone={feeTone(fee.status)}>
                            {STATUS_LABEL[fee.status] || fee.status}
                          </Badge>
                        </Td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
              <div className="p-4 border-t border-slate-100">
                <PaginationBar
                  basePath={basePath}
                  page={page}
                  pageSize={PAGE_SIZE}
                  total={total}
                  query={query}
                />
              </div>
            </>
          )}
        </Card>
      )}

      {/* TAB 3: TYPES DE FRAIS */}
      {tab === "types" && (
        <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          <Card>
            <div className="p-4 border-b border-slate-100">
              <h3 className="font-bold text-[#002b5b]">Tarifs scolaires configurés</h3>
            </div>
            {feeTypes.length === 0 ? (
              <div className="p-6">
                <EmptyState message="Aucun type de frais défini pour cet établissement." />
              </div>
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>Libellé</Th>
                    <Th>Montant par défaut</Th>
                    <Th>Description</Th>
                  </tr>
                </thead>
                <tbody>
                  {feeTypes.map((ft) => (
                    <tr key={ft.id}>
                      <Td className="font-bold text-[#002b5b]">{ft.name}</Td>
                      <Td className="font-semibold text-emerald-700">
                        {formatMoney(ft.amount)}
                      </Td>
                      <Td className="text-xs text-slate-500">
                        {ft.description || "—"}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>

          <Card>
            <div className="p-4 border-b border-slate-100">
              <SectionTitle>Ajouter un type de frais</SectionTitle>
              <p className="text-xs text-[#4b6485] mt-1">
                Définissez les rubriques de facturation.
              </p>
            </div>
            <form
              action={createFeeTypeAction.bind(null, schoolId)}
              className="p-4 space-y-3"
            >
              <Field label="Nom de la rubrique *">
                <Input
                  name="name"
                  placeholder="Ex : Scolarité T1, Inscription, Cantine..."
                  required
                />
              </Field>
              <Field label="Montant par défaut (MAD / €) *">
                <Input
                  name="amount"
                  type="number"
                  step="0.01"
                  placeholder="1500"
                  required
                />
              </Field>
              <Field label="Description (facultatif)">
                <Input
                  name="description"
                  placeholder="Modalités ou période..."
                />
              </Field>
              <Button type="submit" variant="primary" className="w-full">
                Créer le tarif
              </Button>
            </form>
          </Card>
        </div>
      )}

      {/* TAB 4: ASSIGNER DES FRAIS */}
      {tab === "assigner" && (
        <Card className="max-w-2xl">
          <div className="p-4 border-b border-slate-100">
            <SectionTitle>Attribuer des frais scolaires</SectionTitle>
            <p className="text-xs text-[#4b6485] mt-1">
              Facturez un groupe ou toute une classe en une seule étape.
            </p>
          </div>
          <form
            action={assignFeeAction.bind(null, schoolId)}
            className="p-6 space-y-4"
          >
            <Field label="Type de frais *">
              <Select name="feeTypeId" required>
                <option value="">Sélectionner une rubrique tarifaire...</option>
                {feeTypes.map((ft) => (
                  <option key={ft.id} value={ft.id}>
                    {ft.name} — {formatMoney(ft.amount)}
                  </option>
                ))}
              </Select>
            </Field>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field label="Cible : Toute une classe (recommandé)">
                <Select name="classId">
                  <option value="">(Facultatif) Choisir une classe...</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </Field>

              <Field label="Ou cibler un élève individuel">
                <Select name="studentId">
                  <option value="">(Facultatif) Choisir un élève...</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {fullName(s.firstName, s.lastName)} ({s.matricule})
                    </option>
                  ))}
                </Select>
              </Field>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field label="Montant spécifique (facultatif, sinon tarif défaut)">
                <Input
                  name="customAmount"
                  type="number"
                  step="0.01"
                  placeholder="Laisser vide pour tarif standard"
                />
              </Field>
              <Field label="Date d'échéance *">
                <Input name="dueDate" type="date" required />
              </Field>
            </div>

            <Button type="submit" variant="primary" className="w-full">
              Assigner et générer les appels de frais
            </Button>
          </form>
        </Card>
      )}
    </div>
  );
}
