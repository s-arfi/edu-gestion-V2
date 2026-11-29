import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { refreshAttendanceEvents } from "../src/lib/attendance-events";

const db = new PrismaClient();

async function main() {
  const schoolId = process.argv[2];
  if (!schoolId || !await db.school.findUnique({ where: { id: schoolId }, select: { id: true } })) {
    throw new Error("Indiquez l’identifiant d’un établissement.");
  }
  const years = await db.academicYear.findMany({ where: { schoolId } });
  for (const year of years) {
    const start = new Date(year.startDate.toISOString().slice(0, 10));
    const end = new Date(`${year.endDate.toISOString().slice(0, 10)}T23:59:59.999Z`);
    const [records, alerts] = await Promise.all([
      db.attendance.findMany({
        where: { schoolId, date: { gte: start, lte: end } },
        distinct: ["studentId"], orderBy: { date: "desc" },
        select: { studentId: true, date: true },
      }),
      db.attendanceEvent.findMany({
        where: { schoolId, academicYearId: year.id, resolvedAt: null },
        distinct: ["studentId"], select: { studentId: true },
      }),
    ]);
    const students = new Map(alerts.map(alert => [alert.studentId, start]));
    for (const record of records) students.set(record.studentId, record.date);
    for (const [studentId, date] of students) {
      await db.$transaction(tx => refreshAttendanceEvents(tx, schoolId, studentId, date, year.id));
    }
    console.log(`${year.name} · ${students.size} dossiers recalculés`);
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => db.$disconnect());
