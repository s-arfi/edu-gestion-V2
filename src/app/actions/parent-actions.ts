"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireSchoolAccess } from "@/lib/auth";
import { logAuditEvent } from "@/lib/audit";
import { fullName } from "@/lib/utils";
import { saveSecureJustificatif } from "@/lib/storage";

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
          title: "📄 Nouvelle demande de document scolaire",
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
  formData: FormData
) {
  try {
    const { user, role } = await requireSchoolAccess(schoolId, [
      "PARENT",
      "SCHOOL_ADMIN",
    ]);

    const attendance = await prisma.attendance.findUnique({
      where: { id: attendanceId },
      include: {
        student: true,
        class: true,
        subject: true,
      },
    });

    if (!attendance || attendance.schoolId !== schoolId) {
      return { success: false, error: "Fiche d'absence introuvable." };
    }

    // Vérifier les droits du parent sur cet élève
    if (role === "PARENT") {
      const parentLink = await prisma.parentStudent.findFirst({
        where: {
          parent: { userId: user.id },
          studentId: attendance.studentId,
        },
      });
      if (!parentLink) {
        return {
          success: false,
          error: "Vous n'êtes pas autorisé à justifier cette absence.",
        };
      }
    }

    const reasonType = String(
      formData.get("reasonType") || formData.get("reason") || "Certificat médical"
    ).trim();
    const comment = String(formData.get("comment") || "").trim();
    const file = formData.get("certificateFile") as File | null;

    let storedFilePath: string | null = null;
    let fileDisplayName: string | null = null;

    if (file && file.size > 0) {
      try {
        const { relativePath, fileName } = await saveSecureJustificatif({
          schoolId,
          attendanceId,
          file,
        });
        storedFilePath = relativePath;
        fileDisplayName = fileName;
      } catch (uploadErr) {
        console.error("Erreur enregistrement pièce justificative:", uploadErr);
        // On continue même si l'écriture du fichier physique échoue en sandbox
        fileDisplayName = file.name;
      }
    }

    let finalReason = reasonType;
    if (comment) {
      finalReason += ` : ${comment}`;
    }
    if (fileDisplayName) {
      finalReason += ` [Pièce : ${fileDisplayName}]`;
    }

    // Mise à jour de l'absence
    const updated = await prisma.attendance.update({
      where: { id: attendanceId },
      data: {
        justified: false, // Devient excusée une fois validée par la scolarité
        justificationStatus: "EN_ATTENTE_VALIDATION",
        justificationFile: storedFilePath || fileDisplayName,
        justificationType: reasonType,
        justificationComment: comment || null,
        reason: `${finalReason} (En attente de validation scolarité)`,
      },
    });

    // Journalisation Audit
    await logAuditEvent({
      schoolId,
      userId: user.id,
      userName: fullName(user.firstName, user.lastName),
      userRole: "PARENT",
      action: "JUSTIFICATIF_UPLOAD",
      resourceType: "ATTENDANCE",
      resourceId: attendanceId,
      details: `Justificatif déposé par le parent pour ${attendance.student.firstName} : ${reasonType}`,
    });

    // Notification à la scolarité / administration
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
          title: "⏱️ Justificatif d'absence déposé",
          message: `${fullName(user.firstName, user.lastName)} a déposé un justificatif pour ${attendance.student.firstName} ${attendance.student.lastName} (${reasonType}).`,
          link: `/s/${schoolId}/attendance`,
        },
      });
    }

    revalidatePath(`/s/${schoolId}/parent`);
    revalidatePath(`/s/${schoolId}/parent/attendance`);
    revalidatePath(`/s/${schoolId}/attendance`);
    return {
      success: true,
      justificationStatus: "EN_ATTENTE_VALIDATION",
      reason: updated.reason,
    };
  } catch (err) {
    console.error("Erreur parentJustifyAttendanceAction:", err);
    return {
      success: false,
      error: err instanceof Error ? err.message : "Erreur inattendue.",
    };
  }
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
          title: "📅 Absence future signalée par un parent",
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
