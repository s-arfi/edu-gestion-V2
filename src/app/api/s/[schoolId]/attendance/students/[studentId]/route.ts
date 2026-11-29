import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { absenceSummary } from "@/lib/absence-policy";
import { attendanceReadScope } from "@/lib/attendance-access";

const headers = { "Cache-Control": "private, no-store" };

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ schoolId: string; studentId: string }> },
) {
  const { schoolId, studentId } = await params;
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Authentification requise." }, { status: 401, headers });

  const scope = await attendanceReadScope(prisma, schoolId, studentId, user);
  if (!scope) return Response.json({ error: "Dossier introuvable." }, { status: 404, headers });
  const teacherOnly = "teacherId" in scope;
  const year = await prisma.academicYear.findFirst({ where: { schoolId, isCurrent: true } });
  if (!year) return Response.json({ year: null, records: [], alerts: [], summary: null }, { headers });

  const records = await prisma.attendance.findMany({
    where: { ...scope, date: {
      gte: new Date(year.startDate.toISOString().slice(0, 10)),
      lte: new Date(`${year.endDate.toISOString().slice(0, 10)}T23:59:59.999Z`),
    } },
    select: {
      id: true, date: true, time: true, status: true, justified: true,
      justificationStatus: true, subject: { select: { name: true } },
    },
    orderBy: { date: "desc" },
  });
  const alerts = teacherOnly ? [] : await prisma.attendanceEvent.findMany({
    where: { schoolId, studentId, academicYearId: year.id, resolvedAt: null },
    select: { id: true, type: true, label: true, occurredAt: true },
    orderBy: { occurredAt: "desc" },
  });
  return Response.json({
    year: { id: year.id, name: year.name },
    records,
    alerts,
    summary: teacherOnly ? null : absenceSummary(records),
  }, { headers });
}
