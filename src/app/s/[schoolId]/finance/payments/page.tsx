import Link from "next/link";
import { requireSchoolAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/ui";
import { schoolTrail } from "@/components/breadcrumbs";
import { ComptableNavTabs } from "@/components/comptable-nav-tabs";
import { ComptablePaymentsClient } from "@/components/comptable-payments-client";
import { fullName } from "@/lib/utils";

export default async function FinancePaymentsPage({
  params,
}: {
  params: Promise<{ schoolId: string }>;
}) {
  const { schoolId } = await params;
  const { school } = await requireSchoolAccess(schoolId, [
    "COMPTABLE",
    "SCHOOL_ADMIN",
    "DIRECTOR",
  ]);

  const [fees, payments, currentYear] = await Promise.all([
    prisma.studentFee.findMany({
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
        feeType: true,
        payments: { where: { status: "VALIDATED" } },
      },
      orderBy: [{ student: { lastName: "asc" } }, { dueDate: "asc" }],
    }),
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
    prisma.academicYear.findFirst({
      where: { schoolId, isCurrent: true },
    }),
  ]);

  const formattedFees = fees.map((f) => {
    const paid = f.payments.reduce((s, p) => s + p.amount, 0);
    const remaining = Math.max(0, f.amount - paid);
    return {
      id: f.id,
      studentId: f.studentId,
      studentName: fullName(f.student.firstName, f.student.lastName),
      studentMatricule: f.student.matricule || "",
      className: f.student.enrollments[0]?.class?.name || "Sans classe",
      feeName: f.feeType.name,
      amount: f.amount,
      paidAmount: paid,
      remainingAmount: remaining,
      status: f.status,
    };
  });

  const formattedPayments = payments.map((p) => ({
    id: p.id,
    reference: p.reference || "REC-2026-0001",
    amount: p.amount,
    method: p.method,
    paidAt: p.paidAt.toISOString(),
    note: p.note,
    status: p.status,
    cancelReason: p.cancelReason,
    cancelledBy: p.cancelledBy,
    studentName: fullName(p.studentFee.student.firstName, p.studentFee.student.lastName),
    studentMatricule: p.studentFee.student.matricule || "",
    className: p.studentFee.student.enrollments[0]?.class?.name || "—",
    feeName: p.studentFee.feeType.name,
  }));

  return (
    <div>
      <PageHeader
        title="Encaissements & Reçus Officiels"
        description="Enregistrement des paiements des familles (espèces, chèques, virements), émission immédiate de reçus certifiés et gestion des avoirs."
        breadcrumbs={schoolTrail(
          schoolId,
          { label: "Comptabilité", path: "/finance" },
          "Encaissements"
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

      <ComptablePaymentsClient
        schoolId={schoolId}
        schoolName={school.name}
        fees={formattedFees}
        payments={formattedPayments}
      />
    </div>
  );
}
