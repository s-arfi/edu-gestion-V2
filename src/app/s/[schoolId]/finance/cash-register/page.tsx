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

export default async function CashRegisterPage({
  params,
  searchParams,
}: {
  params: Promise<{ schoolId: string }>;
  searchParams: Promise<{ date?: string }>;
}) {
  const { schoolId } = await params;
  const sp = await searchParams;
  await requireSchoolAccess(schoolId, [
    "COMPTABLE",
    "SCHOOL_ADMIN",
    "DIRECTOR",
  ]);

  const targetDateStr = sp.date || new Date().toISOString().slice(0, 10);
  const targetDateStart = new Date(targetDateStr);
  targetDateStart.setHours(0, 0, 0, 0);

  const targetDateEnd = new Date(targetDateStr);
  targetDateEnd.setHours(23, 59, 59, 999);

  // 1. Fetch cash entries (validated cash payments)
  const cashPayments = await prisma.payment.findMany({
    where: {
      schoolId,
      method: "cash",
      paidAt: {
        gte: targetDateStart,
        lte: targetDateEnd,
      },
    },
    include: {
      studentFee: {
        include: { student: true, feeType: true },
      },
    },
    orderBy: { paidAt: "asc" },
  });

  // 2. Fetch cash expenses (petty cash expenses)
  const cashExpenses = await prisma.expense.findMany({
    where: {
      schoolId,
      paymentMethod: "ESPECES",
      date: {
        gte: targetDateStart,
        lte: targetDateEnd,
      },
    },
    orderBy: { date: "asc" },
  });

  const totalCashIn = cashPayments
    .filter((p) => p.status === "VALIDATED")
    .reduce((s, p) => s + p.amount, 0);

  const totalCashAvoirs = cashPayments
    .filter((p) => p.status === "AVOIR")
    .reduce((s, p) => s + p.amount, 0);

  const totalCashOut = cashExpenses.reduce((s, e) => s + e.amount, 0);
  const netDailyCash = totalCashIn - totalCashOut;

  return (
    <div>
      <PageHeader
        title="Journal Quotidien de Caisse"
        description="Contrôle physique des flux d'espèces : encaissements guichet, décaissements petite caisse et solde journalier."
        breadcrumbs={schoolTrail(
          schoolId,
          { label: "Comptabilité", path: "/finance" },
          "Journal de caisse"
        )}
        actions={
          <div className="flex items-center gap-2">
            <Link
              href={`/s/${schoolId}/finance/payments`}
              className="px-3.5 py-2 text-xs font-bold rounded-lg bg-[#002b5b] text-white hover:bg-[#001f42] transition"
            >
              + Nouvel Encaissement
            </Link>
          </div>
        }
      />

      <ComptableNavTabs schoolId={schoolId} />

      {/* Sélecteur de date du journal */}
      <div className="mb-6 rounded-xl border border-slate-200 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div>
            <div className="text-xs font-bold text-[#002b5b]">
              Journal de caisse du : {formatDate(targetDateStart)}
            </div>
            <div className="text-[11px] text-[#4b6485]">
              Arrêté journalier des mouvements d'espèces
            </div>
          </div>
        </div>

        <form method="get" className="flex items-center gap-2">
          <input
            type="date"
            name="date"
            defaultValue={targetDateStr}
            className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-slate-300 focus:border-[#002b5b] outline-hidden"
          />
          <button
            type="submit"
            className="px-3 py-1.5 text-xs font-bold rounded-lg bg-[#002b5b] text-white hover:bg-[#001f42]"
          >
            Afficher
          </button>
        </form>
      </div>

      {/* KPI Solde de caisse du jour */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
          <div className="text-xs font-medium text-emerald-800">
            Total Entrées Espèces
          </div>
          <div className="mt-1 text-2xl font-black text-emerald-700">
            +{formatMoney(totalCashIn)}
          </div>
          <div className="mt-1 text-[11px] text-emerald-600">
            {cashPayments.filter((p) => p.status === "VALIDATED").length} encaissement(s) guichet
          </div>
        </div>

        <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-4">
          <div className="text-xs font-medium text-rose-800">
            Total Sorties Petite Caisse
          </div>
          <div className="mt-1 text-2xl font-black text-rose-700">
            -{formatMoney(totalCashOut)}
          </div>
          <div className="mt-1 text-[11px] text-rose-600">
            {cashExpenses.length} décaissement(s) direct(s)
          </div>
        </div>

        <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4">
          <div className="text-xs font-medium text-[#002b5b]">
            Variation Nette du Jour
          </div>
          <div
            className={`mt-1 text-2xl font-black ${
              netDailyCash >= 0 ? "text-[#002b5b]" : "text-rose-700"
            }`}
          >
            {formatMoney(netDailyCash)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Solde théorique à clôturer
          </div>
        </div>
      </div>

      {/* Tableau détaillé des flux du jour */}
      <Card>
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="font-bold text-[#002b5b] text-sm">
            Mouvements d'Espèces du {formatDate(targetDateStart)}
          </h3>
          <span className="text-xs text-slate-500">
            {cashPayments.length + cashExpenses.length} écriture(s)
          </span>
        </div>

        {cashPayments.length === 0 && cashExpenses.length === 0 ? (
          <div className="p-8">
            <EmptyState message="Aucun mouvement d'espèces enregistré à cette date." />
          </div>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Heure</Th>
                <Th>Type d'opération</Th>
                <Th>Réf. / Pièce</Th>
                <Th>Libellé / Tiers</Th>
                <Th><div className="text-right">Entrée (+)</div></Th>
                <Th><div className="text-right">Sortie (-)</div></Th>
                <Th>Statut</Th>
              </tr>
            </thead>
            <tbody>
              {cashPayments.map((p) => {
                const isAvoir = p.status === "AVOIR";
                return (
                  <tr key={p.id} className="hover:bg-slate-50/60 transition">
                    <Td className="text-xs font-mono text-slate-500">
                      {new Date(p.paidAt).toLocaleTimeString("fr-FR", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </Td>
                    <Td>
                      <Badge tone={isAvoir ? "danger" : "success"}>
                        {isAvoir ? "Avoir Caisse" : "Encaissement Frais"}
                      </Badge>
                    </Td>
                    <Td className="font-mono text-xs font-bold text-[#002b5b]">
                      {p.reference}
                    </Td>
                    <Td>
                      <div className="font-bold text-xs text-slate-900">
                        {fullName(p.studentFee.student.firstName, p.studentFee.student.lastName)}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {p.studentFee.feeType.name}
                      </div>
                    </Td>
                    <Td className="text-right font-black text-emerald-700 text-xs">
                      {!isAvoir ? `+${formatMoney(p.amount)}` : "—"}
                    </Td>
                    <Td className="text-right font-black text-rose-600 text-xs">
                      {isAvoir ? `-${formatMoney(p.amount)}` : "—"}
                    </Td>
                    <Td>
                      {isAvoir ? (
                        <span className="text-[10px] text-rose-600 font-bold uppercase">
                          Annulé
                        </span>
                      ) : (
                        <span className="text-[10px] text-emerald-700 font-bold uppercase">
                          Validé
                        </span>
                      )}
                    </Td>
                  </tr>
                );
              })}

              {cashExpenses.map((e) => (
                <tr key={e.id} className="hover:bg-slate-50/60 transition bg-rose-50/20">
                  <Td className="text-xs font-mono text-slate-500">
                    {new Date(e.date).toLocaleTimeString("fr-FR", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </Td>
                  <Td>
                    <Badge tone="warning">Petite Caisse</Badge>
                  </Td>
                  <Td className="font-mono text-xs text-slate-600">
                    {e.reference || "DECAISSE"}
                  </Td>
                  <Td>
                    <div className="font-bold text-xs text-slate-900">
                      {e.title}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {e.supplier || "Dépense directe"}
                    </div>
                  </Td>
                  <Td className="text-right text-xs text-slate-300">—</Td>
                  <Td className="text-right font-black text-rose-700 text-xs">
                    -{formatMoney(e.amount)}
                  </Td>
                  <Td>
                    <span className="text-[10px] text-slate-600 font-bold uppercase">
                      Payé
                    </span>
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
