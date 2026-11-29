"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getTeacherWorkspace } from "@/lib/teacher";
import { AttendanceStatus } from "@prisma/client";
import { attendanceGate } from "@/lib/attendance-policy";
import { refreshAttendanceEvents } from "@/lib/attendance-events";
import { notifyParentsOfStudent, notifyUser } from "@/lib/notifications";

export async function saveTeacherSession(schoolId: string, entryId: string, day: string, rows: { studentId: string; status: string }[]) {
  try {
    const teacher = await getTeacherWorkspace(schoolId);
    const entry = teacher?.scheduleEntries.find(e => e.id === entryId);
    if (!teacher || !entry) throw new Error("Séance inaccessible.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error("Date invalide.");
    const date = new Date(`${day}T${entry.timeSlot.startTime}:00.000Z`);
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Casablanca", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    if (isNaN(date.getTime()) || date.toISOString().slice(0,10) !== day || date.getUTCDay() !== entry.dayOfWeek || day > today) throw new Error("Choisissez une séance passée ou prévue aujourd’hui.");
    const year = await prisma.academicYear.findFirst({ where: { schoolId, isCurrent: true } });
    if (!year || day < year.startDate.toISOString().slice(0,10) || day > year.endDate.toISOString().slice(0,10)) throw new Error("Date hors de l’année scolaire courante.");
    const gate = attendanceGate(day, entry.timeSlot.startTime);
    if (gate.remainingMs > 0) throw new Error(`L’appel est disponible à partir de ${gate.opensAt}, après 15 minutes de cours.`);
    const enrolled = await prisma.enrollment.findMany({ where: { schoolId, classId: entry.classId, academicYearId: year.id, student: { active: true } }, select: { studentId: true } });
    const allowed = new Set(enrolled.map(e => e.studentId));
    if (!rows.length || rows.length !== allowed.size || new Set(rows.map(r => r.studentId)).size !== rows.length || rows.some(r => !allowed.has(r.studentId) || !Object.values(AttendanceStatus).includes(r.status as AttendanceStatus))) throw new Error("Liste des étudiants ou statuts invalides.");
    await prisma.$transaction(async tx => {
      const locked = await tx.teacherLesson.findUnique({ where: { scheduleEntryId_date: { scheduleEntryId: entry.id, date: day } } });
      if (locked) throw new Error("Cet appel est validé et ne peut plus être modifié.");
      await tx.teacherLesson.create({ data: { scheduleEntryId: entry.id, teacherId: teacher.id, date: day } });
      for (const row of rows) {
        const saved = await tx.attendance.upsert({
        where: { studentId_date_classId: { studentId: row.studentId, date, classId: entry.classId } },
        create: { schoolId, studentId: row.studentId, classId: entry.classId, teacherId: teacher.id, subjectId: entry.subjectId, time: entry.timeSlot.startTime, date, status: row.status as AttendanceStatus, justified: row.status === "EXCUSED" },
        update: { teacherId: teacher.id, subjectId: entry.subjectId, time: entry.timeSlot.startTime, status: row.status as AttendanceStatus, justified: row.status === "EXCUSED" },
        });
        await tx.auditLog.create({ data: {
          schoolId, userId: teacher.userId, userRole: "TEACHER",
          action: "TEACHER_SESSION_ATTENDANCE_SAVED", resourceType: "ATTENDANCE",
          resourceId: saved.id,
          details: JSON.stringify({ scheduleEntryId: entry.id, date: day, status: saved.status }),
        } });
        await refreshAttendanceEvents(tx, schoolId, row.studentId, date);
      }
    });

    // Notifier immédiatement les parents et l'élève pour les absences et retards
    const absentOrLate = rows.filter(r => r.status === "ABSENT" || r.status === "LATE");
    if (absentOrLate.length > 0) {
      const affectedStudents = await prisma.student.findMany({
        where: { id: { in: absentOrLate.map(r => r.studentId) } },
        include: { user: true },
      });

      for (const item of absentOrLate) {
        const student = affectedStudents.find(s => s.id === item.studentId);
        if (!student) continue;
        const isAbsent = item.status === "ABSENT";
        const label = isAbsent ? "Absence" : "Retard";

        if (student.userId) {
          await notifyUser({
            schoolId,
            userId: student.userId,
            type: "ATTENDANCE",
            title: `${label} en ${entry.subject.name}`,
            message: `Une ${label.toLowerCase()} a été enregistrée lors du cours du ${day} (${entry.timeSlot.startTime}–${entry.timeSlot.endTime}).`,
            link: `/s/${schoolId}/student/attendance`,
          });
        }

        await notifyParentsOfStudent({
          schoolId,
          studentId: student.id,
          type: "ATTENDANCE",
          title: `Signalement : ${student.firstName} est ${isAbsent ? "absent(e)" : "en retard"}`,
          message: `${student.firstName} ${student.lastName} a été signalé(e) ${isAbsent ? "absent(e)" : "en retard"} en ${entry.subject.name} le ${day}.`,
          link: `/s/${schoolId}/parent/attendance`,
        });
      }
    }

    revalidatePath(`/s/${schoolId}`, "layout");
    revalidatePath(`/s/${schoolId}/student`);
    revalidatePath(`/s/${schoolId}/student/attendance`);
    revalidatePath(`/s/${schoolId}/parent`);
    revalidatePath(`/s/${schoolId}/parent/attendance`);
    return { success: true };
  } catch (error) { return { error: error instanceof Error ? error.message : "Enregistrement impossible." }; }
}

export async function getTeacherSession(schoolId: string, entryId: string, day: string) {
  const teacher = await getTeacherWorkspace(schoolId);
  const entry = teacher?.scheduleEntries.find(e => e.id === entryId);
  if (!teacher || !entry || !/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error("Séance inaccessible.");
  const date = new Date(`${day}T${entry.timeSlot.startTime}:00.000Z`);
  const records = await prisma.attendance.findMany({ where: { schoolId, teacherId: teacher.id, classId: entry.classId, date }, select: { studentId: true, status: true } });
  const locked = await prisma.teacherLesson.findUnique({ where: { scheduleEntryId_date: { scheduleEntryId: entry.id, date: day } } });
  return { records, locked: !!locked, ...attendanceGate(day, entry.timeSlot.startTime) };
}

export async function reportAttendanceError(schoolId: string, attendanceId: string, form: FormData) {
  const teacher = await getTeacherWorkspace(schoolId);
  const message = String(form.get("message") ?? "").trim();
  if (!teacher || !message || message.length > 500) throw new Error("Signalement invalide.");
  await prisma.$transaction(async tx => {
    const row = await tx.attendance.findUnique({
      where: { id: attendanceId, schoolId, teacherId: teacher.id },
      include: { student: true },
    });
    if (!row) throw new Error("Présence inaccessible.");
    const administrators = await tx.membership.findMany({ where: { schoolId, role: "SCHOOL_ADMIN" } });
    await tx.notification.createMany({ data: administrators.map(({ userId }) => ({
      schoolId, userId, type: "ATTENDANCE",
      title: `Erreur d’appel signalée pour ${row.student.firstName} ${row.student.lastName}`,
      message,
      link: `/s/${schoolId}/attendance?classId=${row.classId}&date=${row.date.toISOString().slice(0, 10)}`,
    })) });
    await tx.auditLog.create({ data: {
      schoolId, userId: teacher.userId, userRole: "TEACHER", action: "ATTENDANCE_ERROR_REPORTED",
      resourceType: "ATTENDANCE", resourceId: row.id, details: message,
    } });
  });
  revalidatePath(`/s/${schoolId}/teacher/students`);
}

export async function saveCourseContent(schoolId: string, assignmentId: string, form: FormData) {
  const teacher = await getTeacherWorkspace(schoolId);
  const assignment = teacher?.assignments.find(a => a.id === assignmentId);
  if (!teacher || !assignment) throw new Error("Cours inaccessible.");
  const kind = String(form.get("kind"));
  const title = String(form.get("title") || "").trim().slice(0, 180);
  const body = String(form.get("body") || "").trim().slice(0, 10000);
  const url = String(form.get("url") || "").trim();
  if (!["lecture", "exam", "announcement", "resource", "assignment"].includes(kind) || !title || !body) throw new Error("Complétez le titre et le contenu.");
  if (url && !/^https?:\/\//i.test(url)) throw new Error("Le lien doit commencer par https:// ou http://.");

  await prisma.courseContent.create({ data: { assignmentId, kind, title, body, url: url || null } });

  // Notifications automatiques aux élèves et aux parents selon le type
  const enrollments = await prisma.enrollment.findMany({
    where: { schoolId, classId: assignment.classId, student: { active: true } },
    include: { student: true },
  });

  if (kind === "announcement") {
    for (const enr of enrollments) {
      if (enr.student.userId) {
        await notifyUser({
          schoolId,
          userId: enr.student.userId,
          type: "GENERAL",
          title: `Annonce en ${assignment.subject.name} : ${title}`,
          message: body.length > 180 ? `${body.slice(0, 180)}…` : body,
          link: `/s/${schoolId}/student`,
        });
      }
      await notifyParentsOfStudent({
        schoolId,
        studentId: enr.studentId,
        type: "GENERAL",
        title: `Annonce (${assignment.subject.name} - ${assignment.class.name}) : ${title}`,
        message: body.length > 180 ? `${body.slice(0, 180)}…` : body,
        link: `/s/${schoolId}/parent`,
      });
    }
  } else if (kind === "exam") {
    const today = new Date();
    const defaultDate = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 7);
    await prisma.evaluation.create({
      data: {
        schoolId,
        classId: assignment.classId,
        subjectId: assignment.subjectId,
        title,
        type: "CONTROLE",
        date: defaultDate,
        startTime: "09:00",
        durationMin: 60,
        coefficient: 1.0,
        room: "À préciser",
        instructions: body,
      },
    });

    for (const enr of enrollments) {
      if (enr.student.userId) {
        await notifyUser({
          schoolId,
          userId: enr.student.userId,
          type: "SCHEDULE",
          title: `Contrôle : ${title}`,
          message: `Épreuve de ${assignment.subject.name} programmée.`,
          link: `/s/${schoolId}/student/evaluations`,
        });
      }
      await notifyParentsOfStudent({
        schoolId,
        studentId: enr.studentId,
        type: "SCHEDULE",
        title: `Contrôle programmé : ${title}`,
        message: `Évaluation de ${assignment.subject.name} (${assignment.class.name}).`,
        link: `/s/${schoolId}/parent`,
      });
    }
  } else if (kind === "assignment") {
    const today = new Date();
    const defaultDueDate = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 5, 23, 59);
    await prisma.homework.create({
      data: {
        schoolId,
        classId: assignment.classId,
        subjectId: assignment.subjectId,
        teacherId: teacher.id,
        title,
        description: body,
        dueDate: defaultDueDate,
        fileUrl: url || null,
      },
    });

    for (const enr of enrollments) {
      if (enr.student.userId) {
        await notifyUser({
          schoolId,
          userId: enr.student.userId,
          type: "GENERAL",
          title: `Devoir : ${title}`,
          message: `Devoir en ${assignment.subject.name}.`,
          link: `/s/${schoolId}/student/homework`,
        });
      }
      await notifyParentsOfStudent({
        schoolId,
        studentId: enr.studentId,
        type: "GENERAL",
        title: `Devoir assigné : ${title}`,
        message: `Devoir en ${assignment.subject.name} (${assignment.class.name}).`,
        link: `/s/${schoolId}/parent`,
      });
    }
  } else if (kind === "resource") {
    await prisma.courseMaterial.create({
      data: {
        schoolId,
        classId: assignment.classId,
        subjectId: assignment.subjectId,
        teacherId: teacher.id,
        title,
        description: body,
        fileUrl: url || null,
        fileName: url ? "Support de cours" : null,
      },
    });

    for (const enr of enrollments) {
      if (enr.student.userId) {
        await notifyUser({
          schoolId,
          userId: enr.student.userId,
          type: "GENERAL",
          title: `Nouveau cours : ${title}`,
          message: `Nouveau document partagé en ${assignment.subject.name}.`,
          link: `/s/${schoolId}/student/courses`,
        });
      }
      await notifyParentsOfStudent({
        schoolId,
        studentId: enr.studentId,
        type: "GENERAL",
        title: `Nouveau support de cours : ${title}`,
        message: `Document partagé en ${assignment.subject.name} (${assignment.class.name}).`,
        link: `/s/${schoolId}/parent`,
      });
    }
  }

  revalidatePath(`/s/${schoolId}/teacher`, "layout");
  revalidatePath(`/s/${schoolId}/student/evaluations`);
  revalidatePath(`/s/${schoolId}/student/homework`);
  revalidatePath(`/s/${schoolId}/student/courses`);
  revalidatePath(`/s/${schoolId}/parent`);
}

export async function saveTeacherExam(schoolId: string, assignmentId: string, form: FormData) {
  const teacher = await getTeacherWorkspace(schoolId);
  const assignment = teacher?.assignments.find(a => a.id === assignmentId);
  if (!teacher || !assignment) throw new Error("Cours inaccessible.");

  const title = String(form.get("title") || "").trim().slice(0, 180);
  const type = String(form.get("type") || "CONTROLE").trim();
  const dateStr = String(form.get("date") || "").trim();
  const startTime = String(form.get("startTime") || "").trim();
  const durationMin = Number(form.get("durationMin")) || 60;
  const coefficient = parseFloat(String(form.get("coefficient") || "1"));
  const room = String(form.get("room") || "").trim().slice(0, 80);
  const topics = String(form.get("topics") || "").trim().slice(0, 2000);
  const instructions = String(form.get("instructions") || "").trim().slice(0, 2000);

  if (!title) throw new Error("Le titre de l'évaluation est obligatoire.");
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) throw new Error("Veuillez renseigner une date d'examen valide (AAAA-MM-JJ).");

  const term = await prisma.term.findFirst({
    where: { academicYear: { schoolId, isCurrent: true } },
  });

  const evaluationDate = new Date(`${dateStr}T00:00:00.000Z`);

  await prisma.evaluation.create({
    data: {
      schoolId,
      classId: assignment.classId,
      subjectId: assignment.subjectId,
      termId: term?.id ?? null,
      title,
      type,
      date: evaluationDate,
      startTime: startTime || null,
      durationMin: durationMin > 0 ? durationMin : 60,
      coefficient: !isNaN(coefficient) && coefficient > 0 ? coefficient : 1.0,
      room: room || null,
      topics: topics || null,
      instructions: instructions || null,
    },
  });

  // Notifier les élèves de la classe et leurs parents
  const enrollments = await prisma.enrollment.findMany({
    where: { schoolId, classId: assignment.classId, student: { active: true } },
    include: { student: true },
  });

  for (const enr of enrollments) {
    if (enr.student.userId) {
      await notifyUser({
        schoolId,
        userId: enr.student.userId,
        type: "SCHEDULE",
        title: `Contrôle programmé : ${title}`,
        message: `Épreuve de ${assignment.subject.name} fixée au ${dateStr}${startTime ? ` à ${startTime}` : ""}. Salle: ${room || "À définir"}.`,
        link: `/s/${schoolId}/student/evaluations`,
      });
    }
    await notifyParentsOfStudent({
      schoolId,
      studentId: enr.studentId,
      type: "SCHEDULE",
      title: `Contrôle programmé : ${title}`,
      message: `Épreuve de ${assignment.subject.name} pour ${assignment.class.name} le ${dateStr}${startTime ? ` à ${startTime}` : ""}.`,
      link: `/s/${schoolId}/parent`,
    });
  }

  revalidatePath(`/s/${schoolId}/teacher`, "layout");
  revalidatePath(`/s/${schoolId}/student/evaluations`);
  revalidatePath(`/s/${schoolId}/student`);
  revalidatePath(`/s/${schoolId}/parent`);
  return { success: true };
}

