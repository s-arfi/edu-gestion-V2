import { cache } from "react";
import { requireSchoolAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const getTeacherWorkspace = cache(async (schoolId: string) => {
  const { user } = await requireSchoolAccess(schoolId, ["TEACHER", "SCHOOL_ADMIN"]);
  const teacher = await prisma.teacher.findFirst({
    where: { schoolId, userId: user.id, active: true },
    include: {
      assignments: { include: { class: true, subject: true, contents: { orderBy: { createdAt: "desc" } } }, orderBy: { class: { name: "asc" } } },
      scheduleEntries: { include: { class: true, subject: true, timeSlot: true, room: true }, orderBy: [{ dayOfWeek: "asc" }, { timeSlot: { order: "asc" } }] },
    },
  });
  return teacher;
});

export async function getTeacherData(schoolId: string) {
  const teacher = await getTeacherWorkspace(schoolId);
  if (!teacher) return null;
  const year = await prisma.academicYear.findFirst({ where: { schoolId, isCurrent: true } });
  const classIds = [...new Set(teacher.assignments.map(a => a.classId))];
  const assignmentPairs = teacher.assignments.map(a => ({ classId: a.classId, subjectId: a.subjectId }));

  const [enrollments, lessons, evaluations, homeworks, courseMaterials] = await Promise.all([
    year ? prisma.enrollment.findMany({ where: { schoolId, classId: { in: classIds }, academicYearId: year.id, student: { active: true } }, include: { student: true, class: true }, orderBy: { student: { lastName: "asc" } } }) : [],
    prisma.teacherLesson.findMany({ where: { teacherId: teacher.id, ...(year ? { date: { gte: year.startDate.toISOString().slice(0, 10), lte: year.endDate.toISOString().slice(0, 10) } } : { id: { in: [] } }) } }),
    prisma.evaluation.findMany({
      where: {
        schoolId,
        OR: assignmentPairs.length ? assignmentPairs.map(p => ({ classId: p.classId, subjectId: p.subjectId })) : [{ id: "none" }],
      },
      include: {
        subject: true,
        class: true,
      },
      orderBy: { date: "desc" },
    }),
    prisma.homework.findMany({
      where: {
        schoolId,
        OR: assignmentPairs.length ? assignmentPairs.map(p => ({ classId: p.classId, subjectId: p.subjectId })) : [{ id: "none" }],
      },
      include: {
        subject: true,
        class: true,
        submissions: {
          select: { id: true, studentId: true, status: true, submittedAt: true },
        },
      },
      orderBy: { dueDate: "desc" },
    }),
    prisma.courseMaterial.findMany({
      where: {
        schoolId,
        OR: assignmentPairs.length ? assignmentPairs.map(p => ({ classId: p.classId, subjectId: p.subjectId })) : [{ id: "none" }],
      },
      include: {
        subject: true,
        class: true,
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);
  return { teacher, year, enrollments, lessons, evaluations, homeworks, courseMaterials };
}
