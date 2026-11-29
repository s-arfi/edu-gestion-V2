"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireSchoolAccess } from "@/lib/auth";
import { logAuditEvent } from "@/lib/audit";
import { notifyParentsOfStudent } from "@/lib/notifications";
import { onGradesPublished } from "@/lib/comms/automation";
import { formatMoney, fullName } from "@/lib/utils";

// 1. Signature électronique officielle d'un bulletin par la Direction
export async function signReportCardAction(
  schoolId: string,
  reportCardId: string,
  directorSignature?: string
) {
  const { user, role } = await requireSchoolAccess(schoolId, [
    "DIRECTOR",
    "SCHOOL_ADMIN",
  ]);

  const card = await prisma.reportCard.findUnique({
    where: { id: reportCardId },
    include: {
      student: true,
      term: true,
    },
  });

  if (!card || card.schoolId !== schoolId) {
    return { success: false, error: "Bulletin introuvable" };
  }

  const sigName = directorSignature || `${user.firstName} ${user.lastName}`;
  const now = new Date();

  await prisma.reportCard.update({
    where: { id: reportCardId },
    data: {
      signedByDirector: true,
      signedAt: now,
      directorSignature: `Direction Générale - Certifié par ${sigName} le ${now.toLocaleDateString("fr-FR")}`,
      published: true,
      publishedAt: card.published ? card.publishedAt : now,
    },
  });

  await logAuditEvent({
    schoolId,
    userId: user.id,
    userName: `${user.firstName} ${user.lastName}`,
    userRole: role,
    action: "SIGN_REPORT_CARD",
    resourceType: "REPORT_CARD",
    resourceId: reportCardId,
    details: `Visa et signature électronique du bulletin (${card.term.name}) de l'élève ${fullName(card.student.firstName, card.student.lastName)}.`,
  });

  if (!card.published) {
    await onGradesPublished({
      schoolId,
      studentId: card.studentId,
      termName: card.term.name,
      resourceId: reportCardId,
    });
  }

  revalidatePath(`/s/${schoolId}/director/bulletins`);
  revalidatePath(`/s/${schoolId}/bulletins`);
  revalidatePath(`/s/${schoolId}/parent/bulletins`);
  revalidatePath(`/s/${schoolId}/student/bulletins`);

  return { success: true };
}

// 2. Signature électronique groupée pour toute une classe
export async function bulkSignClassBulletinsAction(
  schoolId: string,
  classId: string,
  termId: string
) {
  const { user, role } = await requireSchoolAccess(schoolId, [
    "DIRECTOR",
    "SCHOOL_ADMIN",
  ]);

  const targetClass = await prisma.class.findUnique({
    where: { id: classId },
    include: {
      enrollments: {
        include: { student: true },
      },
    },
  });

  if (!targetClass || targetClass.schoolId !== schoolId) {
    return { success: false, error: "Classe introuvable" };
  }

  const studentIds = targetClass.enrollments.map((e) => e.studentId);
  const now = new Date();
  const signatureText = `Direction Générale - Visa collectif par ${user.firstName} ${user.lastName} le ${now.toLocaleDateString("fr-FR")}`;

  const result = await prisma.reportCard.updateMany({
    where: {
      schoolId,
      studentId: { in: studentIds },
      termId,
      signedByDirector: false,
    },
    data: {
      signedByDirector: true,
      signedAt: now,
      directorSignature: signatureText,
      published: true,
      publishedAt: now,
    },
  });

  await logAuditEvent({
    schoolId,
    userId: user.id,
    userName: `${user.firstName} ${user.lastName}`,
    userRole: role,
    action: "BULK_SIGN_REPORT_CARDS",
    resourceType: "REPORT_CARD",
    resourceId: classId,
    details: `Signature groupée de ${result.count} bulletins pour la classe ${targetClass.name}.`,
  });

  const term = await prisma.term.findUnique({ where: { id: termId } });
  const signedCards = await prisma.reportCard.findMany({
    where: { schoolId, studentId: { in: studentIds }, termId },
    select: { id: true, studentId: true },
  });
  await Promise.all(
    signedCards.map((c) =>
      onGradesPublished({
        schoolId,
        studentId: c.studentId,
        termName: term?.name,
        resourceId: c.id,
      })
    )
  );

  revalidatePath(`/s/${schoolId}/director/bulletins`);
  revalidatePath(`/s/${schoolId}/bulletins`);
  revalidatePath(`/s/${schoolId}/parent/bulletins`);
  revalidatePath(`/s/${schoolId}/student/bulletins`);

  return { success: true, count: result.count };
}

