import { requireSchoolAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { EmptyState, PageHeader } from "@/components/ui";
import { fullName } from "@/lib/utils";
import { AbsenceSummary } from "@/components/absence-summary";
import { absenceSummary } from "@/lib/absence-policy";
import {
  ParentAttendanceClient,
  type ParentAttendanceItem,
  type ParentChildInfo,
} from "@/components/parent-attendance-client";

export default async function ParentAttendancePage({
  params,
}: {
  params: Promise<{ schoolId: string }>;
}) {
  const { schoolId } = await params;
  const { user } = await requireSchoolAccess(schoolId, ["PARENT", "SCHOOL_ADMIN"]);

  const parent = await prisma.parent.findFirst({
    where: { schoolId, userId: user.id },
    include: {
      children: {
        where: { student: { schoolId } },
        include: {
          student: {
            include: {
              enrollments: {
                include: { class: true },
                orderBy: { createdAt: "desc" },
                take: 1,
              },
            },
          },
        },
      },
    },
  });

  if (!parent || parent.children.length === 0) {
    return <EmptyState message="Aucun enfant rattaché à ce compte parent." />;
  }

  const children = parent.children.map((c) => c.student);
  const studentIds = children.map((s) => s.id);
  const year = await prisma.academicYear.findFirst({ where: { schoolId, isCurrent: true } });
  const alerts = year ? await prisma.attendanceEvent.findMany({
    where: { schoolId, academicYearId: year.id, studentId: { in: studentIds }, resolvedAt: null },
    orderBy: { occurredAt: "desc" },
  }) : [];

  const childrenList: ParentChildInfo[] = children.map((c) => ({
    id: c.id,
    firstName: c.firstName,
    lastName: c.lastName,
    className: c.enrollments[0]?.class.name || "Classe inconnue",
  }));

  const attendances = await prisma.attendance.findMany({
    where: {
      schoolId,
      studentId: { in: studentIds },
      status: { in: ["ABSENT", "LATE", "EXCUSED"] },
    },
    include: {
      student: {
        include: {
          enrollments: {
            include: { class: true },
            take: 1,
            orderBy: { createdAt: "desc" },
          },
        },
      },
      class: true,
      subject: true,
    },
    orderBy: { date: "desc" },
  });

  const initialRows: ParentAttendanceItem[] = attendances.map((a) => {
    let justificationStatus = a.justificationStatus || "NON_JUSTIFIE";
    if (justificationStatus === "NON_JUSTIFIE" && (a.justified || a.status === "EXCUSED")) {
      justificationStatus = "JUSTIFIE_VALIDE";
    }

    return {
      id: a.id,
      studentId: a.studentId,
      studentName: fullName(a.student.firstName, a.student.lastName),
      className: a.class?.name || a.student.enrollments[0]?.class.name || "Classe",
      date: a.date.toISOString(),
      time: a.time,
      status: a.status as "ABSENT" | "LATE" | "EXCUSED",
      subjectName: a.subject?.name || "Appel général / Session",
      reason: a.reason,
      justified: a.justified || a.status === "EXCUSED" || justificationStatus === "JUSTIFIE_VALIDE",
      justificationStatus,
      justificationType: a.justificationType,
      justificationComment: a.justificationComment,
      hasFile: Boolean(a.justificationFile),
      rejectionReason: a.rejectionReason,
    };
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Assiduité & Justification des absences"
        description="Suivez l'assiduité de vos enfants et transmettez vos justificatifs médicaux ou familiaux directement à la scolarité."
      />

      {year && children.map(child => (
        <AbsenceSummary key={child.id} name={fullName(child.firstName, child.lastName)}
          alerts={alerts.filter(alert => alert.studentId === child.id)}
          summary={absenceSummary(attendances.filter(row => row.studentId === child.id &&
            row.date.toISOString().slice(0, 10) >= year.startDate.toISOString().slice(0, 10) &&
            row.date.toISOString().slice(0, 10) <= year.endDate.toISOString().slice(0, 10),
          ))} />
      ))}
      <ParentAttendanceClient
        schoolId={schoolId}
        initialRows={initialRows}
        childrenList={childrenList}
      />
    </div>
  );
}
