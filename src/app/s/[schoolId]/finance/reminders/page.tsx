import Link from "next/link";
import { requireSchoolAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/ui";
import { schoolTrail } from "@/components/breadcrumbs";
import { ComptableNavTabs } from "@/components/comptable-nav-tabs";
import { ComptableRemindersClient } from "@/components/comptable-reminders-client";
import { fullName } from "@/lib/utils";

export default async function FinanceRemindersPage({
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

  const unpaidFees = await prisma.studentFee.findMany({
    where: {
      schoolId,
      status: { in: ["PENDING", "PARTIAL", "OVERDUE"] },
    },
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
    orderBy: [
      { status: "desc" },
      { dueDate: "asc" },
      { student: { lastName: "asc" } },
    ],
  });

  const formatted = unpaidFees.map((f) => {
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
      dueDate: f.dueDate ? f.dueDate.toISOString() : null,
      status: f.status,
    };
  });

  return (
    <div>
      <PageHeader
        title="Relances d'Impayés Scolaires"
        description="Identification des soldes restants et notification ciblée en un clic vers les comptes Parents."
        breadcrumbs={schoolTrail(
          schoolId,
          { label: "Comptabilité", path: "/finance" },
          "Relances impayés"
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

      <ComptableRemindersClient schoolId={schoolId} fees={formatted} />
    </div>
  );
}