export async function deleteTeacherExam(schoolId: string, assignmentId: string, evaluationId: string) {
  const teacher = await getTeacherWorkspace(schoolId);
  const assignment = teacher?.assignments.find(a => a.id === assignmentId);
  if (!teacher || !assignment) throw new Error("Cours inaccessible.");

  await prisma.evaluation.deleteMany({
    where: {
      id: evaluationId,
      schoolId,
      classId: assignment.classId,
      subjectId: assignment.subjectId,
    },
  });

  revalidatePath(`/s/${schoolId}/teacher`, "layout");
  revalidatePath(`/s/${schoolId}/student/evaluations`);
  revalidatePath(`/s/${schoolId}/parent`);
  return { success: true };
}

export async function saveTeacherHomework(schoolId: string, assignmentId: string, form: FormData) {
  const teacher = await getTeacherWorkspace(schoolId);
  const assignment = teacher?.assignments.find(a => a.id === assignmentId);
  if (!teacher || !assignment) throw new Error("Cours inaccessible.");

  const title = String(form.get("title") || "").trim().slice(0, 180);
  const description = String(form.get("description") || "").trim().slice(0, 10000);
  const dueDateStr = String(form.get("dueDate") || "").trim();
  const dueTime = String(form.get("dueTime") || "23:59").trim();
  const fileUrl = String(form.get("fileUrl") || "").trim();
  const fileName = String(form.get("fileName") || "").trim();

  if (!title) throw new Error("L'intitulé du devoir est obligatoire.");
  if (!dueDateStr) throw new Error("Veuillez indiquer la date limite de remise.");
  if (fileUrl && !/^https?:\/\//i.test(fileUrl)) throw new Error("Le lien doit débuter par https:// ou http://.");

  const dueIso = `${dueDateStr}T${dueTime || "23:59"}:00`;
  const dueDate = new Date(dueIso);
  if (isNaN(dueDate.getTime())) throw new Error("Date limite invalide.");

  await prisma.homework.create({
    data: {
      schoolId,
      classId: assignment.classId,
      subjectId: assignment.subjectId,
      teacherId: teacher.id,
      title,
      description: description || null,
      dueDate,
      fileUrl: fileUrl || null,
      fileName: fileName || (fileUrl ? "Document joint" : null),
    },
  });

  // Notifier les élèves et les parents
  const enrollments = await prisma.enrollment.findMany({
    where: { schoolId, classId: assignment.classId, student: { active: true } },
    include: { student: true },
  });

  for (const enr of enrollments) {
    if (enr.student.userId) {
      await notifyUser({
        schoolId,
        userId: enr.student.userId,
        type: "GENERAL",
        title: `Nouveau devoir : ${title}`,
        message: `Devoir de ${assignment.subject.name} à rendre avant le ${dueDateStr} (${dueTime}).`,
        link: `/s/${schoolId}/student/homework`,
      });
    }
    await notifyParentsOfStudent({
      schoolId,
      studentId: enr.studentId,
      type: "GENERAL",
      title: `Nouveau devoir pour votre enfant : ${title}`,
      message: `Devoir en ${assignment.subject.name} à rendre avant le ${dueDateStr}.`,
      link: `/s/${schoolId}/parent`,
    });
  }

  revalidatePath(`/s/${schoolId}/teacher`, "layout");
  revalidatePath(`/s/${schoolId}/student/homework`);
  revalidatePath(`/s/${schoolId}/student`);
  revalidatePath(`/s/${schoolId}/parent`);
  return { success: true };
}

export async function deleteTeacherHomework(schoolId: string, assignmentId: string, homeworkId: string) {
  const teacher = await getTeacherWorkspace(schoolId);
  const assignment = teacher?.assignments.find(a => a.id === assignmentId);
  if (!teacher || !assignment) throw new Error("Cours inaccessible.");

  await prisma.homework.deleteMany({
    where: {
      id: homeworkId,
      schoolId,
      classId: assignment.classId,
      subjectId: assignment.subjectId,
    },
  });

  revalidatePath(`/s/${schoolId}/teacher`, "layout");
  revalidatePath(`/s/${schoolId}/student/homework`);
  revalidatePath(`/s/${schoolId}/parent`);
  return { success: true };
}

export async function saveTeacherCourseMaterial(schoolId: string, assignmentId: string, form: FormData) {
  const teacher = await getTeacherWorkspace(schoolId);
  const assignment = teacher?.assignments.find(a => a.id === assignmentId);
  if (!teacher || !assignment) throw new Error("Cours inaccessible.");

  const title = String(form.get("title") || "").trim().slice(0, 180);
  const chapter = String(form.get("chapter") || "").trim().slice(0, 180);
  const description = String(form.get("description") || "").trim().slice(0, 10000);
  const fileUrl = String(form.get("fileUrl") || "").trim();
  const fileName = String(form.get("fileName") || "").trim();

  if (!title) throw new Error("Le titre du support de cours est obligatoire.");
  if (fileUrl && !/^https?:\/\//i.test(fileUrl)) throw new Error("Le lien doit débuter par https:// ou http://.");

  await prisma.courseMaterial.create({
    data: {
      schoolId,
      classId: assignment.classId,
      subjectId: assignment.subjectId,
      teacherId: teacher.id,
      title,
      chapter: chapter || null,
      description: description || null,
      fileUrl: fileUrl || null,
      fileName: fileName || (fileUrl ? "Support de cours" : null),
      fileType: fileUrl?.toLowerCase().endsWith(".pdf") ? "application/pdf" : "web",
    },
  });

  // Notifier les élèves et les parents
  const enrollments = await prisma.enrollment.findMany({
    where: { schoolId, classId: assignment.classId, student: { active: true } },
    include: { student: true },
  });

  for (const enr of enrollments) {
    if (enr.student.userId) {
      await notifyUser({
        schoolId,
        userId: enr.student.userId,
        type: "GENERAL",
        title: `Nouveau cours : ${title}`,
        message: `Votre professeur a partagé une ressource en ${assignment.subject.name}${chapter ? ` (${chapter})` : ""}.`,
        link: `/s/${schoolId}/student/courses`,
      });
    }
    await notifyParentsOfStudent({
      schoolId,
      studentId: enr.studentId,
      type: "GENERAL",
      title: `Nouveau cours pour votre enfant : ${title}`,
      message: `Ressource partagée en ${assignment.subject.name} (${assignment.class.name})${chapter ? ` - ${chapter}` : ""}.`,
      link: `/s/${schoolId}/parent`,
    });
  }

  revalidatePath(`/s/${schoolId}/teacher`, "layout");
  revalidatePath(`/s/${schoolId}/student/courses`);
  revalidatePath(`/s/${schoolId}/student`);
  revalidatePath(`/s/${schoolId}/parent`);
  return { success: true };
}

export async function deleteTeacherCourseMaterial(schoolId: string, assignmentId: string, materialId: string) {
  const teacher = await getTeacherWorkspace(schoolId);
  const assignment = teacher?.assignments.find(a => a.id === assignmentId);
  if (!teacher || !assignment) throw new Error("Cours inaccessible.");

  await prisma.courseMaterial.deleteMany({
    where: {
      id: materialId,
      schoolId,
      classId: assignment.classId,
      subjectId: assignment.subjectId,
    },
  });

  revalidatePath(`/s/${schoolId}/teacher`, "layout");
  revalidatePath(`/s/${schoolId}/student/courses`);
  revalidatePath(`/s/${schoolId}/parent`);
  return { success: true };
}

export async function setCourseTarget(schoolId: string, assignmentId: string, form: FormData) {
  const teacher = await getTeacherWorkspace(schoolId);
  if (!teacher?.assignments.some(a => a.id === assignmentId)) throw new Error("Cours inaccessible.");
  const plannedSessions = Number(form.get("plannedSessions"));
  if (!Number.isInteger(plannedSessions) || plannedSessions < 1 || plannedSessions > 1000) throw new Error("Volume invalide.");
  await prisma.teacherAssignment.update({ where: { id: assignmentId }, data: { plannedSessions } });
  revalidatePath(`/s/${schoolId}/teacher`, "layout");
}
