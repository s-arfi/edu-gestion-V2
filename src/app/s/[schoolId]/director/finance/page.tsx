import Link from "next/link";
import { requireSchoolAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Card, PageHeader } from "@/components/ui";
import { schoolTrail } from "@/components/breadcrumbs";
import { DirectorDiscountReviewClient } from "@/components/director-discount-review-client";
import { formatMoney, fullName } from "@/lib/utils";

export default async function DirectorFinancePage({
  params,
}: {
  params: Promise<{ schoolId: string }>;
}) {
  const { schoolId } = await params;
  await requireSchoolAccess(schoolId, ["DIRECTOR", "SCHOOL_ADMIN"]);

  const [fees, expenses, discountRequests] = await Promise.all([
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
    prisma.discountRequest.findMany({
      where: { schoolId },
      include: {
        student: {
          include: {
            enrollments: {
              include: { class: true },
              take: 1,
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const totalInvoiced = fees.reduce((sum, f) => sum + f.amount, 0);
  const totalCollected = fees.reduce(
    (sum, f) => sum + f.payments.reduce((pSum, p) => pSum + p.amount, 0),
    0
  );
  const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);
  const netOperatingMargin = totalCollected - totalExpenses;
  const totalRemaining = Math.max(0, totalInvoiced - totalCollected);
  const recoveryRate =
    totalInvoiced > 0 ? Math.round((totalCollected / totalInvoiced) * 100) : 0;

  const formattedDiscounts = discountRequests.map((d) => ({
    id: d.id,
    studentName: fullName(d.student.firstName, d.student.lastName),
    studentMatricule: d.student.matricule || "",
    className: d.student.enrollments[0]?.class?.name || "Sans classe",
    amount: d.amount,
    reason: d.reason,
    status: d.status,
    requestedBy: d.requestedBy,
    reviewedBy: d.reviewedBy,
    reviewedAt: d.reviewedAt ? d.reviewedAt.toISOString() : null,
    reviewNote: d.reviewNote,
    createdAt: d.createdAt.toISOString(),
  }));

  return (
    <div>
      <PageHeader
        title="Supervision Financière & Arbitrage des Bourses"
        description="Vue consolidée en lecture seule des équilibres financiers et validation statutaire des remises exceptionnelles."
        breadcrumbs={schoolTrail(
          schoolId,
          { label: "Direction", path: "/director" },
          "Supervision financière"
        )}
        actions={
          <Link
            href={`/s/${schoolId}/audit`}
            className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[#002b5b] transition"
          >
            Consulter les Audit Logs →
          </Link>
        }
      />

      {/* Synthèse financière consolidée en lecture seule */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Total Encaissé (Recettes)</div>
          <div className="mt-1 text-2xl font-black text-emerald-700">
            {formatMoney(totalCollected)}
          </div>
          <div className="mt-1 text-[11px] text-emerald-600 font-semibold">
            {recoveryRate}% de recouvrement
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Charges d'Exploitation</div>
          <div className="mt-1 text-2xl font-black text-rose-700">
            {formatMoney(totalExpenses)}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            Salaires, loyers & achats
          </div>
        </div>

        <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 shadow-xs">
          <div className="text-xs font-medium text-[#002b5b]">Marge d'Exploitation Nette</div>
          <div
            className={`mt-1 text-2xl font-black ${
              netOperatingMargin >= 0 ? "text-[#002b5b]" : "text-rose-700"
            }`}
          >
            {formatMoney(netOperatingMargin)}
          </div>
          <div className="mt-1 text-[11px] text-[#4b6485]">
            Solde net d'exercice
          </div>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 shadow-xs">
          <div className="text-xs font-medium text-amber-800">Reste à Recouvrer</div>
          <div className="mt-1 text-2xl font-black text-amber-900">
            {formatMoney(totalRemaining)}
          </div>
          <div className="mt-1 text-[11px] text-amber-700">
            Créances familles en attente
          </div>
        </div>
      </div>

      {/* Panneau de validation obligatoire des remises / bourses */}
      <DirectorDiscountReviewClient
        schoolId={schoolId}
        discounts={formattedDiscounts}
      />
    </div>
  );
}
