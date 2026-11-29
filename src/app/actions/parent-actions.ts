"use server";

import { justifyAttendanceAction } from "@/app/actions/attendance";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireSchoolAccess } from "@/lib/auth";
import { logAuditEvent } from "@/lib/audit";
import { fullName } from "@/lib/utils";

/**
 * Création d'une demande de document administratif par un parent d'élève
 */
export async function createParentDocumentRequestAction(
  schoolId: string,
  formData: FormData
) {
  try {
    const { user, role } = await requireSchoolAccess(schoolId, [
      "PARENT",
      "SCHOOL_ADMIN",
    ]);

    const studentId = String(formData.get("studentId") || "").trim();
    const type = String(formData.get("type") || "CERTIFICAT_SCOLARITE").trim();
    const title = String(formData.get("title") || "").trim();
    const description = String(formData.get("description") || "").trim();
    const deliveryMethod = String(formData.get("deliveryMethod") || "NUMERIQUE").trim();

    if (!studentId) {
      return { success: false, error: "Veuillez sélectionner un enfant." };
    }
    if (!title) {
      return { success: false, error: "L'intitulé de la demande est obligatoire." };
    }

    // Si utilisateur parent, vérifier qu'il est bien rattaché à cet élève
    if (role === "PARENT") {
      const parentLink = await prisma.parentStudent.findFirst({
        where: {
          parent: { userId: user.id },
          studentId,
        },
      });
      if (!parentLink) {
        return {
          success: false,
          error: "Vous n'êtes pas autorisé à faire une demande pour cet élève.",
        };
      }
    }

    const student = await prisma.student.findUnique({
      where: { id: studentId },
      include: {
        enrollments: {
          include: { class: true },
          take: 1,
          orderBy: { createdAt: "desc" },
        },
      },
    });

    if (!student) {
      return { success: false, error: "Dossier élève introuvable." };
    }

    const fullDescription = description
      ? `${description} (Mode souhaité : ${deliveryMethod === "PAPIER" ? "Copie papier à l'accueil" : "Document numérique PDF"})`
      : `Mode souhaité : ${deliveryMethod === "PAPIER" ? "Copie papier à l'accueil" : "Document numérique PDF"}`;

    const request = await prisma.administrativeRequest.create({
      data: {
        schoolId,
        studentId,
        type,
        title,
        description: fullDescription,
        status: "EN_ATTENTE",
      },
    });

    // Journalisation Audit
    await logAuditEvent({
      schoolId,
      userId: user.id,
      userName: fullName(user.firstName, user.lastName),
      userRole: "PARENT",
      action: "PARENT_DOCUMENT_REQUEST",
      resourceType: "ADMIN_REQUEST",
      resourceId: request.id,
      details: `Demande de document pour ${student.firstName} ${student.lastName} : [${type}] ${title}`,
    });

    // Notification aux administrateurs & scolarité
    const admins = await prisma.membership.findMany({
      where: { schoolId, role: "SCHOOL_ADMIN" },
      select: { userId: true },
    });

    for (const adm of admins) {
      await prisma.notification.create({
        data: {
          schoolId,
          userId: adm.userId,
          type: "GENERAL",
          title: "Nouvelle demande de document scolaire",
          message: `${fullName(user.firstName, user.lastName)} (Parent) demande un document (${title}) pour ${student.firstName} ${student.lastName}.`,
          link: `/s/${schoolId}/requests`,
        },
      });
    }

    revalidatePath(`/s/${schoolId}/parent`);
    revalidatePath(`/s/${schoolId}/parent/documents`);
    return { success: true, requestId: request.id };
  } catch (err) {
    console.error("Erreur createParentDocumentRequestAction:", err);
    return {
      success: false,
      error: err instanceof Error ? err.message : "Erreur inattendue.",
    };
  }
}

/**
 * Justification d'une absence par un parent avec motif et pièce jointe optionnelle
 */
export async function parentJustifyAttendanceAction(
  schoolId: string,
  attendanceId: string,
  formData: FormData,
) {
  await requireSchoolAccess(schoolId, ["PARENT", "SCHOOL_ADMIN"]);
  return justifyAttendanceAction(schoolId, attendanceId, formData);
}

/**
 * Signalement préventif d'une absence future par le parent
 */
export async function parentDeclareFutureAbsenceAction(
  schoolId: string,
  formData: FormData
) {
  try {
    const { user, role } = await requireSchoolAccess(schoolId, [
      "PARENT",
      "SCHOOL_ADMIN",
    ]);

    const studentId = String(formData.get("studentId") || "").trim();
    const dateStr = String(formData.get("date") || "").trim();
    const reasonType = String(formData.get("reasonType") || "Rendez-vous médical").trim();
    const comment = String(formData.get("comment") || "").trim();

    if (!studentId || !dateStr) {
      return { success: false, error: "Veuillez renseigner l'enfant et la date." };
    }

    if (role === "PARENT") {
      const parentLink = await prisma.parentStudent.findFirst({
        where: {
          parent: { userId: user.id },
          studentId,
        },
      });
      if (!parentLink) {
        return { success: false, error: "Élève non autorisé." };
      }
    }

    const student = await prisma.student.findUnique({
      where: { id: studentId },
      include: {
        enrollments: {
          include: { class: true },
          take: 1,
          orderBy: { createdAt: "desc" },
        },
      },
    });

    if (!student || !student.enrollments[0]) {
      return { success: false, error: "Dossier élève introuvable." };
    }

    const classId = student.enrollments[0].classId;
    const absenceDate = new Date(dateStr);

    const created = await prisma.attendance.create({
      data: {
        schoolId,
        studentId,
        classId,
        date: absenceDate,
        status: "ABSENT",
        justified: false,
        justificationStatus: "EN_ATTENTE_VALIDATION",
        justificationType: reasonType,
        justificationComment: comment || null,
        reason: `Absence prévenue par les parents : ${reasonType}${comment ? ` (${comment})` : ""}`,
      },
    });

    // Notification aux administrateurs
    const admins = await prisma.membership.findMany({
      where: { schoolId, role: "SCHOOL_ADMIN" },
      select: { userId: true },
    });

    for (const adm of admins) {
      await prisma.notification.create({
        data: {
          schoolId,
          userId: adm.userId,
          type: "ATTENDANCE",
          title: "Absence future signalée par un parent",
          message: `${fullName(user.firstName, user.lastName)} signale une absence pour ${student.firstName} ${student.lastName} le ${dateStr} (${reasonType}).`,
          link: `/s/${schoolId}/attendance`,
        },
      });
    }

    revalidatePath(`/s/${schoolId}/parent`);
    revalidatePath(`/s/${schoolId}/parent/attendance`);
    return { success: true, id: created.id };
  } catch (err) {
    console.error("Erreur parentDeclareFutureAbsenceAction:", err);
    return {
      success: false,
      error: err instanceof Error ? err.message : "Erreur inattendue.",
    };
  }
}
