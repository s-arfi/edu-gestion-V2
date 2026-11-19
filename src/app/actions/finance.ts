"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireSchoolAccess } from "@/lib/auth";
import { logAuditEvent } from "@/lib/audit";
import { notifyParentsOfStudent } from "@/lib/notifications";
import { formatMoney, fullName } from "@/lib/utils";

async function recalculateFeeStatus(studentFeeId: string) {
  const fee = await prisma.studentFee.findUnique({
    where: { id: studentFeeId },
    include: { payments: true },
  });
  if (!fee) return;

  // Only consider VALIDATED payments (exclude CANCELLED and AVOIR)
  const validPayments = fee.payments.filter((p) => p.status === "VALIDATED");
  const paid = validPayments.reduce((sum, p) => sum + p.amount, 0);

  let status: "PENDING" | "PARTIAL" | "PAID" | "OVERDUE" = "PENDING";
  if (paid <= 0) {
    status = fee.dueDate && fee.dueDate < new Date() ? "OVERDUE" : "PENDING";
  } else if (paid >= fee.amount) {
    status = "PAID";
  } else {
    status = fee.dueDate && fee.dueDate < new Date() ? "OVERDUE" : "PARTIAL";
  }

  await prisma.studentFee.update({
    where: { id: studentFeeId },
    data: { status },
  });
}

// 1. Enregistrement d'un encaissement avec référence officielle et reçu
export async function recordStudentPaymentAction(
  schoolId: string,
  formData: FormData
) {
  const { user, role } = await requireSchoolAccess(schoolId, [
    "COMPTABLE",
    "SCHOOL_ADMIN",
    "DIRECTOR",
  ]);

  const studentFeeId = String(formData.get("studentFeeId") || "");
  const amount = Number(formData.get("amount") || 0);
  const method = String(formData.get("method") || "cash");
  const note = String(formData.get("note") || "").trim();
  const bankReference = String(formData.get("bankReference") || "").trim();

  if (!studentFeeId || amount <= 0) {
    return { success: false, error: "Frais ou montant invalide" };
  }

  const fee = await prisma.studentFee.findUnique({
    where: { id: studentFeeId },
    include: {
      student: true,
      feeType: true,
      payments: true,
    },
  });

  if (!fee || fee.schoolId !== schoolId) {
    return { success: false, error: "Frais introuvable pour cet établissement" };
  }

  // Generate unique receipt reference (Ex: REC-2026-0042)
  const count = await prisma.payment.count({ where: { schoolId } });
  const year = new Date().getFullYear();
  const reference = `REC-${year}-${String(count + 1).padStart(4, "0")}`;

  const payment = await prisma.payment.create({
    data: {
      schoolId,
      studentFeeId,
      amount,
      method,
      note: bankReference ? `Réf bancaire: ${bankReference}. ${note}` : note,
      reference,
      status: "VALIDATED",
    },
  });

  await recalculateFeeStatus(studentFeeId);

  await logAuditEvent({
    schoolId,
    userId: user.id,
    userName: `${user.firstName} ${user.lastName}`,
    userRole: role,
    action: "RECORD_FEE_PAYMENT",
    resourceType: "PAYMENT",
    resourceId: payment.id,
    details: `Encaissement de ${formatMoney(amount)} (${method}) pour l'élève ${fullName(fee.student.firstName, fee.student.lastName)}. Réf: ${reference}`,
  });

  revalidatePath(`/s/${schoolId}/finance`);
  revalidatePath(`/s/${schoolId}/finance/payments`);
  revalidatePath(`/s/${schoolId}/finance/cash-register`);
  revalidatePath(`/s/${schoolId}/payments`);

  return { success: true, paymentId: payment.id, reference };
}

// 2. Annulation motivée / Émission d'un avoir (JAMAIS DE SUPPRESSION PHYSIQUE)
export async function cancelPaymentWithAvoirAction(
  schoolId: string,
  paymentId: string,
  formData: FormData
) {
  const { user, role } = await requireSchoolAccess(schoolId, [
    "COMPTABLE",
    "SCHOOL_ADMIN",
    "DIRECTOR",
  ]);

  const cancelReason = String(formData.get("cancelReason") || "").trim();
  if (!cancelReason || cancelReason.length < 5) {
    return {
      success: false,
      error: "Le motif d'annulation/avoir est obligatoire (minimum 5 caractères).",
    };
  }

  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    include: {
      studentFee: {
        include: { student: true },
      },
    },
  });

  if (!payment || payment.schoolId !== schoolId) {
    return { success: false, error: "Transaction introuvable" };
  }

  if (payment.status !== "VALIDATED") {
    return { success: false, error: "Cette transaction a déjà été annulée ou fait l'objet d'un avoir." };
  }

  // Interdiction de suppression: mise à jour du statut en AVOIR avec traçabilité complète
  await prisma.payment.update({
    where: { id: paymentId },
    data: {
      status: "AVOIR",
      cancelReason,
      cancelledAt: new Date(),
      cancelledBy: `${user.firstName} ${user.lastName} (${role})`,
    },
  });

  // Recalculate fee status without this payment
  await recalculateFeeStatus(payment.studentFeeId);

  await logAuditEvent({
    schoolId,
    userId: user.id,
    userName: `${user.firstName} ${user.lastName}`,
    userRole: role,
    action: "CANCEL_PAYMENT_AVOIR",
    resourceType: "PAYMENT",
    resourceId: payment.id,
    details: `Avoir/Annulation de l'encaissement réf ${payment.reference || payment.id} de ${formatMoney(payment.amount)}. Motif: ${cancelReason}`,
  });

  revalidatePath(`/s/${schoolId}/finance`);
  revalidatePath(`/s/${schoolId}/finance/payments`);
  revalidatePath(`/s/${schoolId}/finance/cash-register`);
  revalidatePath(`/s/${schoolId}/payments`);

  return { success: true };
}

