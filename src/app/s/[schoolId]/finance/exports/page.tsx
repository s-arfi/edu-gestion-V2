import Link from "next/link";
import { requireSchoolAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/ui";
import { schoolTrail } from "@/components/breadcrumbs";
import { ComptableNavTabs } from "@/components/comptable-nav-tabs";
import { ComptableExportsClient } from "@/components/comptable-exports-client";
import { fullName } from "@/lib/utils";

export default async function FinanceExportsPage({
  params,
}: {
  params: Promise<{ schoolId: string }>;
}) {
  const { schoolId } = await params;
  await requireSchoolAccess(schoolId, [
    "COMPTABLE",
    "SCHOOL_ADMIN",
    "DIRECTOR",
  ]);

  const [payments, expenses] = await Promise.all([
    prisma.payment.findMany({
      where: { schoolId },
      include: {
        studentFee: {
          include: {
            student: {
              include: {
                enrollments: {
                  include: { class: true },
                  take: 1,
                },
              },
            },
            feeType: true,
          },
        },
      },
      orderBy: { paidAt: "desc" },
    }),
    prisma.expense.findMany({
      where: { schoolId },
      orderBy: { date: "desc" },
    }),
  ]);

  const formattedPayments = payments.map((p) => ({
    reference: p.reference || "REC-2026-0001",
    paidAt: p.paidAt.toISOString(),
    studentName: fullName(p.studentFee.student.firstName, p.studentFee.student.lastName),
    studentMatricule: p.studentFee.student.matricule || "",
    className: p.studentFee.student.enrollments[0]?.class?.name || "—",
    feeName: p.studentFee.feeType.name,
    method: p.method,
    amount: p.amount,
    status: p.status,
    note: p.note,
  }));

  const formattedExpenses = expenses.map((e) => ({
    date: e.date.toISOString(),
    title: e.title,
    category: e.category,
    supplier: e.supplier,
    reference: e.reference,
    paymentMethod: e.paymentMethod,
    amount: e.amount,
  }));

  return (
    <div>
      <PageHeader
        title="Exports Comptables & Fichiers Fiscaux"
        description="Génération des journaux de trésorerie et grand livre au format tabulaire CSV / Excel pour votre expert-comptable."
        breadcrumbs={schoolTrail(
          schoolId,
          { label: "Comptabilité", path: "/finance" },
          "Exports comptables"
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

      <ComptableExportsClient
        schoolId={schoolId}
        payments={formattedPayments}
        expenses={formattedExpenses}
      />
    </div>
  );
}
