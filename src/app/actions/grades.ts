"use server";

import { revalidatePath } from "next/cache";
import { GradeType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireSchoolAccess } from "@/lib/auth";
import { generateReportCard, PASSING_AVERAGE } from "@/lib/grades";
import { notifyParentsOfStudent, notifyUser } from "@/lib/notifications";
import { onGradesPublished } from "@/lib/comms/automation";
import { fullName } from "@/lib/utils";

async function alertParentsIfBelowAverage(params: {
  schoolId: string;
  studentId: string;
  termName: string;
  average: number | null | undefined;
  reportCardId: string;
}) {
  if (params.average == null || params.average >= PASSING_AVERAGE) return;

  const student = await prisma.student.findUnique({
    where: { id: params.studentId },
  });
  if (!student) return;

  await notifyParentsOfStudent({
    schoolId: params.schoolId,
    studentId: params.studentId,
    type: "GRADE",
    title: "Alerte bulletin — moyenne insuffisante",
    message: `Le bulletin ${params.termName} de ${fullName(
      student.firstName,
      student.lastName
    )} indique une moyenne de ${params.average}/20 (seuil ${PASSING_AVERAGE}/20). Merci de prendre contact avec l'établissement.`,
    link: `/s/${params.schoolId}/parent/bulletins/${params.reportCardId}`,
  });
}

export async function createGradeAction(schoolId: string, formData: FormData) {
  const { user } = await requireSchoolAccess(schoolId, [
    "SCHOOL_ADMIN",
    "TEACHER",
  ]);

  const studentId = String(formData.get("studentId") || "");
  const subjectId = String(formData.get("subjectId") || "");
  const termId = String(formData.get("termId") || "");
  const type = String(formData.get("type") || "CONTROLE") as GradeType;
  const title = String(formData.get("title") || "").trim();
  const score = Number(formData.get("score"));
  const maxScore = Number(formData.get("maxScore") || 20);
  const coefficient = Number(formData.get("coefficient") || 1);

  if (!studentId || !subjectId || !termId || !Number.isFinite(score)) return;

  const term = await prisma.term.findUnique({
    where: { id: termId },
    include: { academicYear: true },
  });

  if (!term || term.academicYear.status === "CLOSED" || term.academicYear.status === "ARCHIVED") {
    throw new Error("L'année scolaire de cette période est clôturée ou archivée. Les notes sont définitivement verrouillées.");
  }

  await prisma.grade.create({
    data: {
      schoolId,
      studentId,
      subjectId,
      termId,
      type,
      title: title || null,
      score,
      maxScore: Number.isFinite(maxScore) ? maxScore : 20,
      coefficient: Number.isFinite(coefficient) ? coefficient : 1,
      createdById: user.id,
    },
  });

  const student = await prisma.student.findUnique({
    where: { id: studentId },
    include: { user: true },
  });
  const subject = await prisma.subject.findUnique({
    where: { id: subjectId },
  });

  const subjectName = subject?.name || "une matière";
  const typeLabel =
    type === "EXAMEN" ? "Examen" : type === "DEVOIR" ? "Devoir" : "Contrôle";

  // Notifier l'élève
  if (student?.userId) {
    await notifyUser({
      schoolId,
      userId: student.userId,
      type: "GRADE",
      title: `Nouvelle note : ${score}/${maxScore}`,
      message: `Votre professeur a publié une note de ${score}/${maxScore} en ${subjectName}${title ? ` (${title})` : ` (${typeLabel})`}.`,
      link: `/s/${schoolId}/student/grades`,
    });
  }

  // Notifier les parents
  if (student) {
    await notifyParentsOfStudent({
      schoolId,
      studentId,
      type: "GRADE",
      title: "Nouvelle note",
      message: `Une note de ${score}/${maxScore} a été ajoutée pour ${student.firstName} ${student.lastName} en ${subjectName}.`,
      link: `/s/${schoolId}/parent`,
    });
  }

  revalidatePath(`/s/${schoolId}`);
  revalidatePath(`/s/${schoolId}/grades`);
  revalidatePath(`/s/${schoolId}/student`);
  revalidatePath(`/s/${schoolId}/student/grades`);
  revalidatePath(`/s/${schoolId}/student/notifications`);
  revalidatePath(`/s/${schoolId}/teacher`);
  revalidatePath(`/s/${schoolId}/parent`);
}

export async function deleteGradeAction(schoolId: string, gradeId: string) {
  await requireSchoolAccess(schoolId, ["SCHOOL_ADMIN", "TEACHER"]);
  const grade = await prisma.grade.findUnique({
    where: { id: gradeId },
    include: { term: { include: { academicYear: true } } },
  });
  if (grade?.term?.academicYear?.status === "CLOSED" || grade?.term?.academicYear?.status === "ARCHIVED") {
    throw new Error("L'année scolaire de cette note est clôturée. Impossible de la modifier ou la supprimer.");
  }
  await prisma.grade.delete({ where: { id: gradeId } });
  revalidatePath(`/s/${schoolId}/grades`);
}

export async function generateBulletinAction(
  schoolId: string,
  formData: FormData
) {
  await requireSchoolAccess(schoolId, ["SCHOOL_ADMIN", "TEACHER"]);
  const studentId = String(formData.get("studentId") || "");
  const termId = String(formData.get("termId") || "");
  const academicYearId = String(formData.get("academicYearId") || "");
  const publish = formData.get("publish") === "on";

  if (!studentId || !termId || !academicYearId) return;

  const card = await generateReportCard({
    schoolId,
    studentId,
    termId,
    academicYearId,
    publish,
  });

  if (card) {
    if (publish) {
      await notifyParentsOfStudent({
        schoolId,
        studentId,
        type: "GRADE",
        title: "Bulletin disponible",
        message: `Le bulletin ${card.term.name} est disponible.`,
        link: `/s/${schoolId}/parent/bulletins/${card.id}`,
      });
    }

    await alertParentsIfBelowAverage({
      schoolId,
      studentId,
      termName: card.term.name,
      average: card.average,
      reportCardId: card.id,
    });
  }

  revalidatePath(`/s/${schoolId}/bulletins`);
  revalidatePath(`/s/${schoolId}/parent`);
}

export async function publishBulletinAction(
  schoolId: string,
  reportCardId: string
) {
  await requireSchoolAccess(schoolId, ["SCHOOL_ADMIN"]);
  const card = await prisma.reportCard.update({
    where: { id: reportCardId },
    data: { published: true, publishedAt: new Date() },
    include: { term: true },
  });

  await notifyParentsOfStudent({
    schoolId,
    studentId: card.studentId,
    type: "GRADE",
    title: "Bulletin publié",
    message: `Le bulletin ${card.term.name} a été publié.`,
    link: `/s/${schoolId}/parent/bulletins/${card.id}`,
  });

  await onGradesPublished({
    schoolId,
    studentId: card.studentId,
    termName: card.term.name,
    resourceId: card.id,
  });

  await alertParentsIfBelowAverage({
    schoolId,
    studentId: card.studentId,
    termName: card.term.name,
    average: card.average,
    reportCardId: card.id,
  });

  revalidatePath(`/s/${schoolId}/bulletins`);
  revalidatePath(`/s/${schoolId}/parent`);
}
