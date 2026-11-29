import { prisma } from "@/lib/prisma";
import { fullName } from "@/lib/utils";
import {
  computeAbsenceRatePercent,
  formatAbsenceRate,
  shouldNotifyAbsenceThreshold,
} from "./absence-threshold";
import { enqueueCampaignMessages } from "./send-service";
import type { TemplateVariables } from "./types";

async function schoolName(schoolId: string) {
  const school = await prisma.school.findUnique({ where: { id: schoolId } });
  return school?.name || "Établissement";
}

async function loadTemplateBody(schoolId: string, key: string) {
  const tpl = await prisma.messageTemplate.findUnique({
    where: { schoolId_key: { schoolId, key } },
  });
  return tpl;
}

async function studentParentTargets(studentId: string) {
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    include: { parentLinks: true },
  });
  if (!student) return { student: null, targets: [] as const };

  const targets = [
    {
      kind: "STUDENT" as const,
      studentId,
      channels: ["EMAIL", "WHATSAPP", "IN_APP"] as Array<
        "EMAIL" | "WHATSAPP" | "IN_APP"
      >,
    },
    ...student.parentLinks.map((l) => ({
      kind: "PARENT" as const,
      studentId,
      parentId: l.parentId,
      channels: ["EMAIL", "WHATSAPP", "IN_APP"] as Array<
        "EMAIL" | "WHATSAPP" | "IN_APP"
      >,
    })),
  ];

  return { student, targets };
}

/**
 * Called after an absence/late is recorded and considered validated for notification.
 * Does not alter attendance business rules.
 */
export async function onAbsenceRecorded(params: {
  schoolId: string;
  studentId: string;
  attendanceId: string;
  date: Date;
  time?: string | null;
  subjectName?: string | null;
  status: "ABSENT" | "LATE" | string;
}) {
  if (params.status !== "ABSENT" && params.status !== "LATE") return;

  const { student, targets } = await studentParentTargets(params.studentId);
  if (!student) return;

  const tpl = await loadTemplateBody(params.schoolId, "ABSENCE");
  const etab = await schoolName(params.schoolId);
  const vars: TemplateVariables = {
    nom_etudiant: fullName(student.firstName, student.lastName),
    matiere: params.subjectName || "",
    date: params.date.toLocaleDateString("fr-FR"),
    heure: params.time || "",
    nom_etablissement: etab,
  };

  await enqueueCampaignMessages({
    schoolId: params.schoolId,
    channel: "MULTI",
    templateId: tpl?.id,
    templateKey: "ABSENCE",
    subject: tpl?.subject || "Absence signalée — {{nom_etudiant}}",
    body:
      tpl?.body ||
      "Bonjour, une absence a été enregistrée pour {{nom_etudiant}} le {{date}} ({{matiere}}). — {{nom_etablissement}}",
    whatsappTemplateName: tpl?.whatsappTemplateName,
    defaultVariables: vars,
    targets: [...targets],
    audienceMeta: { event: "ABSENCE", attendanceId: params.attendanceId },
    notificationType: "ATTENDANCE",
    idempotencyPrefix: `absence:${params.attendanceId}`,
  });

  await maybeNotifyRepetitiveAbsence(params);
  await maybeNotifyAbsenceThreshold(params);
}

async function maybeNotifyRepetitiveAbsence(params: {
  schoolId: string;
  studentId: string;
  attendanceId: string;
  date: Date;
  time?: string | null;
  subjectName?: string | null;
}) {
  // Two successive ABSENT on same class session signature (date-1 day same time/class if available)
  const current = await prisma.attendance.findUnique({
    where: { id: params.attendanceId },
  });
  if (!current || current.status !== "ABSENT") return;

  const previous = await prisma.attendance.findFirst({
    where: {
      schoolId: params.schoolId,
      studentId: params.studentId,
      classId: current.classId,
      status: "ABSENT",
      id: { not: current.id },
      date: { lt: current.date },
      ...(current.time ? { time: current.time } : {}),
      ...(current.subjectId ? { subjectId: current.subjectId } : {}),
    },
    orderBy: { date: "desc" },
  });

  if (!previous) return;

  // Check no PRESENT between them for same class
  const between = await prisma.attendance.findFirst({
    where: {
      schoolId: params.schoolId,
      studentId: params.studentId,
      classId: current.classId,
      date: { gt: previous.date, lt: current.date },
      status: { in: ["PRESENT", "LATE", "EXCUSED"] },
    },
  });
  if (between) return;

  const { student, targets } = await studentParentTargets(params.studentId);
  if (!student) return;
  const tpl = await loadTemplateBody(params.schoolId, "ABSENCE_REPETITIVE");
  const etab = await schoolName(params.schoolId);
  const vars: TemplateVariables = {
    nom_etudiant: fullName(student.firstName, student.lastName),
    matiere: params.subjectName || "",
    date: params.date.toLocaleDateString("fr-FR"),
    heure: params.time || "",
    nom_etablissement: etab,
  };

  await enqueueCampaignMessages({
    schoolId: params.schoolId,
    channel: "MULTI",
    templateId: tpl?.id,
    templateKey: "ABSENCE_REPETITIVE",
    subject: tpl?.subject || "Absences répétées — {{nom_etudiant}}",
    body:
      tpl?.body ||
      "{{nom_etudiant}} cumule des absences successives (dernière le {{date}}). — {{nom_etablissement}}",
    defaultVariables: vars,
    targets: [...targets],
    audienceMeta: { event: "ABSENCE_REPETITIVE", attendanceId: params.attendanceId },
    notificationType: "ATTENDANCE",
    idempotencyPrefix: `absence-rep:${params.attendanceId}`,
  });
}

