"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireSchoolAccess } from "@/lib/auth";
import { logAuditEvent } from "@/lib/audit";

export async function createClassAction(schoolId: string, formData: FormData) {
  await requireSchoolAccess(schoolId, ["SCHOOL_ADMIN"]);
  const name = String(formData.get("name") || "").trim();
  const level = String(formData.get("level") || "").trim();
  const capacity = Number(formData.get("capacity") || 0) || null;
  if (!name) return;

  try {
    await prisma.class.create({
      data: { schoolId, name, level: level || null, capacity },
    });
  } catch {
    return;
  }
  revalidatePath(`/s/${schoolId}/admissions`);
  revalidatePath(`/s/${schoolId}/students`);
}

export async function deleteClassAction(schoolId: string, classId: string) {
  await requireSchoolAccess(schoolId, ["SCHOOL_ADMIN"]);
  await prisma.class.delete({ where: { id: classId } });
  revalidatePath(`/s/${schoolId}/admissions`);
  revalidatePath(`/s/${schoolId}/students`);
}

export async function createSubjectAction(schoolId: string, formData: FormData) {
  await requireSchoolAccess(schoolId, ["SCHOOL_ADMIN"]);
  const name = String(formData.get("name") || "").trim();
  const code = String(formData.get("code") || "").trim();
  const coefficient = Number(formData.get("coefficient") || 1);
  if (!name) return;

  try {
    await prisma.subject.create({
      data: {
        schoolId,
        name,
        code: code || null,
        coefficient: Number.isFinite(coefficient) ? coefficient : 1,
      },
    });
  } catch {
    return;
  }
  revalidatePath(`/s/${schoolId}/subjects`);
}

export async function deleteSubjectAction(schoolId: string, subjectId: string) {
  await requireSchoolAccess(schoolId, ["SCHOOL_ADMIN"]);
  await prisma.subject.delete({ where: { id: subjectId } });
  revalidatePath(`/s/${schoolId}/subjects`);
}

export async function createAcademicYearAction(
  schoolId: string,
  formData: FormData
) {
  await requireSchoolAccess(schoolId, ["SCHOOL_ADMIN"]);
  const name = String(formData.get("name") || "").trim();
  const startDate = String(formData.get("startDate") || "");
  const endDate = String(formData.get("endDate") || "");
  const isCurrent = formData.get("isCurrent") === "on";
  if (!name || !startDate || !endDate) return;

  if (isCurrent) {
    await prisma.academicYear.updateMany({
      where: { schoolId },
      data: { isCurrent: false },
    });
  }

  await prisma.academicYear.create({
    data: {
      schoolId,
      name,
      startDate: new Date(startDate),
      endDate: new Date(endDate),
      isCurrent,
      terms: {
        create: [
          {
            name: "Trimestre 1",
            order: 1,
            startDate: new Date(startDate),
            endDate: new Date(endDate),
          },
          {
            name: "Trimestre 2",
            order: 2,
            startDate: new Date(startDate),
            endDate: new Date(endDate),
          },
          {
            name: "Trimestre 3",
            order: 3,
            startDate: new Date(startDate),
            endDate: new Date(endDate),
          },
        ],
      },
    },
  });
  revalidatePath(`/s/${schoolId}/years`);
}

export async function setCurrentYearAction(schoolId: string, yearId: string) {
  const { user, role } = await requireSchoolAccess(schoolId, ["SCHOOL_ADMIN"]);
  await prisma.academicYear.updateMany({
    where: { schoolId },
    data: { isCurrent: false },
  });
  const year = await prisma.academicYear.update({
    where: { id: yearId },
    data: { isCurrent: true, status: "ACTIVE" },
  });

  await logAuditEvent({
    schoolId,
    userId: user.id,
    userName: `${user.firstName} ${user.lastName}`,
    userRole: role,
    action: "SET_CURRENT_ACADEMIC_YEAR",
    resourceType: "ACADEMIC_YEAR",
    resourceId: yearId,
    details: `Année scolaire active définie sur ${year.name}`,
  });

  revalidatePath(`/s/${schoolId}/years`);
}

export async function closeAcademicYearAction(schoolId: string, yearId: string) {
  const { user, role } = await requireSchoolAccess(schoolId, ["SCHOOL_ADMIN"]);
  const year = await prisma.academicYear.update({
    where: { id: yearId },
    data: {
      status: "CLOSED",
      closedAt: new Date(),
    },
  });

  await logAuditEvent({
    schoolId,
    userId: user.id,
    userName: `${user.firstName} ${user.lastName}`,
    userRole: role,
    action: "CLOSE_ACADEMIC_YEAR",
    resourceType: "ACADEMIC_YEAR",
    resourceId: yearId,
    details: `Clôture officielle de l'année scolaire ${year.name}. Notes et moyennes verrouillées.`,
  });

  revalidatePath(`/s/${schoolId}/years`);
  return { success: true };
}

export async function archiveAcademicYearAction(schoolId: string, yearId: string) {
  const { user, role } = await requireSchoolAccess(schoolId, ["SCHOOL_ADMIN"]);
  const year = await prisma.academicYear.update({
    where: { id: yearId },
    data: {
      status: "ARCHIVED",
      isCurrent: false,
      archivedAt: new Date(),
    },
  });

  await logAuditEvent({
    schoolId,
    userId: user.id,
    userName: `${user.firstName} ${user.lastName}`,
    userRole: role,
    action: "ARCHIVE_ACADEMIC_YEAR",
    resourceType: "ACADEMIC_YEAR",
    resourceId: yearId,
    details: `Archivage définitif de l'année scolaire ${year.name}.`,
  });

  revalidatePath(`/s/${schoolId}/years`);
  return { success: true };
}

export async function reactivateAcademicYearAction(schoolId: string, yearId: string) {
  const { user, role } = await requireSchoolAccess(schoolId, ["SCHOOL_ADMIN"]);
  const year = await prisma.academicYear.update({
    where: { id: yearId },
    data: {
      status: "ACTIVE",
    },
  });

  await logAuditEvent({
    schoolId,
    userId: user.id,
    userName: `${user.firstName} ${user.lastName}`,
    userRole: role,
    action: "REOPEN_ACADEMIC_YEAR",
    resourceType: "ACADEMIC_YEAR",
    resourceId: yearId,
    details: `Réouverture de l'année scolaire ${year.name}.`,
  });

  revalidatePath(`/s/${schoolId}/years`);
  return { success: true };
}

