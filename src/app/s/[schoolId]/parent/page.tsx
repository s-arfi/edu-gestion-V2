import Link from "next/link";
import { requireSchoolAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  Badge,
  Card,
  EmptyState,
  PageHeader,
  Table,
  Td,
  Th,
} from "@/components/ui";
import { formatDate, formatMoney, fullName } from "@/lib/utils";
import { markAllNotificationsReadAction } from "@/app/actions/notifications";
import { Button } from "@/components/ui";

export default async function ParentDashboard({
  params,
}: {
  params: Promise<{ schoolId: string }>;
}) {
  const { schoolId } = await params;
  const { user, school } = await requireSchoolAccess(schoolId, ["PARENT", "SCHOOL_ADMIN"]);

  const currentYear = await prisma.academicYear.findFirst({
    where: { schoolId, isCurrent: true },
  });

  const parent = await prisma.parent.findFirst({
    where: { schoolId, userId: user.id },
    include: {
      children: {
        include: {
          student: {
            include: {
              enrollments: {
                include: { class: true, academicYear: true },
                orderBy: { createdAt: "desc" },
                take: 1,
              },
              grades: {
                include: { subject: true, term: true },
                orderBy: { createdAt: "desc" },
                take: 5,
              },
              attendances: {
                where: { status: { in: ["ABSENT", "LATE", "EXCUSED"] } },
                orderBy: { date: "desc" },
                take: 5,
              },
              studentFees: {
                include: { feeType: true, payments: true },
                orderBy: { createdAt: "desc" },
                take: 5,
              },
            },
          },
        },
      },
    },
  });

  if (!parent) {
    return <EmptyState message="Aucun profil parent lié à ce compte." />;
  }

  const children = parent.children.map((c) => c.student);
  const studentIds = children.map((s) => s.id);

  // Demandes administratives récentes
  const adminRequests = await prisma.administrativeRequest.findMany({
    where: { schoolId, studentId: { in: studentIds } },
    include: { student: true },
    orderBy: { createdAt: "desc" },
    take: 5,
  });

  // Détection des absences non justifiées nécessitant une action
  const allRecentAbsences = await prisma.attendance.findMany({
    where: {
      schoolId,
      studentId: { in: studentIds },
      status: { in: ["ABSENT", "LATE"] },
    },
    include: { student: true, subject: true },
    orderBy: { date: "desc" },
  });

  const urgentUnjustified = allRecentAbsences.filter(
    (a) =>
      !a.justified &&
      a.status !== "EXCUSED" &&
      a.justificationStatus !== "JUSTIFIE_VALIDE" &&
      a.justificationStatus !== "EN_ATTENTE_VALIDATION"
  );

  const notifications = await prisma.notification.findMany({
    where: { schoolId, userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 8,
  });

  return (
    <div className="space-y-8">
      {/* Barre de contexte supérieure */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-4 text-xs text-[#4b6485]">
        <div className="flex items-center gap-2">
          <span className="font-bold uppercase tracking-wider text-[#002b5b]">
            Espace Parent
          </span>
          <span>·</span>
          <span className="font-medium text-[#4b6485]">{school.name}</span>
        </div>
        <div className="flex items-center gap-2">
          <span>
            {new Date().toLocaleDateString("fr-FR", {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </span>
          {currentYear && (
            <>
              <span>·</span>
              <span className="font-semibold text-[#002b5b]">
                Année {currentYear.name}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Hero Banner Parent & Famille (identique aux interfaces Administrateur et Étudiant) */}
      <div className="relative overflow-hidden rounded-xl bg-gradient-to-r from-[#002b5b] via-[#003875] to-[#1a4a82] p-6 sm:p-7 text-white shadow-md border border-[#002b5b]/20">
        <div className="pointer-events-none absolute -right-12 -top-12 h-64 w-64 rounded-full bg-[#8fe3cf]/15 blur-3xl" />
        <div className="pointer-events-none absolute -left-12 -bottom-12 h-64 w-64 rounded-full bg-blue-400/10 blur-3xl" />

        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start sm:items-center gap-4">
            <span className="flex h-14 w-14 sm:h-16 sm:w-16 shrink-0 items-center justify-center rounded-xl bg-[#8fe3cf] text-2xl sm:text-3xl font-black text-[#002b5b] shadow-md border border-white/20">
              {parent.firstName ? parent.firstName.charAt(0).toUpperCase() : "👨‍👩‍👧"}
            </span>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#8fe3cf] border border-white/10">
                  👨‍👩‍👧 Espace Parent & Responsable Légal
                </span>
                {children[0] && (
                  <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-slate-200 border border-white/10">
                    Élève suivi : {fullName(children[0].firstName, children[0].lastName)}
                    {children[0].enrollments[0]
                      ? ` (${children[0].enrollments[0].class.name})`
                      : ""}
                  </span>
                )}
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                Bonjour, {parent.firstName} 👋
              </h1>
              <p className="text-sm font-medium text-[#d7e6fb]">
                Portail officiel de suivi pédagogique, assiduité et démarches administratives
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            <Link href={`/s/${schoolId}/parent/documents`}>
              <Button
                type="button"
                variant="secondary"
                className="bg-white/10 text-white border-white/20 hover:bg-white/20 text-xs sm:text-sm font-semibold rounded-lg transition"
              >
                📑 Demander un document
              </Button>
            </Link>
            <Link href={`/s/${schoolId}/parent/attendance`}>
              <Button
                type="button"
                variant="secondary"
                className="bg-white/10 text-white border-white/20 hover:bg-white/20 text-xs sm:text-sm font-semibold rounded-lg transition"
              >
                ⏱️ Justifier absence
              </Button>
            </Link>
            <Link href={`/s/${schoolId}/parent/grades`}>
              <Button
                type="button"
                variant="secondary"
                className="bg-[#8fe3cf] text-[#002b5b] border-transparent hover:bg-[#7ed1be] text-xs sm:text-sm font-bold rounded-lg shadow-xs transition"
              >
                📊 Relevé de notes
              </Button>
            </Link>
            <form action={markAllNotificationsReadAction.bind(null, schoolId)}>
              <Button
                type="submit"
                variant="secondary"
                className="bg-white/10 text-white border-white/20 hover:bg-white/20 text-xs sm:text-sm font-semibold rounded-lg transition"
              >
                Tout marquer lu
              </Button>
            </form>
          </div>
        </div>
      </div>

      {/* Alerte urgente d'assiduité si absences non justifiées */}
      {urgentUnjustified.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-rose-300 bg-rose-50/90 p-5 shadow-sm">
          <div className="flex items-center gap-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-600 text-xl text-white shadow-xs">
              ⚠️
            </span>
            <div>
              <h3 className="text-sm font-bold text-rose-900">
                {urgentUnjustified.length} absence(s) nécessitant une justification
              </h3>
              <p className="text-xs text-rose-800">
                Conformément au règlement de l'école, veuillez déposer un justificatif médical ou un mot d'absence pour régulariser la situation de votre enfant.
              </p>
            </div>
          </div>
          <Link
            href={`/s/${schoolId}/parent/attendance`}
            className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-rose-700 transition"
          >
            <span>Transmettre les justificatifs →</span>
          </Link>
        </div>
      )}

      {/* Barre d'accès rapide parent */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Link
          href={`/s/${schoolId}/parent/grades`}
          className="group flex flex-col items-center justify-center rounded-2xl border border-line bg-white p-4 text-center shadow-xs transition hover:border-[#8fe3cf] hover:bg-[#8fe3cf]/15"
        >
          <span className="text-2xl transition group-hover:scale-110">📊</span>
          <span className="mt-2 text-xs font-bold text-[#002b5b]">Relevé de notes</span>
          <span className="text-[10px] text-[#4b6485]">Notes & Coefficients</span>
        </Link>

        <Link
          href={`/s/${schoolId}/parent/attendance`}
          className="group flex flex-col items-center justify-center rounded-2xl border border-line bg-white p-4 text-center shadow-xs transition hover:border-[#8fe3cf] hover:bg-[#8fe3cf]/15"
        >
          <span className="text-2xl transition group-hover:scale-110">⏱️</span>
          <span className="mt-2 text-xs font-bold text-[#002b5b]">Assiduité</span>
          <span className="text-[10px] text-[#4b6485]">
            {urgentUnjustified.length > 0
              ? `${urgentUnjustified.length} à justifier`
              : "Absences & Justifs"}
          </span>
        </Link>

        <Link
          href={`/s/${schoolId}/parent/documents`}
          className="group flex flex-col items-center justify-center rounded-2xl border border-line bg-white p-4 text-center shadow-xs transition hover:border-[#8fe3cf] hover:bg-[#8fe3cf]/15"
        >
          <span className="text-2xl transition group-hover:scale-110">📑</span>
          <span className="mt-2 text-xs font-bold text-[#002b5b]">Documents</span>
          <span className="text-[10px] text-[#4b6485]">Certificats scolaires</span>
        </Link>

        <Link
          href={`/s/${schoolId}/parent/schedule`}
          className="group flex flex-col items-center justify-center rounded-2xl border border-line bg-white p-4 text-center shadow-xs transition hover:border-[#8fe3cf] hover:bg-[#8fe3cf]/15"
        >
          <span className="text-2xl transition group-hover:scale-110">📅</span>
          <span className="mt-2 text-xs font-bold text-[#002b5b]">Emploi du temps</span>
          <span className="text-[10px] text-[#4b6485]">Planning des cours</span>
        </Link>

        <Link
          href={`/s/${schoolId}/parent/payments`}
          className="group flex flex-col items-center justify-center rounded-2xl border border-line bg-white p-4 text-center shadow-xs transition hover:border-[#8fe3cf] hover:bg-[#8fe3cf]/15"
        >
          <span className="text-2xl transition group-hover:scale-110">💳</span>
          <span className="mt-2 text-xs font-bold text-[#002b5b]">Paiements</span>
          <span className="text-[10px] text-[#4b6485]">Frais de scolarité</span>
        </Link>
      </div>

      {/* Cartes détaillées par enfant */}
      {children.length === 0 ? (
        <EmptyState message="Aucun enfant lié à ce compte parent." />
      ) : (
        <div className="space-y-6">
          {children.map((student) => {
            const enrollment = student.enrollments[0];
            const initials = `${student.firstName[0] || ""}${student.lastName[0] || ""}`.toUpperCase();
            const childUrgentAbsences = urgentUnjustified.filter((a) => a.studentId === student.id);

            return (
              <Card key={student.id} className="overflow-hidden border border-line bg-surface p-6 shadow-sm">
                <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
                  <div className="flex items-center gap-3.5">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#002b5b] font-bold text-white shadow-xs text-base">
                      {initials}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-lg font-bold text-[#002b5b]">
                          {fullName(student.firstName, student.lastName)}
                        </h2>
                        {childUrgentAbsences.length > 0 && (
                          <span className="rounded-md bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                            {childUrgentAbsences.length} absence(s) à justifier
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-semibold text-[#4b6485]">
                        Matricule : <span className="font-mono text-[#002b5b]">{student.matricule}</span> ·{" "}
                        {enrollment
                          ? `${enrollment.class.name} · Année ${enrollment.academicYear.name}`
                          : "Non inscrit pour l’année active"}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/s/${schoolId}/parent/grades?studentId=${student.id}`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#002b5b] bg-[#002b5b] px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-[#003d80] shadow-2xs"
                    >
                      📊 Relevé de notes
                    </Link>
                    <Link
                      href={`/s/${schoolId}/parent/attendance`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-[#f4f8fc] px-3.5 py-1.5 text-xs font-semibold text-[#002b5b] transition hover:border-[#8fe3cf] hover:bg-[#8fe3cf]/20"
                    >
                      ⏱️ Justifier absence
                    </Link>
                    <Link
                      href={`/s/${schoolId}/parent/documents`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-[#f4f8fc] px-3.5 py-1.5 text-xs font-semibold text-[#002b5b] transition hover:border-[#8fe3cf] hover:bg-[#8fe3cf]/20"
                    >
                      📑 Certificats
                    </Link>
                    <Link
                      href={`/s/${schoolId}/parent/schedule`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-[#f4f8fc] px-3.5 py-1.5 text-xs font-semibold text-[#002b5b] transition hover:border-[#8fe3cf] hover:bg-[#8fe3cf]/20"
                    >
                      📅 Planning
                    </Link>
                  </div>
                </div>

                <div className="grid gap-6 md:grid-cols-3">
                  {/* Dernières notes */}
                  <div className="rounded-2xl border border-line bg-[#f4f8fc]/60 p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#4b6485]">
                        Dernières notes
                      </h3>
                      <Link
                        href={`/s/${schoolId}/parent/grades?studentId=${student.id}`}
                        className="text-[11px] font-bold text-[#002b5b] hover:underline"
                      >
                        Relevé complet →
                      </Link>
                    </div>

                    {student.grades.length === 0 ? (
                      <p className="text-xs text-[#64748b]">Aucune note enregistrée</p>
                    ) : (
                      <ul className="space-y-2">
                        {student.grades.map((g) => (
                          <li
                            key={g.id}
                            className="flex items-center justify-between rounded-xl border border-line/80 bg-white px-3.5 py-2 text-xs shadow-2xs"
                          >
                            <div className="min-w-0 pr-2">
                              <p className="font-bold text-[#002b5b] truncate max-w-[140px]">
                                {g.subject.name}
                              </p>
                              <p className="text-[10px] text-[#4b6485] truncate">
                                {g.title || "Évaluation"} · Coeff. {g.coefficient}
                              </p>
                            </div>
                            <span className="rounded-lg bg-[#f4f8fc] border border-line px-2.5 py-1 text-xs font-black text-[#002b5b]">
                              {g.score}/{g.maxScore}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* Assiduité */}
                  <div className="rounded-2xl border border-line bg-[#f4f8fc]/60 p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#4b6485]">
                        Assiduité récente
                      </h3>
                      <Link
                        href={`/s/${schoolId}/parent/attendance`}
                        className="text-[11px] font-bold text-[#002b5b] hover:underline"
                      >
                        Gérer justificatifs →
                      </Link>
                    </div>

                    {student.attendances.length === 0 ? (
                      <p className="text-xs text-emerald-700 font-semibold">
                        ✓ Aucune absence signalée
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {student.attendances.map((a) => {
                          const isJustified =
                            a.justified ||
                            a.status === "EXCUSED" ||
                            a.justificationStatus === "JUSTIFIE_VALIDE";
                          const isPendingStatus =
                            a.justificationStatus === "EN_ATTENTE_VALIDATION";

                          return (
                            <li
                              key={a.id}
                              className="flex items-center justify-between rounded-xl border border-line/80 bg-white px-3 py-2 text-xs shadow-2xs"
                            >
                              <div className="min-w-0 pr-2">
                                <p className="font-medium text-[#002b5b]">
                                  {formatDate(a.date)}
                                </p>
                                <p className="text-[10px] text-[#4b6485] truncate">
                                  {isJustified
                                    ? "✓ Justifiée"
                                    : isPendingStatus
                                      ? "⏳ En attente validation"
                                      : "⚠️ Non justifiée"}
                                </p>
                              </div>
                              <Badge
                                tone={
                                  isJustified
                                    ? "success"
                                    : isPendingStatus
                                      ? "warning"
                                      : "danger"
                                }
                              >
                                {a.status === "ABSENT" ? "Absent" : a.status === "LATE" ? "Retard" : "Excusé"}
                              </Badge>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>

                  {/* Frais & Paiements */}
                  <div className="rounded-2xl border border-line bg-[#f4f8fc]/60 p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#4b6485]">
                        Frais de scolarité
                      </h3>
                      <Link
                        href={`/s/${schoolId}/parent/payments`}
                        className="text-[11px] font-bold text-[#002b5b] hover:underline"
                      >
                        Détails paiements →
                      </Link>
                    </div>

                    {student.studentFees.length === 0 ? (
                      <p className="text-xs text-[#64748b]">Aucun frais en attente</p>
                    ) : (
                      <ul className="space-y-2">
                        {student.studentFees.map((f) => {
                          const paid = f.payments.reduce((s, p) => s + p.amount, 0);
                          return (
                            <li
                              key={f.id}
                              className="flex items-center justify-between rounded-xl border border-line/80 bg-white px-3 py-2 text-xs shadow-2xs"
                            >
                              <div className="min-w-0 pr-2">
                                <p className="font-medium text-[#002b5b] truncate">{f.feeType.name}</p>
                                <p className="text-[11px] text-[#4b6485]">
                                  {formatMoney(paid)} / {formatMoney(f.amount)}
                                </p>
                              </div>
                              <Badge
                                tone={
                                  f.status === "PAID"
                                    ? "success"
                                    : f.status === "OVERDUE"
                                      ? "danger"
                                      : "warning"
                                }
                              >
                                {f.status === "PAID" ? "Payé" : f.status === "OVERDUE" ? "En retard" : "En attente"}
                              </Badge>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Demandes administratives en cours */}
      {adminRequests.length > 0 && (
        <div>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-bold text-[#002b5b]">
              Demandes de documents scolaires en cours
            </h2>
            <Link
              href={`/s/${schoolId}/parent/documents`}
              className="text-xs font-bold text-[#002b5b] hover:underline"
            >
              Voir toutes les demandes →
            </Link>
          </div>

          <Card className="overflow-hidden border border-line bg-surface p-0 shadow-xs">
            <Table>
              <thead>
                <tr>
                  <Th>Date</Th>
                  <Th>Élève</Th>
                  <Th>Document</Th>
                  <Th>Statut</Th>
                </tr>
              </thead>
              <tbody>
                {adminRequests.map((req) => (
                  <tr key={req.id} className="hover:bg-slate-50/60 transition">
                    <Td className="text-xs text-[#4b6485]">{formatDate(req.createdAt)}</Td>
                    <Td className="font-bold text-[#002b5b] text-xs">
                      {fullName(req.student.firstName, req.student.lastName)}
                    </Td>
                    <Td className="text-xs font-medium text-[#002b5b]">{req.title}</Td>
                    <Td>
                      <Badge
                        tone={
                          req.status === "VALIDEE" || req.status === "TRAITE"
                            ? "success"
                            : req.status === "REJETEE"
                              ? "danger"
                              : "warning"
                        }
                      >
                        {req.status === "VALIDEE"
                          ? "✓ Validée & Disponible"
                          : req.status === "REJETEE"
                            ? "Refusée"
                            : "En cours d'instruction"}
                      </Badge>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>
        </div>
      )}

      {/* Notifications récentes */}
      <div>
        <h2 className="mb-3 text-base font-bold text-[#002b5b]">Notifications & Alertes récentes</h2>
        {notifications.length === 0 ? (
          <EmptyState message="Aucune notification." />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Date</Th>
                <Th>Titre</Th>
                <Th>Message</Th>
                <Th></Th>
              </tr>
            </thead>
            <tbody>
              {notifications.map((n) => (
                <tr key={n.id} className="hover:bg-slate-50/60 transition">
                  <Td className="text-xs text-[#4b6485] whitespace-nowrap">{formatDate(n.createdAt)}</Td>
                  <Td className="font-bold text-[#002b5b] text-sm">{n.title}</Td>
                  <Td className="text-sm text-[#4b6485]">{n.message}</Td>
                  <Td className="text-right">
                    {!n.read ? <Badge tone="info">Nouveau</Badge> : null}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </div>
    </div>
  );
}
