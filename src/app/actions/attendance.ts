"use server";

import { revalidatePath } from "next/cache";
import { AttendanceStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireSchoolAccess } from "@/lib/auth";
import { notifyParentsOfStudent, notifyUser } from "@/lib/notifications";
import { saveSecureJustificatif } from "@/lib/storage";
import { fullName } from "@/lib/utils";
import { assertClassAttendanceEditable } from "@/lib/attendance-lock";
import { refreshAttendanceEvents } from "@/lib/attendance-events";
import {
  maybeNotifyAbsenceThreshold,
  onAbsenceRecorded,
  onJustificatifPendingOrMissing,
} from "@/lib/comms/automation";

export async function correctAttendanceAction(schoolId: string, attendanceId: string, form: FormData) {
  const { user } = await requireSchoolAccess(schoolId, ["SCHOOL_ADMIN"]);
  const status = String(form.get("status")) as AttendanceStatus;
  const reason = String(form.get("reason") ?? "").trim();
  if (!Object.values(AttendanceStatus).includes(status) || !reason || reason.length > 500) {
    throw new Error("Statut ou motif de correction invalide.");
  }
  await prisma.$transaction(async tx => {
    const before = await tx.attendance.findUnique({ where: { id: attendanceId, schoolId } });
    if (!before) throw new Error("Présence introuvable.");
    await tx.attendance.update({
      where: { id: before.id },
      data: {
        status,
        reason,
        justified: status === "EXCUSED",
        justificationStatus: status === "EXCUSED" ? "JUSTIFIE_VALIDE" : "NON_JUSTIFIE",
        rejectionReason: null,
        reviewedAt: new Date(),
        reviewedById: user.id,
      },
    });
    await tx.auditLog.create({
      data: {
        schoolId, userId: user.id, userName: fullName(user.firstName, user.lastName),
        userRole: "SCHOOL_ADMIN", action: "ATTENDANCE_CORRECTION", resourceType: "ATTENDANCE",
        resourceId: attendanceId,
        details: JSON.stringify({ before, after: { status, reason } }),
      },
    });
    await refreshAttendanceEvents(tx, schoolId, before.studentId, before.date);
  });
  revalidatePath(`/s/${schoolId}`, "layout");
}

