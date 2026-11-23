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
  Select,
  Table,
  Td,
  Th,
  EmptyState,
} from "@/components/ui";
import { schoolTrail } from "@/components/breadcrumbs";
import { ComptableNavTabs } from "@/components/comptable-nav-tabs";
import { recordExpenseAction } from "@/app/actions/finance";
import { formatDate, formatMoney } from "@/lib/utils";

const CATEGORIES = [
  { value: "SALAIRES", label: "Salaires & Rémunérations" },
  { value: "LOYER", label: "Loyer & Charges locatives" },
  { value: "ENERGIE", label: "Électricité, Eau & Télécoms" },
  { value: "FOURNITURES", label: "Fournitures administratives & scolaires" },
  { value: "PEDAGOGIE", label: "Manuels & Matériel pédagogique" },
  { value: "MAINTENANCE", label: "Entretien, Réparations & Hygiène" },
  { value: "SERVICES", label: "Assurances & Prestations externes" },
  { value: "AUTRE", label: "Autres charges d'exploitation" },
];

export default async function FinanceExpensesPage({
  params,
  searchParams,
}: {
  params: Promise<{ schoolId: string }>;
  searchParams: Promise<{ category?: string }>;
}) {
  const { schoolId } = await params;
  const sp = await searchParams;
  await requireSchoolAccess(schoolId, [
    "COMPTABLE",
    "SCHOOL_ADMIN",
    "DIRECTOR",
  ]);

  const categoryFilter = sp.category || "";

  const expenses = await prisma.expense.findMany({
    where: {
      schoolId,
      ...(categoryFilter ? { category: categoryFilter } : {}),
    },
    orderBy: { date: "desc" },
  });

  const totalExpense = expenses.reduce((s, e) => s + e.amount, 0);

  return (
    <div>
      <PageHeader
        title="Suivi des Charges & Dépenses"
        description="Enregistrement et contrôle des charges d'exploitation de l'établissement (salaires, loyers, énergie, fournitures)."
        breadcrumbs={schoolTrail(
          schoolId,
          { label: "Comptabilité", path: "/finance" },
          "Charges"
        )}
        actions={
          <Link
            href={`/s/${schoolId}/finance`}
            className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[#002b5b] transition"
          >
            ← Tableau de bord
          </Link>
        }
      />

      <ComptableNavTabs schoolId={schoolId} />

      <div className="grid gap-8 lg:grid-cols-[1.3fr_0.7fr]">
        <div className="space-y-4">
          {/* Barre de filtre par catégorie */}
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/s/${schoolId}/finance/expenses`}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
                categoryFilter === ""
                  ? "bg-[#002b5b] text-white"
                  : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
              }`}
            >
              Toutes les charges ({expenses.length})
            </Link>
            {CATEGORIES.slice(0, 5).map((cat) => (
              <Link
                key={cat.value}
                href={`/s/${schoolId}/finance/expenses?category=${cat.value}`}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
                  categoryFilter === cat.value
                    ? "bg-[#002b5b] text-white"
                    : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
                }`}
              >
                {cat.label.split("&")[0].trim()}
              </Link>
            ))}
          </div>

          <Card>
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-[#002b5b] text-sm">
                  Livre des Dépenses & Factures Fournisseurs
                </h3>
                <p className="text-xs text-[#4b6485]">
                  Total des charges listées :{" "}
                  <strong className="text-rose-700 font-black">
                    {formatMoney(totalExpense)}
                  </strong>
                </p>
              </div>
            </div>

            {expenses.length === 0 ? (
              <div className="p-8">
                <EmptyState message="Aucune charge enregistrée pour cette sélection." />
              </div>
            ) : (
              <div className="max-h-[480px] overflow-y-auto overflow-x-auto divide-y divide-slate-100">
                <Table>
                  <thead>
                    <tr>
                      <Th>Date</Th>
                      <Th>Intitulé / Pièce</Th>
                      <Th>Catégorie</Th>
                      <Th>Bénéficiaire / Prestataire</Th>
                      <Th>Paiement</Th>
                      <Th><div className="text-right">Montant</div></Th>
                    </tr>
                  </thead>
                  <tbody>
                    {expenses.map((exp) => (
                      <tr key={exp.id} className="hover:bg-slate-50/60 transition">
                        <Td className="text-xs text-slate-500 whitespace-nowrap">
                          {formatDate(exp.date)}
                        </Td>
                        <Td>
                          <div className="font-bold text-xs text-slate-900">
                            {exp.title}
                          </div>
                          {exp.reference && (
                            <div className="text-[11px] font-mono text-slate-400">
                              Réf: {exp.reference}
                            </div>
                          )}
                        </Td>
                        <Td>
                          <Badge tone="neutral">{exp.category}</Badge>
                        </Td>
                        <Td className="text-xs text-slate-700">
                          {exp.supplier || "—"}
                        </Td>
                        <Td className="text-xs font-mono uppercase text-slate-600">
                          {exp.paymentMethod}
                        </Td>
                        <Td className="text-right font-black text-rose-700 text-xs">
                          {formatMoney(exp.amount)}
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </div>
            )}
          </Card>
        </div>

        {/* Formulaire d'enregistrement d'une charge */}
        <Card className="p-6">
          <h3 className="font-bold text-[#002b5b] text-base mb-1">
            Enregistrer une Nouvelle Charge
          </h3>
          <p className="text-xs text-[#4b6485] mb-5">
            Saisissez les décaissements et factures de l'école avec justificatif.
          </p>

          <form
            action={async (formData: FormData) => {
              "use server";
              await recordExpenseAction(schoolId, formData);
            }}
            className="space-y-4"
          >
            <Field label="Libellé de la dépense *">
              <Input
                name="title"
                placeholder="Ex : Facture Lydec Électricité Janvier, Fournitures craies..."
                required
              />
            </Field>

            <Field label="Catégorie comptable *">
              <Select name="category" required>
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </Select>
            </Field>

            <div className="grid grid-cols-2 gap-4">
              <Field label="Montant TTC (MAD / €) *">
                <Input
                  name="amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  placeholder="3500"
                  required
                />
              </Field>

              <Field label="Mode de règlement *">
                <Select name="paymentMethod" required>
                  <option value="VIREMENT">Virement bancaire</option>
                  <option value="CHEQUE">Chèque bancaire</option>
                  <option value="ESPECES">Espèces (Petite caisse)</option>
                  <option value="CARTE">Carte bancaire</option>
                </Select>
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <Field label="Fournisseur / Prestataire">
                <Input name="supplier" placeholder="Ex : Librairie Moderne, Redal..." />
              </Field>
              <Field label="N° Facture / Pièce">
                <Input name="reference" placeholder="Ex : FACT-2026-081" />
              </Field>
            </div>

            <Field label="Date d'opération">
              <Input
                name="date"
                type="date"
                defaultValue={new Date().toISOString().slice(0, 10)}
              />
            </Field>

            <Field label="Note / Justification interne">
              <Input name="note" placeholder="Commentaires ou validation..." />
            </Field>

            <Button type="submit" variant="primary" className="w-full">
              Valider la Dépense
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