// 3. Suivi des charges de l'école (Dépenses / Frais généraux)
export async function recordExpenseAction(
  schoolId: string,
  formData: FormData
) {
  const { user, role } = await requireSchoolAccess(schoolId, [
    "COMPTABLE",
    "SCHOOL_ADMIN",
    "DIRECTOR",
  ]);

  const title = String(formData.get("title") || "").trim();
  const category = String(formData.get("category") || "AUTRE").toUpperCase();
  const amount = Number(formData.get("amount") || 0);
  const paymentMethod = String(formData.get("paymentMethod") || "VIREMENT");
  const supplier = String(formData.get("supplier") || "").trim();
  const reference = String(formData.get("reference") || "").trim();
  const note = String(formData.get("note") || "").trim();
  const rawDate = String(formData.get("date") || "");
  const date = rawDate ? new Date(rawDate) : new Date();

  if (!title || amount <= 0) {
    return { success: false, error: "Titre ou montant invalide" };
  }

  const expense = await prisma.expense.create({
    data: {
      schoolId,
      title,
      category,
      amount,
      date,
      paymentMethod,
      supplier: supplier || null,
      reference: reference || null,
      note: note || null,
      createdById: user.id,
    },
  });

  await logAuditEvent({
    schoolId,
    userId: user.id,
    userName: `${user.firstName} ${user.lastName}`,
    userRole: role,
    action: "RECORD_EXPENSE",
    resourceType: "EXPENSE",
    resourceId: expense.id,
    details: `Enregistrement charge: ${title} (${category}) - ${formatMoney(amount)} (${paymentMethod})`,
  });

  revalidatePath(`/s/${schoolId}/finance`);
  revalidatePath(`/s/${schoolId}/finance/expenses`);
  revalidatePath(`/s/${schoolId}/finance/cash-register`);
  revalidatePath(`/s/${schoolId}/director/finance`);

  return { success: true, expenseId: expense.id };
}

// 4. Relance d'impayé vers l'espace Parent
export async function sendFeeReminderNotificationAction(
  schoolId: string,
  studentFeeId: string
) {
  const { user, role } = await requireSchoolAccess(schoolId, [
    "COMPTABLE",
    "SCHOOL_ADMIN",
    "DIRECTOR",
  ]);

  const fee = await prisma.studentFee.findUnique({
    where: { id: studentFeeId },
    include: {
      student: true,
      feeType: true,
      payments: { where: { status: "VALIDATED" } },
    },
  });

  if (!fee || fee.schoolId !== schoolId) {
    return { success: false, error: "Frais introuvable" };
  }

  const totalPaid = fee.payments.reduce((s, p) => s + p.amount, 0);
  const remaining = Math.max(0, fee.amount - totalPaid);

  if (remaining <= 0) {
    return { success: false, error: "Ce montant est déjà soldé" };
  }

  const title = `Rappel de règlement : ${fee.feeType.name}`;
  const message = `Bonjour, sauf erreur de notre part, le règlement des frais de scolarité (${fee.feeType.name}) pour l'élève ${fullName(fee.student.firstName, fee.student.lastName)} présente un solde restant de ${formatMoney(remaining)}. Nous vous prions de bien vouloir régulariser auprès du service comptabilité.`;

  await notifyParentsOfStudent({
    schoolId,
    studentId: fee.studentId,
    title,
    message,
  });

  await logAuditEvent({
    schoolId,
    userId: user.id,
    userName: `${user.firstName} ${user.lastName}`,
    userRole: role,
    action: "SEND_FEE_REMINDER",
    resourceType: "STUDENT_FEE",
    resourceId: studentFeeId,
    details: `Relance parent envoyée pour ${fullName(fee.student.firstName, fee.student.lastName)} - Reste dû: ${formatMoney(remaining)}`,
  });

  revalidatePath(`/s/${schoolId}/finance/reminders`);
  revalidatePath(`/s/${schoolId}/finance/payments`);

  return { success: true };
}
