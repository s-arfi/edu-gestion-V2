import Link from "next/link";
import { getTeacherData } from "@/lib/teacher";
import { TeacherPortal } from "@/components/teacher-portal";
import { Button, Card, EmptyState } from "@/components/ui";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { absenceIncidents } from "@/lib/absence-incidents";
import { reportAttendanceError } from "@/app/actions/teacher";

export async function TeacherView({ schoolId, section = "dashboard", assignmentId }: { schoolId: string; section?: string; assignmentId?: string }) {
  if (!["dashboard", "calendar", "courses", "students"].includes(section)) notFound();
  const data = await getTeacherData(schoolId);
  if (!data) {
    return (
      <div className="mx-auto max-w-2xl py-12 px-4 space-y-4">
        <EmptyState message="Aucun profil professeur actif n’est lié à ce compte." />
        <Card className="p-6 text-center space-y-3">
          <p className="text-sm font-semibold text-[#002b5b]">
            Vous êtes connecté avec un compte Administrateur.
          </p>
          <p className="text-xs text-[#4b6485]">
            Pour tester et utiliser l&apos;interface Professeur (gestion des cours, appel, examens et devoirs), connectez-vous avec le compte enseignant de démonstration :
          </p>
          <div className="inline-block rounded-xl bg-[#f4f8fc] border border-line p-3 text-xs font-mono text-[#002b5b]">
            <strong>Email :</strong> prof@ecole-demo.fr &nbsp;|&nbsp; <strong>Mot de passe :</strong> demo123
          </div>
          <div className="pt-2 flex flex-wrap justify-center gap-2">
            <Link href={`/s/${schoolId}`}>
              <Button variant="secondary" className="text-xs">
                ← Retour au Tableau de bord
              </Button>
            </Link>
            <Link href="/login">
              <Button className="text-xs">
                Se connecter en tant que Professeur &rarr;
              </Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }
  const { teacher, year, enrollments, lessons, evaluations = [], homeworks = [], courseMaterials = [] } = data;
  const attendance = section === "students" && year ? await prisma.attendance.findMany({
    where: { schoolId, teacherId: teacher.id, date: {
      gte: new Date(year.startDate.toISOString().slice(0, 10)),
      lte: new Date(`${year.endDate.toISOString().slice(0, 10)}T23:59:59.999Z`),
    } },
    include: { student: true, subject: true },
    orderBy: { date: "desc" },
  }) : [];
  const byStudent = new Map<string, typeof attendance>();
  for (const row of attendance) {
    if (!byStudent.has(row.studentId)) byStudent.set(row.studentId, []);
    byStudent.get(row.studentId)?.push(row);
  }
  if (assignmentId && !teacher.assignments.some(a => a.id === assignmentId)) notFound();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Casablanca", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

  const formattedCourses = teacher.assignments.map(a => {
    const courseEvals = evaluations
      .filter(ev => ev.classId === a.classId && ev.subjectId === a.subjectId)
      .map(ev => ({
        id: ev.id,
        title: ev.title,
        type: ev.type,
        date: ev.date.toISOString().slice(0, 10),
        startTime: ev.startTime,
        durationMin: ev.durationMin,
        coefficient: ev.coefficient,
        room: ev.room,
        instructions: ev.instructions,
        topics: ev.topics,
      }));

    const courseHws = homeworks
      .filter(h => h.classId === a.classId && h.subjectId === a.subjectId)
      .map(h => ({
        id: h.id,
        title: h.title,
        description: h.description,
        dueDate: h.dueDate.toISOString(),
        fileUrl: h.fileUrl,
        fileName: h.fileName,
        submissionsCount: h.submissions?.length || 0,
      }));

    const courseMats = courseMaterials
      .filter(m => m.classId === a.classId && m.subjectId === a.subjectId)
      .map(m => ({
        id: m.id,
        title: m.title,
        chapter: m.chapter,
        description: m.description,
        fileUrl: m.fileUrl,
        fileName: m.fileName,
        createdAt: m.createdAt.toISOString().slice(0, 10),
      }));

    return {
      id: a.id,
      classId: a.classId,
      className: a.class.name,
      level: a.class.level,
      subjectId: a.subjectId,
      subject: a.subject.name,
      planned: a.plannedSessions,
      contents: a.contents.map(c => ({
        id: c.id,
        kind: c.kind,
        title: c.title,
        body: c.body,
        url: c.url,
        date: c.createdAt.toISOString().slice(0, 10),
      })),
      evaluations: courseEvals,
      homeworks: courseHws,
      courseMaterials: courseMats,
    };
  });

  return (
    <>
    <TeacherPortal
      schoolId={schoolId}
      section={section}
      assignmentId={assignmentId}
      today={today}
      teacherName={`${teacher.firstName} ${teacher.lastName}`}
      year={
        year
          ? {
              name: year.name,
              start: year.startDate.toISOString().slice(0, 10),
              end: year.endDate.toISOString().slice(0, 10),
            }
          : null
      }
      courses={formattedCourses}
      students={enrollments.map(e => ({
        id: e.studentId,
        firstName: e.student.firstName,
        lastName: e.student.lastName,
        classId: e.classId,
        className: e.class.name,
        email: e.student.email,
        matricule: e.student.matricule,
      }))}
      entries={teacher.scheduleEntries.map(e => ({
        id: e.id,
        classId: e.classId,
        className: e.class.name,
        subjectId: e.subjectId,
        subject: e.subject.name,
        day: e.dayOfWeek,
        start: e.timeSlot.startTime,
        end: e.timeSlot.endTime,
        room: e.room?.name || "Salle à préciser",
      }))}
      lessons={lessons.filter(l => l.completed).map(l => ({ entryId: l.scheduleEntryId, date: l.date }))}
    />
    {section === "students" && attendance.length > 0 && <Card className="mt-6 space-y-3">
      <h2 className="font-semibold">Présences à mes séances</h2>
      {[...byStudent].map(([id, rows]) => {
        const incidents = absenceIncidents(rows);
        return <details key={id} className="border-b pb-2">
          <summary>{rows[0].student.firstName} {rows[0].student.lastName} · {rows.filter(row => row.status === "ABSENT").length} absence(s)</summary>
          {incidents.map(incident => <p key={incident.key}>{incident.label}</p>)}
          {rows.map(row => <div key={row.id} className="my-2">
            <p>{row.date.toLocaleDateString("fr-FR", { timeZone: "UTC" })} · {row.subject?.name} · {
              { PRESENT: "Présent", ABSENT: "Absent", LATE: "Retard", EXCUSED: "Absence justifiée" }[row.status]
            }</p>
            <form action={reportAttendanceError.bind(null, schoolId, row.id)} className="flex flex-wrap gap-2">
              <input name="message" aria-label="Erreur de saisie" placeholder="Erreur de saisie" required maxLength={500} />
              <button type="submit">Signaler</button>
            </form>
          </div>)}
        </details>;
      })}
    </Card>}
    </>
  );
}
