"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireSchoolAccess } from "@/lib/auth";
import { logAuditEvent } from "@/lib/audit";

export interface StudentImportItem {
  firstName: string;
  lastName: string;
  matricule?: string;
  email?: string;
  className?: string;
  birthDate?: string;
  gender?: string;
}

export interface SubjectImportItem {
  name: string;
  code: string;
  coefficient: number;
}

export async function importStudentsAction(
  schoolId: string,
  items: StudentImportItem[]
) {
  const { user, role } = await requireSchoolAccess(schoolId, [
    "SCHOOL_ADMIN",
  ]);

  if (!items || items.length === 0) {
    return { success: false, error: "Aucune donnée à importer" };
  }

  // Fetch current academic year
  const currentYear = await prisma.academicYear.findFirst({
    where: { schoolId, isCurrent: true },
  });

  // Fetch classes of the school to map by name
  const classes = await prisma.class.findMany({
    where: { schoolId },
  });
  const classMap = new Map(classes.map((c) => [c.name.trim().toLowerCase(), c.id]));

  let importedCount = 0;
  const errors: string[] = [];

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const rowNum = i + 1;
    const firstName = (item.firstName || "").trim();
    const lastName = (item.lastName || "").trim();

    if (!firstName || !lastName) {
      errors.push(`Ligne ${rowNum}: Prénom ou nom manquant.`);
      continue;
    }

    try {
      // Find class if provided
      let targetClassId: string | null = null;
      if (item.className) {
        const found = classMap.get(item.className.trim().toLowerCase());
        if (found) {
          targetClassId = found;
        } else {
          // Auto create class if it doesn't exist
          const newClass = await prisma.class.create({
            data: {
              schoolId,
              name: item.className.trim(),
            },
          });
          classMap.set(item.className.trim().toLowerCase(), newClass.id);
          targetClassId = newClass.id;
        }
      }

      // Generate matricule if missing
      const matricule =
        (item.matricule || "").trim() ||
        `ETU-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;

      // Parse birthdate if given
      let birthDate: Date | null = null;
      if (item.birthDate) {
        const parsed = new Date(item.birthDate);
        if (!isNaN(parsed.getTime())) {
          birthDate = parsed;
        }
      }

      // Create student
      const student = await prisma.student.create({
        data: {
          schoolId,
          firstName,
          lastName,
          matricule,
          email: item.email?.trim() || null,
          gender: item.gender?.trim() || null,
          dateOfBirth: birthDate,
          enrollments:
            targetClassId && currentYear
              ? {
                  create: {
                    schoolId,
                    classId: targetClassId,
                    academicYearId: currentYear.id,
                  },
                }
              : undefined,
        },
      });

      importedCount++;
    } catch (err: any) {
      errors.push(`Ligne ${rowNum} (${firstName} ${lastName}): ${err.message || "Erreur"}`);
    }
  }

  await logAuditEvent({
    schoolId,
    userId: user.id,
    userName: `${user.firstName} ${user.lastName}`,
    userRole: role,
    action: "IMPORT_MASS_STUDENTS",
    resourceType: "STUDENT",
    details: `Import massif de ${importedCount} élèves (${errors.length} erreurs).`,
  });

  revalidatePath(`/s/${schoolId}/students`);
  return { success: true, count: importedCount, errors };
}

export async function importSubjectsAction(
  schoolId: string,
  items: SubjectImportItem[]
) {
  const { user, role } = await requireSchoolAccess(schoolId, [
    "SCHOOL_ADMIN",
  ]);

  if (!items || items.length === 0) {
    return { success: false, error: "Aucune matière à importer" };
  }

  let importedCount = 0;
  const errors: string[] = [];

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const rowNum = i + 1;
    const name = (item.name || "").trim();
    const code = (item.code || "").trim() || name.substring(0, 4).toUpperCase();
    const coefficient = Number(item.coefficient) > 0 ? Number(item.coefficient) : 1;

    if (!name) {
      errors.push(`Ligne ${rowNum}: Nom de matière manquant.`);
      continue;
    }

    try {
      await prisma.subject.create({
        data: {
          schoolId,
          name,
          code,
          coefficient,
        },
      });
      importedCount++;
    } catch (err: any) {
      errors.push(`Ligne ${rowNum} (${name}): ${err.message || "Erreur"}`);
    }
  }

  await logAuditEvent({
    schoolId,
    userId: user.id,
    userName: `${user.firstName} ${user.lastName}`,
    userRole: role,
    action: "IMPORT_MASS_SUBJECTS",
    resourceType: "SUBJECT",
    details: `Import massif de ${importedCount} matières (${errors.length} erreurs).`,
  });

  revalidatePath(`/s/${schoolId}/subjects`);
  return { success: true, count: importedCount, errors };
}
