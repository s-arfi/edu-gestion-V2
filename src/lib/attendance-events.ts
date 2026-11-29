import type { Prisma } from "@prisma/client";
import { absenceIncidents } from "./absence-incidents";
import { absenceSummary } from "./absence-policy";

export async function refreshAttendanceEvents(
  db: Prisma.TransactionClient,
  schoolId: string,
  studentId: string,
  date: Date,
  academicYearId?: string,
) {
  const day = new Date(date.toISOString().slice(0, 10));
  const year = await db.academicYear.findFirst({
    where: { id: academicYearId, schoolId, startDate: { lte: day }, endDate: { gte: day } },
    orderBy: [{ isCurrent: "desc" }, { startDate: "desc" }],
  });
  if (!year) return;
  const scope = { schoolId, academicYearId: year.id, studentId };
  const start = new Date(year.startDate.toISOString().slice(0, 10));
  const end = new Date(year.endDate.toISOString().slice(0, 10));
  end.setUTCDate(end.getUTCDate() + 1);
  const rows = await db.attendance.findMany({
    where: { schoolId, studentId, date: { gte: start, lt: end } },
  });
  const summary = absenceSummary(rows);
  const alerts = absenceIncidents(rows).map(incident => ({
    ...incident,
    type: "ATTENDANCE_PATTERN",
  }));
  for (const threshold of summary.reachedThresholds) {
    alerts.push({
      key: `threshold:${threshold}`,
      label: `Seuil de pénalité de ${threshold} % atteint`,
      date,
      type: "ATTENDANCE_THRESHOLD",
    });
  }
  if (!summary.eligible) alerts.push({
    key: "exam-ineligible",
    label: "Seuil d’éligibilité aux examens dépassé",
    date,
    type: "EXAM_INELIGIBLE",
  });
  await db.attendanceEvent.updateMany({
    where: {
      ...scope, resolvedAt: null,
      type: { in: ["ATTENDANCE_PATTERN", "ATTENDANCE_THRESHOLD", "EXAM_INELIGIBLE"] },
      key: { notIn: alerts.map(alert => alert.key) },
    },
    data: { resolvedAt: new Date() },
  });
  for (const alert of alerts) {
    await db.attendanceEvent.upsert({
      where: { schoolId_academicYearId_studentId_key: { ...scope, key: alert.key } },
      create: { ...scope, key: alert.key, type: alert.type, label: alert.label, occurredAt: alert.date },
      update: { resolvedAt: null },
    });
  }
}