export async function saveAttendanceAction(
  schoolId: string,
  formData: FormData
) {
  const { user, role } = await requireSchoolAccess(schoolId, [
    "SCHOOL_ADMIN",
    "TEACHER",
  ]);

  const classId = String(formData.get("classId") || "");
  const dateStr = String(formData.get("date") || "");
  if (!classId || !dateStr) return;

  const date = new Date(dateStr);
  date.setHours(12, 0, 0, 0);
  await assertClassAttendanceEditable(schoolId, classId, date);

  const teacher = await prisma.teacher.findFirst({
    where: { schoolId, userId: user.id },
  });

  const studentIds = formData.getAll("studentId").map(String);
  const enrollments = await prisma.enrollment.findMany({
    where: {
      schoolId, classId, academicYear: { isCurrent: true },
      studentId: { in: studentIds },
      ...(role === "TEACHER" ? { class: { scheduleEntries: { some: { teacherId: teacher?.id ?? "" } } } } : {}),
    },
    select: { studentId: true },
  });
  const allowedStudents = new Set(enrollments.map(enrollment => enrollment.studentId));
  if (studentIds.some(id => !allowedStudents.has(id))) throw new Error("Élève ou classe inaccessible.");

  for (const studentId of studentIds) {
    const status = String(
      formData.get(`status_${studentId}`) || "PRESENT"
    ) as AttendanceStatus;
    const reason = String(formData.get(`reason_${studentId}`) || "").trim();
    if (!Object.values(AttendanceStatus).includes(status)) throw new Error("Statut invalide.");

    const attendance = await prisma.$transaction(async tx => {
      const where = { studentId_date_classId: { studentId, date, classId } };
      const before = await tx.attendance.findUnique({ where });
      const saved = await tx.attendance.upsert({
        where,
        create: {
          schoolId,
          studentId,
          classId,
          teacherId: teacher?.id,
          date,
          status,
          reason: reason || null,
          justified: status === "EXCUSED",
        },
        update: {
          status,
          reason: reason || null,
          justified: status === "EXCUSED",
          teacherId: teacher?.id ?? undefined,
          ...(before?.status !== status ? {
            justificationStatus: status === "EXCUSED" ? "JUSTIFIE_VALIDE" : "NON_JUSTIFIE",
          } : {}),
        },
      });
      if (!before || before.status !== saved.status || before.reason !== saved.reason) {
        await tx.auditLog.create({ data: {
          schoolId, userId: user.id, userName: fullName(user.firstName, user.lastName),
          userRole: role, action: "ATTENDANCE_SAVED", resourceType: "ATTENDANCE",
          resourceId: saved.id,
          details: JSON.stringify({ before: before && { status: before.status, reason: before.reason }, after: { status, reason } }),
        } });
      }
      await refreshAttendanceEvents(tx, schoolId, studentId, date);
      return saved;
    });

    if (status === "ABSENT" || status === "LATE") {
      const student = await prisma.student.findUnique({
        where: { id: studentId },
      });
      if (student) {
        if (student.userId) {
          await notifyUser({
            schoolId,
            userId: student.userId,
            type: "ATTENDANCE",
            title: status === "ABSENT" ? "Absence enregistrée" : "Retard enregistré",
            message: `Une absence a été signalée le ${date.toLocaleDateString("fr-FR")}. Veuillez inviter vos parents à la justifier depuis leur espace.`,
            link: `/s/${schoolId}/student/attendance`,
          });
        }

        await notifyParentsOfStudent({
          schoolId,
          studentId,
          type: "ATTENDANCE",
          title: status === "ABSENT" ? "Absence signalée" : "Retard signalé",
          message: `${student.firstName} ${student.lastName} : ${
            status === "ABSENT" ? "absent(e)" : "en retard"
          } le ${date.toLocaleDateString("fr-FR")}.`,
          link: `/s/${schoolId}/parent`,
        });

        await onAbsenceRecorded({
          schoolId,
          studentId,
          attendanceId: attendance.id,
          date,
          status,
        });
      }
    }
  }

  revalidatePath(`/s/${schoolId}/attendance`);
  revalidatePath(`/s/${schoolId}/student`);
  revalidatePath(`/s/${schoolId}/student/attendance`);
  revalidatePath(`/s/${schoolId}/student/notifications`);
  revalidatePath(`/s/${schoolId}/parent`);
}

