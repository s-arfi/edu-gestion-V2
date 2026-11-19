import { requireSchoolAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  Badge,
  EmptyState,
  PageHeader,
  Table,
  Td,
  Th,
} from "@/components/ui";
import { formatDate, formatMoney, fullName } from "@/lib/utils";

export default async function ParentPaymentsPage({
  params,
}: {
  params: Promise<{ schoolId: string }>;
}) {
  const { schoolId } = await params;
  const { user } = await requireSchoolAccess(schoolId, ["PARENT", "SCHOOL_ADMIN"]);

  const parent = await prisma.parent.findFirst({
    where: { schoolId, userId: user.id },
    include: { children: true },
  });
  const studentIds = parent?.children.map((c) => c.studentId) || [];

  const fees = await prisma.studentFee.findMany({
    where: { schoolId, studentId: { in: studentIds } },
    include: {
      student: true,
      feeType: true,
      payments: { orderBy: { paidAt: "desc" } },
    },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Frais et paiements"
        description="Suivi de la facturation et historique des règlements pour vos enfants."
      />
      {fees.length === 0 ? (
        <EmptyState message="Aucun frais de scolarité enregistré pour vos enfants." />
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Élève</Th>
              <Th>Intitulé du frais</Th>
              <Th>Montant total</Th>
              <Th>Montant réglé</Th>
              <Th>Échéance</Th>
              <Th>Statut</Th>
            </tr>
          </thead>
          <tbody>
            {fees.map((f) => {
              const paid = f.payments.reduce((s, p) => s + p.amount, 0);
              return (
                <tr key={f.id} className="hover:bg-slate-50/60 transition">
                  <Td className="font-bold text-[#002b5b] text-sm">
                    {fullName(f.student.firstName, f.student.lastName)}
                  </Td>
                  <Td className="text-xs font-semibold text-[#4b6485]">{f.feeType.name}</Td>
                  <Td className="text-xs font-bold text-[#002b5b]">{formatMoney(f.amount)}</Td>
                  <Td className="text-xs font-semibold text-emerald-700">{formatMoney(paid)}</Td>
                  <Td className="text-xs text-[#4b6485]">{formatDate(f.dueDate)}</Td>
                  <Td>
                    <Badge
                      tone={
                        f.status === "PAID"
                          ? "success"
                          : f.status === "OVERDUE"
                            ? "danger"
                            : "warning"
                      }
                    >
                      {f.status === "PAID" ? "Payé" : f.status === "OVERDUE" ? "En retard" : "En attente"}
                    </Badge>
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      )}
    </div>
  );
}
