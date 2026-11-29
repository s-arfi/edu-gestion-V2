import { requireSchoolAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  Badge,
  Card,
  Field,
  Input,
  PageHeader,
  Select,
  Table,
  Td,
  Th,
  EmptyState,
} from "@/components/ui";
import { AttendanceLive } from "@/components/attendance-live";
import { correctAttendanceAction, reviewAttendanceJustificationAction } from "@/app/actions/attendance";
import { AttendanceScan } from "@/components/attendance-scan";
import { AutoFilterForm } from "@/components/auto-filter-form";
import { schoolTrail } from "@/components/breadcrumbs";
import { ExportMenu } from "@/components/export-menu";
import { GuidedEmpty } from "@/components/guided-empty";
import { buildQuery } from "@/lib/list-query";
import { formatDate, fullName } from "@/lib/utils";
import type { AttendanceStatus } from "@prisma/client";

export default async function AttendancePage({
  params,
  searchParams,
}: {
  params: Promise<{ schoolId: string }>;
  searchParams: Promise<{ classId?: string; date?: string }>;
}) {
  const { schoolId } = await params;
  const sp = await searchParams;
  const { school, role, user } = await requireSchoolAccess(schoolId, ["SCHOOL_ADMIN", "TEACHER"]);

  const year = await prisma.academicYear.findFirst({
    where: { schoolId, isCurrent: true },
  });
  const classes = await prisma.class.findMany({
    where: {
      schoolId,
      ...(role === "TEACHER" ? { scheduleEntries: { some: { teacher: { userId: user.id } } } } : {}),
    },
    orderBy: { name: "asc" },
  });

  const classId = classes.find(item => item.id === sp.classId)?.id ?? classes[0]?.id;
  const dateStr = sp.date || new Date().toISOString().slice(0, 10);
  const date = new Date(dateStr);
  date.setHours(12, 0, 0, 0);
  const selectedDayStart = new Date(`${dateStr}T00:00:00.000Z`);
  const selectedDayEnd = new Date(`${dateStr}T23:59:59.999Z`);
  const showSelectedDay = role === "SCHOOL_ADMIN" && Boolean(sp.date && classId) &&
    Number.isFinite(selectedDayStart.getTime());

  const students =
    classId && year
      ? await prisma.student.findMany({
          where: {
            schoolId,
            enrollments: { some: { classId, academicYearId: year.id } },
          },
          orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
        })
      : [];

  const existing = classId
    ? await prisma.attendance.findMany({
        where: { schoolId, classId, date },
      })
    : [];
  const byStudent = new Map(existing.map((a) => [a.studentId, a]));

  const recent = await prisma.attendance.findMany({
    where: {
      schoolId,
      ...(role === "TEACHER" ? { teacher: { userId: user.id } } : {}),
      ...(showSelectedDay ? { classId, date: { gte: selectedDayStart, lte: selectedDayEnd } }
        : { status: { in: ["ABSENT", "LATE", "EXCUSED"] } }),
    },
    include: { student: true, class: true },
    orderBy: { date: "desc" },
    take: showSelectedDay ? undefined : 20,
  });

  const selectedClass = classes.find((c) => c.id === classId);
  const exportQs = buildQuery(
    {},
    {
      classId: classId || undefined,
      date: dateStr || undefined,
    }
  );

  const pendingJustifications = role === "SCHOOL_ADMIN" ? await prisma.attendance.findMany({
    where: {
      schoolId,
      justificationStatus: "EN_ATTENTE_VALIDATION",
    },
    include: { student: true, class: true, subject: true },
    orderBy: { date: "desc" },
  }) : [];
  const activeAlerts = role === "SCHOOL_ADMIN" && year ? await prisma.attendanceEvent.findMany({
    where: { schoolId, academicYearId: year.id, studentId: { in: students.map(student => student.id) }, resolvedAt: null,
      type: { in: ["ATTENDANCE_PATTERN", "ATTENDANCE_THRESHOLD", "EXAM_INELIGIBLE"] } },
    orderBy: { occurredAt: "desc" },
  }) : [];
  const studentNames = new Map(students.map(student => [student.id, fullName(student.firstName, student.lastName)]));

  return (
    <div>
      <PageHeader
        title="Présences et absences"
        description="Pointage quotidien par classe et validation des justificatifs d'absence."
        breadcrumbs={schoolTrail(
          schoolId,
          { label: "Présences", path: "/attendance" },
          selectedClass?.name
        )}
        actions={
          classId ? (
            <ExportMenu
              csvHref={`/s/${schoolId}/export/attendance${exportQs}`}
              pdfHref={`/s/${schoolId}/export/attendance/print${exportQs}`}
            />
          ) : undefined
        }
      />

      {activeAlerts.length > 0 && <Card>
        <h2 className="font-semibold">Alertes d’assiduité de la classe</h2>
        <ul className="list-inside list-disc">
          {activeAlerts.map(alert => <li key={alert.id}>{studentNames.get(alert.studentId)} · {alert.label}</li>)}
        </ul>
      </Card>}
      {/* Section validation des justificatifs d'absences */}
      {pendingJustifications.length > 0 && (
        <div className="mb-8 rounded-xl border border-amber-200 bg-amber-50/60 p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="text-xl"></span>
              <div>
                <h3 className="font-bold text-sm text-amber-900">
                  Justificatifs d&apos;absence en attente de validation ({pendingJustifications.length})
                </h3>
                <p className="text-xs text-amber-800">
                  Examinez les pièces jointes confidentielles et validez ou refusez la justification.
                </p>
              </div>
            </div>
          </div>

          <div className="divide-y divide-amber-200/70 bg-white rounded-xl border border-amber-200 overflow-hidden shadow-xs">
            {pendingJustifications.map((item) => (
              <div
                key={item.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-amber-50/30 transition"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-[#002b5b]">
                      {fullName(item.student.firstName, item.student.lastName)}
                    </span>
                    <span className="text-xs rounded-lg border border-line bg-[#f4f8fc] px-2 py-0.5 font-bold text-[#002b5b]">
                      {item.class.name}
                    </span>
                  </div>
                  <p className="text-xs text-[#4b6485] mt-0.5">
                    Absence du {formatDate(item.date)} ({item.time || "08h00 - 10h00"}) · {item.subject?.name || "Matière"}
                  </p>
                  <p className="text-xs text-[#002b5b] font-semibold mt-1">
                    Motif : {item.justificationType || "Certificat médical"}
                    {item.justificationComment ? ` (${item.justificationComment})` : ""}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {item.justificationFile && (
                    <a
                      href={`/api/s/${schoolId}/attendance/${item.id}/file`}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-xl border border-line bg-white px-3 py-1.5 text-xs font-semibold text-[#002b5b] hover:bg-[#f4f8fc] transition inline-flex items-center gap-1.5 shadow-xs"
                    >
                      <span>Voir la pièce</span>
                    </a>
                  )}

                  <form
                    action={async () => {
                      "use server";
                      await reviewAttendanceJustificationAction(schoolId, item.id, "APPROVE");
                    }}
                  >
                    <button
                      type="submit"
                      className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 transition cursor-pointer"
                    >
                       Valider
                    </button>
                  </form>

                  <form
                    action={async () => {
                      "use server";
                      await reviewAttendanceJustificationAction(
                        schoolId,
                        item.id,
                        "REJECT",
                        "Pièce non recevable ou illisible"
                      );
                    }}
                  >
                    <button
                      type="submit"
                      className="rounded-xl bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-rose-700 transition cursor-pointer"
                    >
                       Refuser
                    </button>
                  </form>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {!year ? (
        <div className="mb-6">
          <GuidedEmpty
            message="Aucune année scolaire courante. Configurez-en une pour pointer les présences."
            actionHref={`/s/${schoolId}/years`}
            actionLabel="Configurer l'année"
          />
        </div>
      ) : classes.length === 0 ? (
        <div className="mb-6">
          <GuidedEmpty
            message="Aucune classe disponible. Créez une classe puis inscrivez des élèves."
            actionHref={`/s/${schoolId}/admissions`}
            actionLabel="Créer une classe"
          />
        </div>
      ) : (
        <Card className="mb-6">
          <AutoFilterForm className="grid gap-3 sm:grid-cols-2">
            <Field label="Classe">
              <Select name="classId" defaultValue={classId}>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Date">
              <Input name="date" type="date" defaultValue={dateStr} />
            </Field>
          </AutoFilterForm>
        </Card>
      )}

      <div className="grid gap-6 xl:grid-cols-[1.35fr_0.65fr] xl:gap-8">
        <div className="min-w-0 space-y-6">
          {!year || classes.length === 0 ? (
            <Card>
              <EmptyState message="Sélectionnez une année et une classe pour commencer." />
            </Card>
          ) : students.length === 0 ? (
            <Card>
              <GuidedEmpty
                message="Aucun élève inscrit dans cette classe pour l'année courante."
                actionHref={`/s/${schoolId}/students`}
                actionLabel="Gérer les élèves"
              />
            </Card>
          ) : (
            <>
              <AttendanceLive
                key={`live-${classId}-${dateStr}`}
                schoolId={schoolId}
                classId={classId!}
                className={selectedClass?.name || "Classe"}
                dateStr={dateStr}
                dateLabel={formatDate(date)}
                students={students.map((s) => {
                  const current = byStudent.get(s.id);
                  return {
                    id: s.id,
                    name: fullName(s.firstName, s.lastName),
                    status: (current?.status || "PRESENT") as AttendanceStatus,
                    reason: current?.reason || "",
                  };
                })}
              />
              <AttendanceScan
                key={`scan-${classId}-${dateStr}`}
                schoolId={schoolId}
                schoolName={school.name}
                classId={classId!}
                className={selectedClass?.name || "Classe"}
                dateStr={dateStr}
                dateLabel={formatDate(date)}
                students={students.map((s) => ({
                  id: s.id,
                  name: fullName(s.firstName, s.lastName),
                }))}
              />
            </>
          )}
        </div>

        <div>
          <h2 className="mb-3 font-semibold">{showSelectedDay ? "Appels de la journée" : "Historique récent"}</h2>
          {recent.length === 0 ? (
            <EmptyState message="Aucune absence récente." />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Date</Th>
                  <Th>Élève</Th>
                  <Th>Statut</Th>
                  {role === "SCHOOL_ADMIN" && <Th>Actions</Th>}
                </tr>
              </thead>
              <tbody>
                {recent.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/60 transition">
                    <Td className="text-xs font-semibold text-[#4b6485]">{formatDate(a.date)}</Td>
                    <Td>
                      <div className="font-bold text-sm text-[#002b5b]">
                        {fullName(a.student.firstName, a.student.lastName)}
                      </div>
                      <div className="text-xs text-[#4b6485]">
                        {a.class.name}
                      </div>
                    </Td>
                    <Td>
                      <Badge
                        tone={
                          a.status === "ABSENT"
                            ? "danger"
                            : a.status === "LATE"
                              ? "warning"
                              : "neutral"
                        }
                      >
                        {{ PRESENT: "Présent", ABSENT: "Absent", LATE: "Retard", EXCUSED: "Excusé" }[a.status]}
                      </Badge>
                    </Td>
                    {role === "SCHOOL_ADMIN" && <Td>
                      <details>
                        <summary>Corriger</summary>
                        <form className="grid gap-2" action={correctAttendanceAction.bind(null, schoolId, a.id)}>
                          <select name="status" aria-label="Nouveau statut" defaultValue={a.status}>
                            <option value="PRESENT">Présent</option>
                            <option value="ABSENT">Absent</option>
                            <option value="LATE">Retard</option>
                            <option value="EXCUSED">Absence justifiée</option>
                          </select>
                          <input name="reason" aria-label="Motif de correction" placeholder="Motif" required maxLength={500} />
                          <button type="submit">Enregistrer la correction</button>
                        </form>
                      </details>
                      {["JUSTIFIE_VALIDE", "JUSTIFIE_REFUSE"].includes(a.justificationStatus) && <details>
                        <summary>Réexaminer le justificatif</summary>
                        <form className="grid gap-2" action={async form => {
                          "use server";
                          const result = await reviewAttendanceJustificationAction(schoolId, a.id,
                            form.get("decision") === "APPROVE" ? "APPROVE" : "REJECT",
                            String(form.get("rejectionReason") ?? ""));
                          if (!result.success) throw new Error(result.error);
                        }}>
                          <input name="rejectionReason" aria-label="Motif du refus" placeholder="Motif en cas de refus" />
                          <button name="decision" value="APPROVE">Accepter</button>
                          <button name="decision" value="REJECT">Refuser</button>
                        </form>
                      </details>}
                    </Td>}
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </div>
      </div>
    </div>
  );
}