export async function justifyAttendanceAction(
  schoolId: string,
  attendanceId: string,
  formData: FormData
) {
  const { user, role } = await requireSchoolAccess(schoolId, [
    "SCHOOL_ADMIN",
    "PARENT",
    "STUDENT",
  ]);

  const existing = await prisma.attendance.findUnique({
    where: { id: attendanceId },
    include: { student: { include: { parentLinks: { include: { parent: true } } } } },
  });
  if (!existing || existing.schoolId !== schoolId) {
    return { success: false, error: "Absence introuvable." };
  }

  const allowed = role === "SCHOOL_ADMIN" ||
    (role === "STUDENT" && existing.student.userId === user.id) ||
    (role === "PARENT" && existing.student.parentLinks.some(
      link => link.parent.schoolId === schoolId && link.parent.userId === user.id,
    ));
  if (!allowed || existing.status !== "ABSENT" || existing.justified) {
    return { success: false, error: "Absence introuvable ou non admissible au dépôt." };
  }

  const reasonType = String(
    formData.get("reasonType") || formData.get("reason") || "Certificat médical"
  ).trim();
  const comment = String(formData.get("comment") || "").trim();
  const file = formData.get("certificateFile") as File | null;
  if (!reasonType || reasonType.length > 120 || comment.length > 1000) {
    return { success: false, error: "Motif ou commentaire invalide." };
  }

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
    } catch (err) {
      console.error("Erreur enregistrement sécurisé justificatif:", err);
      return {
        success: false,
        error: "Impossible d'enregistrer le fichier justificatif sur le serveur.",
      };
    }
  }

  let finalReason = reasonType;
  if (comment) {
    finalReason += ` (${comment})`;
  }
  if (fileDisplayName) {
    finalReason += ` [Pièce: ${fileDisplayName}]`;
  }

  // Machine à états stricte : transition vers EN_ATTENTE_VALIDATION
  const updated = await prisma.$transaction(async tx => {
    const row = await tx.attendance.update({
      where: {
        id: attendanceId, schoolId, status: "ABSENT", justified: false,
        justificationStatus: existing.justificationStatus, reviewedAt: existing.reviewedAt,
        justificationFile: existing.justificationFile,
      },
      data: {
        justified: false, // Reste non justifiée tant que l'administration n'a pas validé
        justificationStatus: "EN_ATTENTE_VALIDATION",
        justificationFile: storedFilePath,
        justificationType: reasonType,
        justificationComment: comment || null,
        rejectionReason: null,
        reviewedAt: null,
        reviewedById: null,
        reason: `${finalReason} - En attente de validation`,
      },
    });
    await tx.auditLog.create({ data: {
      schoolId, userId: user.id, userName: fullName(user.firstName, user.lastName),
      userRole: user.globalRole === "SUPER_ADMIN" ? "SUPER_ADMIN" : role,
      action: "JUSTIFICATIF_UPLOAD", resourceType: "ATTENDANCE", resourceId: attendanceId,
      details: JSON.stringify({ reasonType, comment, fileDisplayName, file: storedFilePath }),
    } });
    const administrators = await tx.membership.findMany({
      where: { schoolId, role: "SCHOOL_ADMIN" },
      select: { userId: true },
    });
    await tx.notification.createMany({ data: administrators.map(({ userId }) => ({
      schoolId, userId, type: "ATTENDANCE",
      title: "Justificatif d’absence déposé",
      message: `Un justificatif est en attente pour ${fullName(existing.student.firstName, existing.student.lastName)}.`,
      link: `/s/${schoolId}/attendance`,
    })) });
    await refreshAttendanceEvents(tx, schoolId, row.studentId, row.date);
    return row;
  });

  await onJustificatifPendingOrMissing({
    schoolId,
    studentId: updated.studentId,
    attendanceId,
    date: updated.date,
    kind: "EN_ATTENTE",
  });

  revalidatePath(`/s/${schoolId}/attendance`);
  revalidatePath(`/s/${schoolId}/parent`);
  revalidatePath(`/s/${schoolId}/parent/attendance`);
  revalidatePath(`/s/${schoolId}/student/attendance`);
  revalidatePath(`/s/${schoolId}/student`);

  return {
    success: true,
    justificationStatus: "EN_ATTENTE_VALIDATION",
    reason: updated.reason,
    hasFile: Boolean(storedFilePath),
  };
}

