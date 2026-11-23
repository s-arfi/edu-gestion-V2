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
import { ComptableNavTabs } from "@/components/comptable-nav-tabs";
import { formatDate, formatMoney, fullName } from "@/lib/utils";

export default async function FinanceDashboardPage({
  params,
}: {
  params: Promise<{ schoolId: string }>;
}) {
  const { schoolId } = await params;
  await requireSchoolAccess(schoolId, ["COMPTABLE", "SCHOOL_ADMIN", "DIRECTOR"]);

  const [fees, expenses, recentPayments, overdueFees] = await Promise.all([
    prisma.studentFee.findMany({
      where: { schoolId },
      include: {
        payments: { where: { status: "VALIDATED" } },
      },
    }),
    prisma.expense.findMany({
      where: { schoolId },
      orderBy: { date: "desc" },
    }),
    prisma.payment.findMany({
      where: { schoolId },
      include: {
        studentFee: {
          include: { student: true, feeType: true },
        },
      },
      orderBy: { paidAt: "desc" },
      take: 8,
    }),
    prisma.studentFee.findMany({
      where: {
        schoolId,
        status: { in: ["OVERDUE", "PENDING"] },
      },
      include: {
        student: true,
        feeType: true,
        payments: { where: { status: "VALIDATED" } },
      },
      take: 5,
      orderBy: { dueDate: "asc" },
    }),
  ]);

  const totalInvoiced = fees.reduce((sum, f) => sum + f.amount, 0);
  const totalCollected = fees.reduce(
    (sum, f) => sum + f.payments.reduce((pSum, p) => pSum + p.amount, 0),
    0
  );
  const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);
  const netTreasury = totalCollected - totalExpenses;
  const totalUnpaid = Math.max(0, totalInvoiced - totalCollected);
  const recoveryRate =
    totalInvoiced > 0 ? Math.round((totalCollected / totalInvoiced) * 100) : 0;

  // Today cash movements
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const todayCashPayments = recentPayments.filter(
    (p) =>
      p.status === "VALIDATED" &&
      p.method.toLowerCase() === "cash" &&
      new Date(p.paidAt) >= startOfToday
  );
  const todayCashTotal = todayCashPayments.reduce((s, p) => s + p.amount, 0);

  return (
    <div>
      <PageHeader
        title="Espace Comptabilité & Trésorerie"
        description="Gestion opérationnelle des encaissements scolaires, charges d'exploitation et journal de caisse."
        breadcrumbs={schoolTrail(schoolId, {
          label: "Comptabilité",
          path: "/finance",
        })}
        actions={
          <div className="flex items-center gap-2">
            <Link
              href={`/s/${schoolId}/finance/payments`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-[#002b5b] text-white hover:bg-[#001f42] transition shadow-xs"
            >
              <span>+ Nouvel Encaissement</span>
            </Link>
            <Link
              href={`/s/${schoolId}/finance/expenses`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 transition"
            >
              <span>+ Enregistrer une Charge</span>
            </Link>
          </div>
        }
      />

      {/* Navigation Défilante Onglets Comptabilité */}
      <ComptableNavTabs schoolId={schoolId} />

      {/* KPI Cards Financiers */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Recettes Encaissées</div>
          <div className="mt-1 text-2xl font-black text-emerald-700">
            {formatMoney(totalCollected)}
          </div>
          <div className="mt-1 text-[11px] text-emerald-600 font-semibold">
            Taux de recouvrement : {recoveryRate}%
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Charges de l'École</div>
          <div className="mt-1 text-2xl font-black text-rose-700">
            {formatMoney(totalExpenses)}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            {expenses.length} dépenses enregistrées
          </div>
        </div>

        <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 shadow-xs">
          <div className="text-xs font-medium text-[#002b5b]">Solde Net de Trésorerie</div>
          <div
            className={`mt-1 text-2xl font-black ${
              netTreasury >= 0 ? "text-[#002b5b]" : "text-rose-700"
            }`}
          >
            {formatMoney(netTreasury)}
          </div>
          <div className="mt-1 text-[11px] text-[#4b6485]">
            Encaissements - Dépenses
          </div>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 shadow-xs">
          <div className="text-xs font-medium text-amber-800">Caisse Espèces du Jour</div>
          <div className="mt-1 text-2xl font-black text-amber-900">
            {formatMoney(todayCashTotal)}
          </div>
          <div className="mt-1 text-[11px] text-amber-700">
            {todayCashPayments.length} règlement(s) aujourd'hui
          </div>
        </div>
      </div>

      {/* Raccourcis Modules Comptables */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        <Link
          href={`/s/${schoolId}/finance/payments`}
          className="p-3.5 rounded-xl border border-slate-200 bg-white hover:border-[#002b5b] transition shadow-xs flex items-center gap-3"
        >
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold text-xs uppercase">
            REC
          </div>
          <div>
            <div className="text-xs font-bold text-[#002b5b]">Encaissements & Reçus</div>
            <div className="text-[11px] text-slate-400">Paiements & Reçus certifiés</div>
          </div>
        </Link>

        <Link
          href={`/s/${schoolId}/finance/expenses`}
          className="p-3.5 rounded-xl border border-slate-200 bg-white hover:border-[#002b5b] transition shadow-xs flex items-center gap-3"
        >
          <div className="w-10 h-10 rounded-lg bg-rose-50 text-rose-700 flex items-center justify-center font-bold text-xs uppercase">
            DEP
          </div>
          <div>
            <div className="text-xs font-bold text-[#002b5b]">Charges de l'École</div>
            <div className="text-[11px] text-slate-400">Salaires, loyer, énergie...</div>
          </div>
        </Link>

        <Link
          href={`/s/${schoolId}/finance/cash-register`}
          className="p-3.5 rounded-xl border border-slate-200 bg-white hover:border-[#002b5b] transition shadow-xs flex items-center gap-3"
        >
          <div className="w-10 h-10 rounded-lg bg-sky-50 text-sky-700 flex items-center justify-center font-bold text-xs uppercase">
            CAI
          </div>
          <div>
            <div className="text-xs font-bold text-[#002b5b]">Journal de Caisse</div>
            <div className="text-[11px] text-slate-400">Contrôle physique espèces</div>
          </div>
        </Link>

        <Link
          href={`/s/${schoolId}/finance/reminders`}
          className="p-3.5 rounded-xl border border-slate-200 bg-white hover:border-[#002b5b] transition shadow-xs flex items-center gap-3"
        >
          <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center font-bold text-xs uppercase">
            REL
          </div>
          <div>
            <div className="text-xs font-bold text-[#002b5b]">Relances Impayés</div>
            <div className="text-[11px] text-slate-400">Notifications aux Parents</div>
          </div>
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.3fr_0.7fr]">
        {/* Dernières transactions validées / Avoirs */}
        <Card>
          <div className="p-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-[#002b5b] text-sm">
                Dernières Transactions Validées
              </h3>
              <p className="text-xs text-[#4b6485]">
                Historique inaltérable avec références officielles.
              </p>
            </div>
            <Link
              href={`/s/${schoolId}/finance/payments`}
              className="text-xs font-bold text-[#002b5b] hover:underline"
            >
              Voir tout →
            </Link>
          </div>

          {recentPayments.length === 0 ? (
            <div className="p-6">
              <EmptyState message="Aucun encaissement récent." />
            </div>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Réf. Reçu</Th>
                  <Th>Date</Th>
                  <Th>Élève</Th>
                  <Th>Frais</Th>
                  <Th>Mode</Th>
                  <Th>Montant</Th>
                  <Th>Statut</Th>
                </tr>
              </thead>
              <tbody>
                {recentPayments.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/60 transition">
                    <Td className="font-mono text-xs font-bold text-[#002b5b]">
                      {p.reference || "REC-2026-0001"}
                    </Td>
                    <Td className="text-xs text-slate-500 whitespace-nowrap">
                      {formatDate(p.paidAt)}
                    </Td>
                    <Td className="font-bold text-slate-800 text-xs">
                      {fullName(p.studentFee.student.firstName, p.studentFee.student.lastName)}
                    </Td>
                    <Td className="text-xs text-slate-600">
                      {p.studentFee.feeType.name}
                    </Td>
                    <Td className="text-xs uppercase font-semibold text-slate-600">
                      {p.method}
                    </Td>
                    <Td
                      className={`font-black text-xs ${
                        p.status === "AVOIR"
                          ? "text-rose-500 line-through"
                          : "text-emerald-700"
                      }`}
                    >
                      {formatMoney(p.amount)}
                    </Td>
                    <Td>
                      {p.status === "AVOIR" ? (
                        <Badge tone="danger">Avoir</Badge>
                      ) : (
                        <Badge tone="success">Validé</Badge>
                      )}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>

        {/* Impayés prioritaires à relancer */}
        <Card>
          <div className="p-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-[#002b5b] text-sm">
                Impayés Prioritaires
              </h3>
              <p className="text-xs text-[#4b6485]">
                {overdueFees.length} dossiers nécessitant une relance.
              </p>
            </div>
            <Link
              href={`/s/${schoolId}/finance/reminders`}
              className="text-xs font-bold text-rose-600 hover:underline"
            >
              Relancer →
            </Link>
          </div>

          <div className="p-4 space-y-3">
            {overdueFees.length === 0 ? (
              <div className="text-center text-xs text-slate-400 py-4">
                Aucun impayé prioritaire.
              </div>
            ) : (
              overdueFees.map((fee) => {
                const paid = fee.payments.reduce((s, p) => s + p.amount, 0);
                const remaining = Math.max(0, fee.amount - paid);

                return (
                  <div
                    key={fee.id}
                    className="p-3 rounded-lg border border-slate-100 bg-slate-50/70 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-bold text-xs text-[#002b5b]">
                        {fullName(fee.student.firstName, fee.student.lastName)}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {fee.feeType.name} · Échéance {fee.dueDate ? formatDate(fee.dueDate) : "—"}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-black text-xs text-rose-600">
                        {formatMoney(remaining)}
                      </div>
                      <span className="text-[10px] text-rose-500 font-bold uppercase">
                        {fee.status === "OVERDUE" ? "En retard" : "En attente"}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
