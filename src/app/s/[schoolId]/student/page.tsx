import Link from "next/link";
import { requireSchoolAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getStudentForUser } from "@/lib/student";
import { computeTermGradesSummary, findCurrentTerm } from "@/lib/student-grades";
import {
  filterUpcomingEvaluations,
  getEvaluationQueryFloor,
} from "@/lib/student-evaluations";
import {
  Badge,
  Card,
  EmptyState,
  Table,
  Td,
  Th,
  Button,
} from "@/components/ui";
import { formatDate, fullName, DAYS } from "@/lib/utils";

function normalizeTimeHHMM(raw: string): string {
  const match = raw.trim().match(/^(\d{1,2})\s*[:hH]?\s*(\d{0,2})$/);
  if (!match) return raw.trim();
  const h = match[1].padStart(2, "0");
  const m = (match[2] || "00").padStart(2, "0");
  return `${h}:${m}`;
}

export default async function StudentDashboardPage({
  params,
}: {
  params: Promise<{ schoolId: string }>;
}) {
  const { schoolId } = await params;
  const { user } = await requireSchoolAccess(schoolId, ["STUDENT", "SCHOOL_ADMIN"]);

  const student = await getStudentForUser(schoolId, user);
  if (!student) {
    return <EmptyState message="Aucun dossier élève trouvé pour cet utilisateur." />;
  }

  const enrollment = student.enrollments[0];
  const classId = enrollment?.classId;
  const now = new Date();
  const evalQueryFloor = getEvaluationQueryFloor(now);

  // Récupération des données en parallèle
  const [
    grades,
    subjects,
    attendances,
    terms,
    unreadNotifications,
    scheduleEntries,
    upcomingEvaluations,
  ] = await Promise.all([
    prisma.grade.findMany({
      where: { schoolId, studentId: student.id },
      include: { subject: true, term: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.subject.findMany({
      where: { schoolId },
      orderBy: { name: "asc" },
    }),
    prisma.attendance.findMany({
      where: {
        schoolId,
        studentId: student.id,
        status: { in: ["ABSENT", "EXCUSED"] },
      },
      include: { subject: true, teacher: true, class: true },
      orderBy: { date: "desc" },
    }),
    enrollment
      ? prisma.term.findMany({
          where: { academicYearId: enrollment.academicYearId },
          orderBy: { order: "asc" },
        })
      : [],
    prisma.notification.count({
      where: { schoolId, userId: user.id, read: false },
    }),
    classId
      ? prisma.scheduleEntry.findMany({
          where: { schoolId, classId },
          include: {
            subject: true,
            teacher: true,
            timeSlot: true,
            room: true,
          },
          orderBy: [{ dayOfWeek: "asc" }, { timeSlot: { order: "asc" } }],
        })
      : [],
    classId
      ? prisma.evaluation.findMany({
          where: {
            schoolId,
            classId,
            date: { gte: evalQueryFloor },
          },
          include: { subject: true },
          orderBy: { date: "asc" },
          take: 20,
        })
      : [],
  ]);

  // Filtrage automatique des évaluations terminées
  const activeEvaluations = filterUpcomingEvaluations(upcomingEvaluations, now).slice(0, 3);

  // Récupération de la note générale du semestre actif UNIQUEMENT si le bulletin a été publié par l'enseignant
  const currentTerm = findCurrentTerm(terms, now);
  const publishedReportCard = currentTerm
    ? await prisma.reportCard.findFirst({
        where: {
          schoolId,
          studentId: student.id,
          termId: currentTerm.id,
          published: true,
        },
      })
    : null;
  const semesterAverage =
    publishedReportCard?.average !== null && publishedReportCard?.average !== undefined
      ? publishedReportCard.average
      : null;

  // Statistiques absences uniquement
  const unjustifiedAbsences = attendances.filter(
    (a) => !a.justified && a.status !== "EXCUSED"
  );

  // Cours d'aujourd'hui (0=Dimanche, 1=Lundi ... 6=Samedi)
  const currentDayOfWeek = now.getDay();
  const todayLabel =
    currentDayOfWeek === 0
      ? "Dimanche"
      : DAYS.find((d) => d.value === currentDayOfWeek)?.label ?? "Aujourd'hui";
  const todayClasses =
    currentDayOfWeek === 0
      ? []
      : scheduleEntries.filter((e) => e.dayOfWeek === currentDayOfWeek);

  // Détermination du cours suivant
  const currentHour = now.getHours();
  const currentMinutes = now.getMinutes();
  const currentTimeStr = `${String(currentHour).padStart(2, "0")}:${String(currentMinutes).padStart(2, "0")}`;

  // 1. Chercher le cours à venir aujourd'hui (dont l'heure de fin n'est pas encore dépassée)
  let nextClass = todayClasses.find(
    (c) => normalizeTimeHHMM(c.timeSlot.endTime) >= currentTimeStr
  );
  let nextDayBadge = "Aujourd'hui";

  // 2. Sinon chercher le premier cours du prochain jour d'école (en sautant le dimanche)
  if (!nextClass && scheduleEntries.length > 0) {
    for (let offset = 1; offset <= 7; offset++) {
      const checkDay = (currentDayOfWeek + offset) % 7;
      if (checkDay === 0) continue;
      const candidates = scheduleEntries.filter((e) => e.dayOfWeek === checkDay);
      if (candidates.length > 0) {
        nextClass = candidates[0];
        const dayName = DAYS.find((d) => d.value === checkDay)?.label ?? "";
        nextDayBadge =
          offset === 1 ? "Demain" : offset === 7 ? `${dayName} proch.` : dayName;
        break;
      }
    }
  }

  const recentGrades = grades.slice(0, 6);

  return (
    <div className="space-y-6">
      {/* En-tête profil élève */}
      <div className="flex flex-col gap-4 rounded-xl bg-gradient-to-r from-[#002b5b] to-[#1a4a82] p-6 text-white shadow-md border border-[#002b5b]/20 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#8fe3cf] text-xl font-bold text-[#002b5b] shadow-xs">
            {student.firstName[0]}
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl text-white">
              Bonjour, {student.firstName} 👋
            </h1>
            <p className="text-sm font-medium text-[#8fe3cf]">
              {enrollment
                ? `Classe de ${enrollment.class.name} · Année ${enrollment.academicYear.name}`
                : "Non inscrit à une classe"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/s/${schoolId}/student/evaluations`}>
            <Button
              variant="secondary"
              className="bg-white/10 text-white border-white/20 hover:bg-white/20 text-xs font-semibold rounded-lg transition"
            >
              📝 Examens & Évaluations
            </Button>
          </Link>
          <Link href={`/s/${schoolId}/student/homework`}>
            <Button
              variant="secondary"
              className="bg-white/10 text-white border-white/20 hover:bg-white/20 text-xs font-semibold rounded-lg transition"
            >
              📝 Devoirs à rendre
            </Button>
          </Link>
          <Link href={`/s/${schoolId}/student/courses`}>
            <Button
              variant="secondary"
              className="bg-white/10 text-white border-white/20 hover:bg-white/20 text-xs font-semibold rounded-lg transition"
            >
              📚 Mes cours
            </Button>
          </Link>
          <Link href={`/s/${schoolId}/student/profile`}>
            <Button
              variant="secondary"
              className="bg-white/10 text-white border-white/20 hover:bg-white/20 text-xs font-semibold rounded-lg transition"
            >
              👤 Mon Profil
            </Button>
          </Link>
          <Link href={`/s/${schoolId}/student/grades`}>
            <Button
              variant="secondary"
              className="bg-[#8fe3cf] text-[#002b5b] border-transparent hover:bg-[#7ed1be] text-xs font-bold rounded-lg shadow-xs transition"
            >
              📊 Mes notes
            </Button>
          </Link>
        </div>
      </div>

      {/* Cartes métriques */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card className="flex flex-col justify-between border-l-4 border-l-[#002b5b]">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#4b6485]">
            Moyenne du Semestre
          </span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-[#002b5b]">
              {semesterAverage !== null ? `${semesterAverage}` : "—"}
            </span>
            {semesterAverage !== null ? (
              <span className="text-sm font-medium text-[#4b6485]">/ 20</span>
            ) : null}
          </div>
          <span className="mt-2 text-xs text-[#4b6485]">
            {semesterAverage !== null
              ? (currentTerm?.name || "Moyenne officielle publiée")
              : "En attente de publication par l'enseignant"}
          </span>
        </Card>

        {/* Carte Cours Suivant */}
        <Card className="flex flex-col justify-between border-l-4 border-l-[#8fe3cf]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#4b6485]">
              Cours suivant
            </span>
            {nextClass ? (
              <span className="rounded-full bg-[#e5f8f3] border border-[#8fe3cf]/40 px-2 py-0.5 text-[10px] font-bold text-[#002b5b]">
                {nextDayBadge}
              </span>
            ) : null}
          </div>

          {nextClass ? (
            <div className="my-1.5">
              <div className="text-lg font-bold text-[#002b5b] leading-tight truncate">
                {nextClass.subject.name}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#4b6485]">
                <span className="font-bold text-[#002b5b]">
                  ⏱️ {nextClass.timeSlot.startTime} - {nextClass.timeSlot.endTime}
                </span>
                {nextClass.room ? (
                  <span className="rounded bg-[#f4f8fc] border border-line px-1.5 py-0.5 text-[11px] font-medium text-[#002b5b]">
                    📍 {nextClass.room.name}
                  </span>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="my-1.5">
              <span className="text-lg font-bold text-[#002b5b]">Aucun cours</span>
              <p className="text-xs text-[#4b6485]">Pas de cours programmé</p>
            </div>
          )}

          <div className="text-xs text-[#4b6485] truncate">
            {nextClass ? (
              <>Prof. {fullName(nextClass.teacher.firstName, nextClass.teacher.lastName)}</>
            ) : (
              <>{todayClasses.length} cours au total</>
            )}
          </div>
        </Card>

        <Card className="flex flex-col justify-between border-l-4 border-l-rose-500">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#4b6485]">
            Mes Absences
          </span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-rose-600">
              {attendances.length}
            </span>
            <span className="text-xs text-[#4b6485]">
              ({unjustifiedAbsences.length} non justif.)
            </span>
          </div>
          <Link
            href={`/s/${schoolId}/student/attendance`}
            className="mt-2 text-xs font-semibold text-rose-600 hover:text-rose-700 hover:underline"
          >
            Consulter le relevé &rarr;
          </Link>
        </Card>

        <Card className="flex flex-col justify-between border-l-4 border-l-[#002b5b]">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#4b6485]">
            Notifications
          </span>
          <div className="mt-2">
            <span className="text-3xl font-extrabold text-[#002b5b]">
              {unreadNotifications}
            </span>
          </div>
          <Link
            href={`/s/${schoolId}/student/notifications`}
            className="mt-2 text-xs font-semibold text-[#002b5b] hover:underline"
          >
            Voir les alertes non lues &rarr;
          </Link>
        </Card>
      </div>

      {/* Grille principale : Planning du jour + Dernières notes */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Planning du jour */}
        <Card>
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#002b5b]">
                Cours de la journée ({todayLabel})
              </h2>
              <p className="text-xs text-[#4b6485]">
                Votre planning pour aujourd&apos;hui
              </p>
            </div>
            <Link
              href={`/s/${schoolId}/student/schedule`}
              className="text-xs font-semibold text-[#002b5b] hover:underline"
            >
              Semaine complète &rarr;
            </Link>
          </div>

          {todayClasses.length === 0 ? (
            <EmptyState message="Aucun cours programmé pour cette journée." />
          ) : (
            <div className="space-y-2.5">
              {todayClasses.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between rounded-xl border border-line bg-[#f8fafc] p-3 transition hover:border-[#8fe3cf] hover:bg-white"
                >
                  <div className="flex items-center gap-3">
                    <span className="rounded-lg bg-[#e5f8f3] border border-[#8fe3cf]/40 px-2.5 py-1 text-xs font-bold text-[#002b5b]">
                      {item.timeSlot.startTime} - {item.timeSlot.endTime}
                    </span>
                    <div>
                      <h3 className="font-semibold text-sm text-[#002b5b]">
                        {item.subject.name}
                      </h3>
                      <p className="text-xs text-[#4b6485]">
                        {fullName(item.teacher.firstName, item.teacher.lastName)}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="rounded-md bg-white border border-line px-2 py-0.5 text-xs font-medium text-[#002b5b]">
                      {item.room?.name || "Salle non définie"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Dernières notes de contrôle continu */}
        <Card>
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#002b5b]">
                Derniers Contrôles Continus
              </h2>
              <p className="text-xs text-[#4b6485]">
                Évaluations récentes du semestre
              </p>
            </div>
            <Link
              href={`/s/${schoolId}/student/grades`}
              className="text-xs font-semibold text-[#002b5b] hover:underline"
            >
              Relevé complet CC1, CC2, CC3 &rarr;
            </Link>
          </div>

          {recentGrades.length === 0 ? (
            <EmptyState message="Aucune note enregistrée pour le moment." />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Matière</Th>
                  <Th>Évaluation</Th>
                  <Th>Note</Th>
                </tr>
              </thead>
              <tbody>
                {recentGrades.map((g) => {
                  const scoreOver20 =
                    g.maxScore > 0 ? (g.score / g.maxScore) * 20 : 0;
                  return (
                    <tr key={g.id} className="hover:bg-slate-50/60 transition-colors">
                      <Td className="font-semibold text-[#002b5b]">
                        {g.subject.name}
                      </Td>
                      <Td className="text-xs text-[#4b6485]">
                        <span className="rounded-md bg-[#eaf2fb] px-2 py-0.5 font-medium text-[#002b5b]">
                          {g.title || "Contrôle"}
                        </span>
                      </Td>
                      <Td>
                        <Badge
                          tone={
                            scoreOver20 >= 12
                              ? "success"
                              : scoreOver20 >= 10
                                ? "warning"
                                : "danger"
                          }
                        >
                          {g.score} / {g.maxScore}
                        </Badge>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </Card>
      </div>

      {/* Section Prochains Examens & Contrôles */}
      <Card>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-[#002b5b]">
              Prochaines Évaluations & Contrôles programmés
            </h2>
            <p className="text-xs text-[#4b6485]">
              {enrollment
                ? `Épreuves à venir pour votre classe (${enrollment.class.name})`
                : "Aucune classe associée"}
            </p>
          </div>
          <Link
            href={`/s/${schoolId}/student/evaluations`}
            className="text-xs font-semibold text-[#002b5b] hover:underline"
          >
            Calendrier complet &rarr;
          </Link>
        </div>

        {activeEvaluations.length === 0 ? (
          <div className="rounded-xl bg-[#f4f8fc] border border-line p-6 text-center text-sm font-medium text-[#002b5b]">
            🎉 Aucune évaluation programmée pour le moment.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {activeEvaluations.map((ev) => (
              <div
                key={ev.id}
                className="rounded-xl border border-line bg-[#f8fafc] p-3.5 space-y-2 hover:border-[#8fe3cf] hover:bg-white transition shadow-2xs"
              >
                <div className="flex items-center justify-between">
                  <span className="rounded-md bg-[#002b5b] px-2 py-0.5 text-[10px] font-bold text-white">
                    {ev.subject.name}
                  </span>
                  <span className="text-[11px] font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                    📅 {formatDate(ev.date)}
                  </span>
                </div>
                <h4 className="font-semibold text-xs text-[#002b5b] line-clamp-1">
                  {ev.title}
                </h4>
                <div className="flex items-center justify-between text-[11px] text-[#4b6485] border-t border-line/60 pt-1.5">
                  <span>
                    ⏱️ {ev.startTime ? `${ev.startTime} (${ev.durationMin}m)` : `${ev.durationMin} min`}
                  </span>
                  <span className="font-medium text-[#002b5b]">Coeff. {ev.coefficient}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Section Absences : Date, Heure, Matière */}
      <Card>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-[#002b5b]">
              Dernières absences enregistrées
            </h2>
            <p className="text-xs text-[#4b6485]">
              Relevé avec date, heure et matière concernée
            </p>
          </div>
          <Link
            href={`/s/${schoolId}/student/attendance`}
            className="text-xs font-semibold text-[#002b5b] hover:underline"
          >
            Toutes mes absences &rarr;
          </Link>
        </div>

        {attendances.length === 0 ? (
          <div className="rounded-xl bg-[#e5f8f3] border border-[#8fe3cf]/40 p-6 text-center text-sm font-semibold text-[#002b5b]">
            ✨ Aucune absence enregistrée. Bravo !
          </div>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Date</Th>
                <Th>Heure</Th>
                <Th>Matière</Th>
                <Th>Statut</Th>
                <Th>Motif</Th>
              </tr>
            </thead>
            <tbody>
              {attendances.slice(0, 4).map((a) => {
                const subjectName =
                  a.subject?.name ||
                  a.teacher?.specialty ||
                  "Cours non précisé";
                const timeDisplay = a.time || "Non précisée";

                return (
                  <tr key={a.id} className="hover:bg-slate-50/60 transition-colors">
                    <Td className="font-semibold text-[#002b5b]">
                      {formatDate(a.date)}
                    </Td>
                    <Td className="text-xs font-semibold text-[#4b6485]">
                      ⏱️ {timeDisplay}
                    </Td>
                    <Td className="font-semibold text-[#002b5b]">
                      {subjectName}
                    </Td>
                    <Td>
                      {a.justified || a.status === "EXCUSED" ? (
                        <Badge tone="success">Justifiée</Badge>
                      ) : (
                        <Badge tone="danger">Non justifiée</Badge>
                      )}
                    </Td>
                    <Td className="text-xs">
                      {a.justified || a.status === "EXCUSED" ? (
                        <span className="font-semibold text-emerald-700">
                          ✓ {a.reason || "Justifiée"}
                        </span>
                      ) : (
                        <span className="font-medium text-rose-600">
                          À faire justifier par vos parents
                        </span>
                      )}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
