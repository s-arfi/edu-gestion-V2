import { requireSchoolAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getStudentForUser } from "@/lib/student";
import { EmptyState, PageHeader } from "@/components/ui";
import { AbsenceSummary } from "@/components/absence-summary";
import { absenceSummary } from "@/lib/absence-policy";
import { StudentJustificationForm } from "@/components/student-justification-form";
import {
  StudentAttendanceTable,
  AttendanceRowItem,
} from "@/components/student-attendance-table";

export default async function StudentAbsencesPage({
  params,
}: {
  params: Promise<{ schoolId: string }>;
}) {
  const { schoolId } = await params;
  const { user } = await requireSchoolAccess(schoolId, ["STUDENT", "SCHOOL_ADMIN"]);

  const student = await getStudentForUser(schoolId, user);
  if (!student) {
    return <EmptyState message="Aucun dossier élève associé." />;
  }

  const year = await prisma.academicYear.findFirst({ where: { schoolId, isCurrent: true } });
  const alerts = year ? await prisma.attendanceEvent.findMany({
    where: { schoolId, academicYearId: year.id, studentId: student.id, resolvedAt: null },
    orderBy: { occurredAt: "desc" },
  }) : [];
  const absences = await prisma.attendance.findMany({
    where: {
      schoolId,
      studentId: student.id,
      status: { in: ["ABSENT", "EXCUSED", "LATE"] },
    },
    include: {
      subject: true,
      teacher: true,
      class: true,
    },
    orderBy: { date: "desc" },
  });

  const formattedAbsences: AttendanceRowItem[] = absences.map((a) => {
    let justificationStatus = a.justificationStatus || "NON_JUSTIFIE";
    if (justificationStatus === "NON_JUSTIFIE" && (a.justified || a.status === "EXCUSED")) {
      justificationStatus = "JUSTIFIE_VALIDE";
    }

    return {
      id: a.id,
      date: a.date.toISOString(),
      time: a.time,
      status: a.status,
      justified: a.justified || a.status === "EXCUSED" || justificationStatus === "JUSTIFIE_VALIDE",
      justificationStatus,
      justificationType: a.justificationType,
      justificationComment: a.justificationComment,
      rejectionReason: a.rejectionReason,
      hasFile: Boolean(a.justificationFile),
      reason: a.reason,
      subjectName:
        a.subject?.name || a.teacher?.specialty || "Cours non précisé",
    };
  });

  const justifiable = formattedAbsences.filter(row => row.status === "ABSENT" && !row.justified &&
    ["NON_JUSTIFIE", "JUSTIFIE_REFUSE"].includes(row.justificationStatus ?? "")).map(row => ({
    id: row.id,
    label: [new Date(row.date).toLocaleDateString("fr-FR", { timeZone: "UTC" }), row.time, row.subjectName]
      .filter(Boolean).join(" · "),
    rejectionReason: row.rejectionReason,
  }));

  return (
    <div className="space-y-8">
      <PageHeader
        title="Mes Absences"
        description="Consultez vos absences, vos retards et le traitement de vos justificatifs."
      />

      {year && <AbsenceSummary alerts={alerts} summary={absenceSummary(absences.filter(
        row => row.date.toISOString().slice(0, 10) >= year.startDate.toISOString().slice(0, 10) &&
          row.date.toISOString().slice(0, 10) <= year.endDate.toISOString().slice(0, 10),
      ))} />}

      <StudentJustificationForm schoolId={schoolId} absences={justifiable} />
      <StudentAttendanceTable
        schoolId={schoolId}
        initialAbsences={formattedAbsences}
      />
    </div>
  );
}
