import type { Prisma } from "@prisma/client";

export async function attendanceReadScope(
  db: Prisma.TransactionClient,
  schoolId: string,
  studentId: string,
  user: { id: string; globalRole: string },
) {
  const student = await db.student.findUnique({
    where: { id: studentId, schoolId },
    select: { userId: true, parentLinks: { select: { parent: { select: { userId: true, schoolId: true } } } } },
  });
  if (!student) return null;
  const scope = { schoolId, studentId };
  if (user.globalRole === "SUPER_ADMIN") return scope;

  const memberships = await db.membership.findMany({ where: { userId: user.id, schoolId }, select: { role: true } });
  const roles = new Set(memberships.map(membership => membership.role));
  if (roles.has("SCHOOL_ADMIN") || (roles.has("STUDENT") && student.userId === user.id) ||
      (roles.has("PARENT") && student.parentLinks.some(
        link => link.parent.schoolId === schoolId && link.parent.userId === user.id,
      ))) return scope;
  if (!roles.has("TEACHER")) return null;

  const teacher = await db.teacher.findFirst({
    where: { schoolId, userId: user.id, active: true },
    select: { id: true },
  });
  if (!teacher || !await db.attendance.findFirst({
    where: { ...scope, teacherId: teacher.id }, select: { id: true },
  })) return null;
  return { ...scope, teacherId: teacher.id };
}