// 2b. Signature électronique groupée par sélection d'identifiants (tout cocher ou sélection multiple)
export async function bulkSignSelectedReportCardsAction(
  schoolId: string,
  reportCardIds: string[]
) {
  const { user, role } = await requireSchoolAccess(schoolId, [
    "DIRECTOR",
    "SCHOOL_ADMIN",
  ]);

  if (!reportCardIds.length) {
    return { success: false, error: "Aucun bulletin sélectionné." };
  }

  const now = new Date();
  const signatureText = `Direction Générale - Visa électronique par ${user.firstName} ${user.lastName} le ${now.toLocaleDateString("fr-FR")}`;

  const result = await prisma.reportCard.updateMany({
    where: {
      schoolId,
      id: { in: reportCardIds },
      signedByDirector: false,
    },
    data: {
      signedByDirector: true,
      signedAt: now,
      directorSignature: signatureText,
      published: true,
      publishedAt: now,
    },
  });

  await logAuditEvent({
    schoolId,
    userId: user.id,
    userName: `${user.firstName} ${user.lastName}`,
    userRole: role,
    action: "BULK_SIGN_SELECTED_REPORT_CARDS",
    resourceType: "REPORT_CARD",
    resourceId: "MULTIPLE",
    details: `Signature groupée de ${result.count} bulletin(s) sélectionné(s).`,
  });

  const selectedCards = await prisma.reportCard.findMany({
    where: { schoolId, id: { in: reportCardIds } },
    include: { term: true },
  });
  await Promise.all(
    selectedCards.map((c) =>
      onGradesPublished({
        schoolId,
        studentId: c.studentId,
        termName: c.term.name,
        resourceId: c.id,
      })
    )
  );

  revalidatePath(`/s/${schoolId}/director/bulletins`);
  revalidatePath(`/s/${schoolId}/bulletins`);
  revalidatePath(`/s/${schoolId}/parent/bulletins`);
  revalidatePath(`/s/${schoolId}/student/bulletins`);

  return { success: true, count: result.count };
}

// 3. Soumission d'une demande de remise / bourse exceptionnelle (par comptable ou admin)
export async function createDiscountRequestAction(
  schoolId: string,
  formData: FormData
) {
  const { user, role } = await requireSchoolAccess(schoolId, [
    "COMPTABLE",
    "SCHOOL_ADMIN",
    "DIRECTOR",
  ]);

  const studentId = String(formData.get("studentId") || "");
  const studentFeeId = String(formData.get("studentFeeId") || "") || null;
  const amount = Number(formData.get("amount") || 0);
  const reason = String(formData.get("reason") || "").trim();

  if (!studentId || amount <= 0 || !reason) {
    return { success: false, error: "Informations incomplètes pour la demande de bourse/remise." };
  }

  const discount = await prisma.discountRequest.create({
    data: {
      schoolId,
      studentId,
      studentFeeId,
      amount,
      reason,
      status: "PENDING",
      requestedBy: `${user.firstName} ${user.lastName} (${role})`,
    },
  });

  await logAuditEvent({
    schoolId,
    userId: user.id,
    userName: `${user.firstName} ${user.lastName}`,
    userRole: role,
    action: "CREATE_DISCOUNT_REQUEST",
    resourceType: "DISCOUNT_REQUEST",
    resourceId: discount.id,
    details: `Demande de remise de ${formatMoney(amount)} soumise à la Direction. Motif: ${reason}`,
  });

  revalidatePath(`/s/${schoolId}/director/finance`);
  revalidatePath(`/s/${schoolId}/finance`);

  return { success: true };
}

// 4. Validation obligatoire par le Directeur des remises / bourses exceptionnelles
export async function reviewDiscountRequestAction(
  schoolId: string,
  requestId: string,
  decision: "APPROVED" | "REJECTED",
  reviewNote?: string
) {
  const { user, role } = await requireSchoolAccess(schoolId, [
    "DIRECTOR",
    "SCHOOL_ADMIN",
  ]);

  const request = await prisma.discountRequest.findUnique({
    where: { id: requestId },
    include: {
      student: true,
      studentFee: true,
    },
  });

  if (!request || request.schoolId !== schoolId) {
    return { success: false, error: "Demande introuvable" };
  }

  if (request.status !== "PENDING") {
    return { success: false, error: "Cette demande a déjà été traitée." };
  }

  const now = new Date();
  const reviewer = `${user.firstName} ${user.lastName} (${role})`;

  // If approved and attached to a studentFee, apply deduction to that fee
  if (decision === "APPROVED" && request.studentFee) {
    const currentFee = request.studentFee;
    const newAmount = Math.max(0, currentFee.amount - request.amount);

    await prisma.studentFee.update({
      where: { id: currentFee.id },
      data: {
        amount: newAmount,
        status: newAmount === 0 ? "PAID" : currentFee.status,
      },
    });

    // Notify parents
    await notifyParentsOfStudent({
      schoolId,
      studentId: request.studentId,
      title: "Accord de remise / bourse exceptionnelle",
      message: `La Direction de l'établissement a validé une remise exceptionnelle de ${formatMoney(request.amount)} en faveur de ${fullName(request.student.firstName, request.student.lastName)}.`,
    });
  }

  await prisma.discountRequest.update({
    where: { id: requestId },
    data: {
      status: decision,
      reviewedBy: reviewer,
      reviewedAt: now,
      reviewNote: reviewNote || (decision === "APPROVED" ? "Validé par la Direction" : "Refusé par la Direction"),
    },
  });

  await logAuditEvent({
    schoolId,
    userId: user.id,
    userName: `${user.firstName} ${user.lastName}`,
    userRole: role,
    action: decision === "APPROVED" ? "APPROVE_DISCOUNT_REQUEST" : "REJECT_DISCOUNT_REQUEST",
    resourceType: "DISCOUNT_REQUEST",
    resourceId: requestId,
    details: `${decision === "APPROVED" ? "Approbation" : "Rejet"} d'une remise de ${formatMoney(request.amount)} pour ${fullName(request.student.firstName, request.student.lastName)}.`,
  });

  revalidatePath(`/s/${schoolId}/director/finance`);
  revalidatePath(`/s/${schoolId}/finance`);
  revalidatePath(`/s/${schoolId}/payments`);

  return { success: true };
}
