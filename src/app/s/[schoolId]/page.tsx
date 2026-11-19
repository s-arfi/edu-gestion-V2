import Link from "next/link";
import { requireSchoolAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  Badge,
  Button,
  Card,
  SectionTitle,
  StatCard,
} from "@/components/ui";
import { Breadcrumbs, schoolTrail } from "@/components/breadcrumbs";
import { redirect } from "next/navigation";
import { formatDate, formatMoney, fullName } from "@/lib/utils";

export default async function SchoolDashboard({
  params,
}: {
  params: Promise<{ schoolId: string }>;
}) {
  const { schoolId } = await params;
  const { role, school, user } = await requireSchoolAccess(schoolId);

  if (role === "PARENT") redirect(`/s/${schoolId}/parent`);
  if (role === "TEACHER") redirect(`/s/${schoolId}/teacher`);
  if (role === "STUDENT") redirect(`/s/${schoolId}/student`);
  if (role === "COMPTABLE") redirect(`/s/${schoolId}/finance`);
  if (role === "DIRECTOR") redirect(`/s/${schoolId}/director`);

  const today = new Date();
  today.setHours(12, 0, 0, 0);
  const inSevenDays = new Date(today);
  inSevenDays.setDate(inSevenDays.getDate() + 7);

  const [
    students,
    teachers,
    classes,
    unpaid,
    overdue,
    absencesToday,
    dueSoon,
    recentAbsences,
    currentYear,
  ] = await Promise.all([
    prisma.student.count({ where: { schoolId, active: true } }),
    prisma.teacher.count({ where: { schoolId, active: true } }),
    prisma.class.count({ where: { schoolId } }),
    prisma.studentFee.count({
      where: { schoolId, status: { in: ["PENDING", "PARTIAL", "OVERDUE"] } },
    }),
    prisma.studentFee.count({
      where: { schoolId, status: "OVERDUE" },
    }),
    prisma.attendance.count({
      where: {
        schoolId,
        date: today,
        status: { in: ["ABSENT", "LATE"] },
      },
    }),
    prisma.studentFee.findMany({
      where: {
        schoolId,
        status: { in: ["PENDING", "PARTIAL", "OVERDUE"] },
        dueDate: { gte: today, lte: inSevenDays },
      },
      include: { student: true, feeType: true },
      orderBy: { dueDate: "asc" },
      take: 6,
    }),
    prisma.attendance.findMany({
      where: {
        schoolId,
        status: { in: ["ABSENT", "LATE", "EXCUSED"] },
      },
      include: { student: true, class: true },
      orderBy: { date: "desc" },
      take: 6,
    }),
    prisma.academicYear.findFirst({
      where: { schoolId, isCurrent: true },
    }),
  ]);

  const cards = [
    {
      label: "Élèves",
      value: students,
      href: `/s/${schoolId}/students`,
      accent: "brand" as const,
    },
    {
      label: "Absences / retards du jour",
      value: absencesToday,
      href: `/s/${schoolId}/attendance`,
      accent: "sun" as const,
    },
    {
      label: "Frais en retard",
      value: overdue,
      href: `/s/${schoolId}/payments?status=OVERDUE&tab=liste`,
      accent: "sky" as const,
    },
    {
      label: "Frais en cours",
      value: unpaid,
      href: `/s/${schoolId}/payments`,
      accent: "accent" as const,
    },
  ];

  return (
    <div>
      <Breadcrumbs
        items={schoolTrail(schoolId, {
          label: "Tableau de bord",
          path: "",
        })}
      />

      {/* Hero Banner Administrateur & Direction */}
      <div className="relative mb-6 overflow-hidden rounded-xl bg-gradient-to-r from-[#002b5b] via-[#003875] to-[#1a4a82] p-6 sm:p-7 text-white shadow-md border border-[#002b5b]/20">
        <div className="pointer-events-none absolute -right-12 -top-12 h-64 w-64 rounded-full bg-[#8fe3cf]/15 blur-3xl" />
        <div className="pointer-events-none absolute -left-12 -bottom-12 h-64 w-64 rounded-full bg-blue-400/10 blur-3xl" />

        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start sm:items-center gap-4">
            <span className="flex h-14 w-14 sm:h-16 sm:w-16 shrink-0 items-center justify-center rounded-xl bg-[#8fe3cf] text-2xl sm:text-3xl font-black text-[#002b5b] shadow-md border border-white/20">
              {school.name ? school.name.charAt(0).toUpperCase() : "🏛️"}
            </span>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#8fe3cf] border border-white/10">
                  🏛️ Espace Administration Scolaire
                </span>
                {currentYear && (
                  <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-slate-200 border border-white/10">
                    Année {currentYear.name}
                  </span>
                )}
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                Bonjour, {user.firstName || "Administrateur"} 👋
              </h1>
              <p className="text-sm font-medium text-[#d7e6fb]">
                {school.name} · Gestion administrative & organisation opérationnelle
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link href={`/s/${schoolId}/students/import-export`}>
              <Button
                type="button"
                variant="secondary"
                className="bg-white/10 text-white border-white/20 hover:bg-white/20 text-xs sm:text-sm font-semibold rounded-lg transition"
              >
                📥 Import / Export Élèves
              </Button>
            </Link>
            <Link href={`/s/${schoolId}/payments`}>
              <Button
                type="button"
                className="bg-[#8fe3cf] text-[#002b5b] hover:bg-[#7ed1be] text-xs sm:text-sm font-bold rounded-lg border-transparent shadow-xs transition"
              >
                📊 Supervision financière
              </Button>
            </Link>
            <Link href={`/s/${schoolId}/admissions`}>
              <Button
                type="button"
                variant="secondary"
                className="bg-white/10 text-white border-white/20 hover:bg-white/20 text-xs sm:text-sm font-semibold rounded-lg transition"
              >
                + Nouvelle admission
              </Button>
            </Link>
          </div>
        </div>

        {/* Barre d'indicateurs rapides en direct */}
        <div className="relative mt-6 flex flex-wrap items-center gap-2 pt-4 border-t border-white/15 text-xs">
          <span className="font-semibold text-slate-300">En direct :</span>
          <span className="rounded-full bg-white/10 border border-white/15 px-3 py-1 text-slate-200">
            👨‍🎓 <strong className="text-white font-bold">{students}</strong> élèves actifs
          </span>
          <span className="rounded-full bg-white/10 border border-white/15 px-3 py-1 text-slate-200">
            👨‍🏫 <strong className="text-white font-bold">{teachers}</strong> enseignants
          </span>
          <span className="rounded-full bg-white/10 border border-white/15 px-3 py-1 text-slate-200">
            🏫 <strong className="text-white font-bold">{classes}</strong> classes
          </span>
          {absencesToday > 0 ? (
            <span className="rounded-full bg-amber-500/20 border border-amber-400/30 px-3 py-1 text-amber-200 font-medium">
              ⏳ <strong className="text-white font-bold">{absencesToday}</strong> absence(s) aujourd&apos;hui
            </span>
          ) : (
            <span className="rounded-full bg-emerald-500/20 border border-emerald-400/30 px-3 py-1 text-emerald-200 font-medium">
              ✓ Aucune absence signalée
            </span>
          )}
          {overdue > 0 && (
            <span className="rounded-full bg-rose-500/20 border border-rose-400/30 px-3 py-1 text-rose-200 font-medium">
              ⚠️ <strong className="text-white font-bold">{overdue}</strong> impayé(s) en retard
            </span>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => (
          <Link key={c.label} href={c.href} className="block min-w-0">
            <StatCard label={c.label} value={c.value} accent={c.accent} />
          </Link>
        ))}
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="border-l-4 border-l-[#002b5b]">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#4b6485]">Enseignants</p>
          <p className="mt-1 text-2xl font-extrabold text-[#002b5b]">
            {teachers}
          </p>
          <Link
            href={`/s/${schoolId}/teachers`}
            className="mt-2 inline-block text-xs font-bold text-[#002b5b] hover:underline"
          >
            Voir le personnel &rarr;
          </Link>
        </Card>
        <Card className="border-l-4 border-l-[#8fe3cf]">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#4b6485]">Classes actives</p>
          <p className="mt-1 text-2xl font-extrabold text-[#002b5b]">
            {classes}
          </p>
          <Link
            href={`/s/${schoolId}/admissions`}
            className="mt-2 inline-block text-xs font-bold text-[#002b5b] hover:underline"
          >
            Admissions &rarr;
          </Link>
        </Card>
        <Card className="sm:col-span-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[#4b6485]">Accès rapides d&apos;administration</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link href={`/s/${schoolId}/students`}>
              <Button type="button" variant="secondary" className="text-xs">
                🎓 Élèves
              </Button>
            </Link>
            <Link href={`/s/${schoolId}/grades`}>
              <Button type="button" variant="secondary" className="text-xs">
                📝 Notes
              </Button>
            </Link>
            <Link href={`/s/${schoolId}/reports`}>
              <Button type="button" variant="secondary" className="text-xs">
                📊 Rapports
              </Button>
            </Link>
            <Link href={`/s/${schoolId}/communication`}>
              <Button type="button" variant="secondary" className="text-xs">
                💬 Communication
              </Button>
            </Link>
          </div>
        </Card>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <Card>
          <SectionTitle>Échéances financières à 7 jours</SectionTitle>
          {dueSoon.length === 0 ? (
            <p className="text-sm text-muted">Aucune échéance proche.</p>
          ) : (
            <ul className="space-y-3">
              {dueSoon.map((fee) => (
                <li
                  key={fee.id}
                  className="flex items-start justify-between gap-3 border-b border-line pb-3 last:border-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-[#002b5b]">
                      {fullName(fee.student.firstName, fee.student.lastName)}
                    </p>
                    <p className="text-xs text-[#4b6485]">
                      {fee.feeType.name} · {formatMoney(fee.amount)}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-xs font-bold text-[#002b5b]">
                      {formatDate(fee.dueDate)}
                    </p>
                    <Badge
                      tone={
                        fee.status === "OVERDUE"
                          ? "danger"
                          : fee.status === "PARTIAL"
                            ? "warning"
                            : "neutral"
                      }
                    >
                      {fee.status === "OVERDUE"
                        ? "En retard"
                        : fee.status === "PARTIAL"
                          ? "Partiel"
                          : "En attente"}
                    </Badge>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <Link
            href={`/s/${schoolId}/payments?tab=liste`}
            className="mt-4 inline-block text-xs font-bold text-[#002b5b] hover:underline"
          >
            Consulter toutes les finances &rarr;
          </Link>
        </Card>

        <Card>
          <SectionTitle>Absences récentes</SectionTitle>
          {recentAbsences.length === 0 ? (
            <p className="text-sm text-[#4b6485]">Aucune absence récente.</p>
          ) : (
            <ul className="space-y-3">
              {recentAbsences.map((row) => (
                <li
                  key={row.id}
                  className="flex items-start justify-between gap-3 border-b border-line pb-3 last:border-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-[#002b5b]">
                      {fullName(row.student.firstName, row.student.lastName)}
                    </p>
                    <p className="text-xs text-[#4b6485]">
                      {row.class.name} · {formatDate(row.date)}
                    </p>
                  </div>
                  <Badge
                    tone={
                      row.status === "ABSENT"
                        ? "danger"
                        : row.status === "LATE"
                          ? "warning"
                          : "info"
                    }
                  >
                    {row.status === "ABSENT"
                      ? "Absent"
                      : row.status === "LATE"
                        ? "Retard"
                        : "Excusé"}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
          <Link
            href={`/s/${schoolId}/attendance`}
            className="mt-4 inline-block text-xs font-bold text-[#002b5b] hover:underline"
          >
            Ouvrir les présences &rarr;
          </Link>
        </Card>
      </div>
    </div>
  );
}