export async function reviewAttendanceJustificationAction(
  schoolId: string,
  attendanceId: string,
  decision: "APPROVE" | "REJECT",
  rejectionReason?: string
) {
  const { user } = await requireSchoolAccess(schoolId, ["SCHOOL_ADMIN"]);

  const isApproved = decision === "APPROVE";
  const updatedStatus = isApproved ? "JUSTIFIE_VALIDE" : "JUSTIFIE_REFUSE";

  const attendance = await prisma.attendance.findUnique({
    where: { id: attendanceId },
    include: { student: true },
  });

  if (!attendance || attendance.schoolId !== schoolId ||
      !["ABSENT", "EXCUSED"].includes(attendance.status) ||
      !["EN_ATTENTE_VALIDATION", "JUSTIFIE_VALIDE", "JUSTIFIE_REFUSE"].includes(attendance.justificationStatus)) {
    return { success: false, error: "Justificatif introuvable" };
  }
  if (!["APPROVE", "REJECT"].includes(decision) || (!isApproved && !rejectionReason?.trim())) {
    return { success: false, error: "Une décision valide et un motif en cas de refus sont requis." };
  }
  if (attendance.justificationStatus === updatedStatus &&
      (isApproved || attendance.rejectionReason === rejectionReason)) {
    return { success: true, justificationStatus: updatedStatus };
  }

  await prisma.$transaction(async tx => {
    const reviewedAt = new Date();
    await tx.attendance.update({
      where: {
        id: attendanceId, schoolId, justificationStatus: attendance.justificationStatus,
        reviewedAt: attendance.reviewedAt, justificationFile: attendance.justificationFile,
      },
      data: {
        justified: isApproved,
        status: isApproved ? "EXCUSED" : "ABSENT",
        justificationStatus: updatedStatus,
        rejectionReason: isApproved ? null : (rejectionReason || "Justificatif non recevable"),
        reviewedAt,
        reviewedById: user.id,
        reason: isApproved
          ? `${attendance.justificationType || "Certificat"} - Validé par la scolarité`
          : `Refusé : ${rejectionReason || "Justificatif non recevable"}`,
      },
    });
    const audit = await tx.auditLog.create({ data: {
      schoolId, userId: user.id, userName: fullName(user.firstName, user.lastName),
      userRole: "SCHOOL_ADMIN", action: "JUSTIFICATIF_REVIEW", resourceType: "ATTENDANCE",
      resourceId: attendanceId,
      details: JSON.stringify({
        previousStatus: attendance.justificationStatus, status: updatedStatus,
        rejectionReason: isApproved ? null : rejectionReason,
      }),
    } });
    const day = new Date(attendance.date.toISOString().slice(0, 10));
    const year = await tx.academicYear.findFirst({
      where: { schoolId, startDate: { lte: day }, endDate: { gte: day } },
      orderBy: [{ isCurrent: "desc" }, { startDate: "desc" }],
    });
    if (year) await tx.attendanceEvent.create({ data: {
      schoolId, academicYearId: year.id, studentId: attendance.studentId,
      key: `justification:${attendanceId}:${audit.id}`,
      type: isApproved ? "JUSTIFICATION_APPROVED" : "JUSTIFICATION_REJECTED",
      label: isApproved ? "Justificatif accepté" : "Justificatif refusé",
      occurredAt: reviewedAt,
    } });
    await refreshAttendanceEvents(tx, schoolId, attendance.studentId, attendance.date);
  });

  // Notification à l'élève
  if (attendance.student.userId) {
    await prisma.notification.create({
      data: {
        schoolId,
        userId: attendance.student.userId,
        type: "ATTENDANCE",
        title: isApproved ? "Justificatif d'absence validé" : "Justificatif d'absence refusé",
        message: isApproved
          ? `Votre justificatif pour l'absence du ${attendance.date.toLocaleDateString("fr-FR")} a été validé par la scolarité.`
          : `Votre justificatif a été refusé : ${rejectionReason || "Pièce non conforme"}. Merci de fournir un document valide.`,
        link: `/s/${schoolId}/student/attendance`,
      },
    });
  }

  await notifyParentsOfStudent({
    schoolId,
    studentId: attendance.studentId,
    type: "ATTENDANCE",
    title: isApproved ? "Justificatif accepté" : "Justificatif refusé",
    message: isApproved ? "La scolarité a accepté le justificatif." : `Motif du refus : ${rejectionReason}`,
    link: `/s/${schoolId}/parent/attendance`,
  });

  if (isApproved) {
    await maybeNotifyAbsenceThreshold({
      schoolId,
      studentId: attendance.studentId,
      attendanceId,
    });
  } else {
    await onJustificatifPendingOrMissing({
      schoolId,
      studentId: attendance.studentId,
      attendanceId,
      date: attendance.date,
      kind: "MANQUANT",
    });
  }

  revalidatePath(`/s/${schoolId}/attendance`);
  revalidatePath(`/s/${schoolId}/parent`);
  revalidatePath(`/s/${schoolId}/parent/attendance`);
  revalidatePath(`/s/${schoolId}/student/attendance`);
  revalidatePath(`/s/${schoolId}/student`);

  return { success: true, justificationStatus: updatedStatus };
}