export async function maybeNotifyAbsenceThreshold(params: {
  schoolId: string;
  studentId: string;
  attendanceId?: string;
}) {
  const unjustifiedCount = await prisma.attendance.count({
    where: {
      schoolId: params.schoolId,
      studentId: params.studentId,
      status: "ABSENT",
      justified: false,
      justificationStatus: { not: "JUSTIFIE_VALIDE" },
    },
  });

  if (!shouldNotifyAbsenceThreshold(unjustifiedCount)) {
    // Clear exam block if under threshold
    await prisma.student.update({
      where: { id: params.studentId },
      data: { examBlocked: false },
    });
    return;
  }

  const rate = computeAbsenceRatePercent(unjustifiedCount);
  await prisma.student.update({
    where: { id: params.studentId },
    data: { examBlocked: true },
  });

  const { student, targets } = await studentParentTargets(params.studentId);
  if (!student) return;

  const tpl = await loadTemplateBody(params.schoolId, "ABSENCE_THRESHOLD");
  const etab = await schoolName(params.schoolId);
  const vars: TemplateVariables = {
    nom_etudiant: fullName(student.firstName, student.lastName),
    taux_absence: formatAbsenceRate(unjustifiedCount),
    nom_etablissement: etab,
    date: new Date().toLocaleDateString("fr-FR"),
  };

  await enqueueCampaignMessages({
    schoolId: params.schoolId,
    channel: "MULTI",
    templateId: tpl?.id,
    templateKey: "ABSENCE_THRESHOLD",
    subject:
      tpl?.subject ||
      "Seuil d'absence atteint — examen non autorisé — {{nom_etudiant}}",
    body:
      tpl?.body ||
      "{{nom_etudiant}} a atteint un taux d'absence de {{taux_absence}} (seuil 15 %). L'étudiant n'est pas autorisé à passer l'examen tant que la situation n'est pas régularisée. — {{nom_etablissement}}",
    defaultVariables: vars,
    targets: [...targets],
    audienceMeta: {
      event: "ABSENCE_THRESHOLD",
      rate,
      unjustifiedCount,
      examBlocked: true,
    },
    notificationType: "ATTENDANCE",
    // One notification per threshold crossing "level" (count)
    idempotencyPrefix: `absence-threshold:${params.studentId}:${unjustifiedCount}`,
  });
}

export async function onGradesPublished(params: {
  schoolId: string;
  studentId: string;
  termName?: string;
  resourceId: string;
}) {
  const { student, targets } = await studentParentTargets(params.studentId);
  if (!student) return;
  const tpl = await loadTemplateBody(params.schoolId, "GRADES_PUBLISHED");
  const etab = await schoolName(params.schoolId);
  const vars: TemplateVariables = {
    nom_etudiant: fullName(student.firstName, student.lastName),
    nom_etablissement: etab,
    date: new Date().toLocaleDateString("fr-FR"),
    matiere: params.termName || "",
  };

  await enqueueCampaignMessages({
    schoolId: params.schoolId,
    channel: "MULTI",
    templateId: tpl?.id,
    templateKey: "GRADES_PUBLISHED",
    subject: tpl?.subject || "Notes publiées — {{nom_etudiant}}",
    body:
      tpl?.body ||
      "Les notes de {{nom_etudiant}} sont disponibles ({{matiere}}). — {{nom_etablissement}}",
    defaultVariables: vars,
    targets: [...targets],
    audienceMeta: { event: "GRADES_PUBLISHED", resourceId: params.resourceId },
    notificationType: "GRADE",
    idempotencyPrefix: `grades:${params.resourceId}`,
  });
}

export async function onJustificatifPendingOrMissing(params: {
  schoolId: string;
  studentId: string;
  attendanceId: string;
  date: Date;
  kind: "MANQUANT" | "EN_ATTENTE";
}) {
  const { student, targets } = await studentParentTargets(params.studentId);
  if (!student) return;
  const tpl = await loadTemplateBody(params.schoolId, "JUSTIFICATIF_MANQUANT");
  const etab = await schoolName(params.schoolId);
  const vars: TemplateVariables = {
    nom_etudiant: fullName(student.firstName, student.lastName),
    date: params.date.toLocaleDateString("fr-FR"),
    nom_etablissement: etab,
  };

  await enqueueCampaignMessages({
    schoolId: params.schoolId,
    channel: "MULTI",
    templateId: tpl?.id,
    templateKey: "JUSTIFICATIF_MANQUANT",
    subject:
      tpl?.subject ||
      (params.kind === "EN_ATTENTE"
        ? "Justificatif en attente — {{nom_etudiant}}"
        : "Justificatif manquant — {{nom_etudiant}}"),
    body:
      tpl?.body ||
      "Un justificatif est {{kind}} pour l'absence de {{nom_etudiant}} du {{date}}. — {{nom_etablissement}}".replace(
        "{{kind}}",
        params.kind === "EN_ATTENTE" ? "en attente de validation" : "manquant"
      ),
    defaultVariables: vars,
    targets: [...targets],
    audienceMeta: { event: "JUSTIFICATIF", kind: params.kind, attendanceId: params.attendanceId },
    notificationType: "ATTENDANCE",
    idempotencyPrefix: `justif:${params.attendanceId}:${params.kind}`,
  });
}

/** Exposed for other modules (exams) without duplicating threshold math. */
export async function getStudentExamBlockStatus(studentId: string) {
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    select: { examBlocked: true },
  });
  const unjustifiedCount = await prisma.attendance.count({
    where: {
      studentId,
      status: "ABSENT",
      justified: false,
      justificationStatus: { not: "JUSTIFIE_VALIDE" },
    },
  });
  return {
    examBlocked: Boolean(student?.examBlocked),
    unjustifiedCount,
    ratePercent: computeAbsenceRatePercent(unjustifiedCount),
  };
}
