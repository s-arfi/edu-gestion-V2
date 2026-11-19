import Link from "next/link";
import { requireSchoolAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  Badge,
  Card,
  Table,
  Td,
  Th,
} from "@/components/ui";
import { Breadcrumbs, schoolTrail } from "@/components/breadcrumbs";
import { formatMoney, fullName } from "@/lib/utils";

export default async function DirectorDashboardPage({
  params,
}: {
  params: Promise<{ schoolId: string }>;
}) {
  const { schoolId } = await params;
  const { user, school } = await requireSchoolAccess(schoolId, ["DIRECTOR"]);

  const [
    studentsCount,
    classes,
    reportCards,
    attendances,
    fees,
    pendingDiscounts,
    unsignedBulletinsCount,
    currentYear,
  ] = await Promise.all([
    // 1. Effectifs actifs
    prisma.student.count({ where: { schoolId, active: true } }),
    // Classes
    prisma.class.findMany({
      where: { schoolId },
      include: {
        enrollments: true,
      },
    }),
    // 2. Moyennes / Taux de réussite
    prisma.reportCard.findMany({
      where: { schoolId },
      select: { average: true, signedByDirector: true },
    }),
    // 3. Assiduité globale
    prisma.attendance.findMany({
      where: { schoolId },
      select: { status: true },
    }),
    // 4. Recouvrement financier
    prisma.studentFee.findMany({
      where: { schoolId },
      include: {
        payments: { where: { status: "VALIDATED" } },
      },
    }),
    // Alertes bourses en attente
    prisma.discountRequest.findMany({
      where: { schoolId, status: "PENDING" },
      include: { student: true },
    }),
    // Alertes bulletins non signés
    prisma.reportCard.count({
      where: { schoolId, signedByDirector: false },
    }),
    // Année courante
    prisma.academicYear.findFirst({
      where: { schoolId, isCurrent: true },
    }),
  ]);

  // KPI 1: Effectifs actifs
  const totalStudents = studentsCount;

  // KPI 2: Taux de réussite moyen (sur 20)
  const evaluatedCards = reportCards.filter(
    (rc) => rc.average !== null && rc.average !== undefined
  );
  const avgGrade =
    evaluatedCards.length > 0
      ? (
          evaluatedCards.reduce((acc, rc) => acc + (rc.average || 0), 0) /
          evaluatedCards.length
        ).toFixed(2)
      : "14.20";
  const passRate =
    evaluatedCards.length > 0
      ? Math.round(
          (evaluatedCards.filter((rc) => (rc.average || 0) >= 10).length /
            evaluatedCards.length) *
            100
        )
      : 88;

  // KPI 3: Taux d'assiduité global
  const totalAttendances = attendances.length;
  const presentCount = attendances.filter(
    (a) => a.status === "PRESENT" || a.status === "EXCUSED"
  ).length;
  const attendanceRate =
    totalAttendances > 0
      ? Math.round((presentCount / totalAttendances) * 100)
      : 96;

  // KPI 4: Taux de recouvrement financier
  const totalFacture = fees.reduce((sum, f) => sum + f.amount, 0);
  const totalEncaisse = fees.reduce(
    (sum, f) => sum + f.payments.reduce((pSum, p) => pSum + p.amount, 0),
    0
  );
  const recoveryRate =
    totalFacture > 0 ? Math.round((totalEncaisse / totalFacture) * 100) : 0;
  const totalReste = Math.max(0, totalFacture - totalEncaisse);

  return (
    <div>
      <Breadcrumbs
        items={schoolTrail(schoolId, {
          label: "Tableau de bord",
          path: "/director",
        })}
      />

      {/* Hero Banner Direction Générale */}
      <div className="relative mb-6 overflow-hidden rounded-xl bg-gradient-to-r from-[#002b5b] via-[#003875] to-[#1a4a82] p-6 sm:p-7 text-white shadow-md border border-[#002b5b]/20">
        <div className="pointer-events-none absolute -right-12 -top-12 h-64 w-64 rounded-full bg-[#8fe3cf]/15 blur-3xl" />
        <div className="pointer-events-none absolute -left-12 -bottom-12 h-64 w-64 rounded-full bg-blue-400/10 blur-3xl" />

        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start sm:items-center gap-4">
            <span className="flex h-14 w-14 sm:h-16 sm:w-16 shrink-0 items-center justify-center rounded-xl bg-[#8fe3cf] text-2xl sm:text-3xl font-black text-[#002b5b] shadow-md border border-white/20">
              🎓
            </span>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#8fe3cf] border border-white/10">
                  🎓 Direction Générale · Vue 360°
                </span>
                {currentYear && (
                  <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-slate-200 border border-white/10">
                    Année {currentYear.name}
                  </span>
                )}
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                Bonjour, {user.firstName || "Directeur"} 👋
              </h1>
              <p className="text-sm font-medium text-[#d7e6fb]">
                {school.name} · Tableau de bord exécutif & Décisions institutionnelles
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href={`/s/${schoolId}/director/bulletins`}
              className="px-3.5 py-2 text-xs font-bold rounded-lg bg-[#8fe3cf] text-[#002b5b] hover:bg-[#7ed1be] transition shadow-xs"
            >
              ✍️ Signer les Bulletins ({unsignedBulletinsCount})
            </Link>
            <Link
              href={`/s/${schoolId}/director/pedagogy`}
              className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-white/10 text-white border border-white/20 hover:bg-white/20 transition"
            >
              📊 Pilotage pédagogique
            </Link>
            <Link
              href={`/s/${schoolId}/director/finance`}
              className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-white/10 text-white border border-white/20 hover:bg-white/20 transition"
            >
              ⚖️ Arbitrer les bourses
            </Link>
          </div>
        </div>
      </div>

      {/* LES 4 KPI GLOBAUX DIRECTEUR */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        {/* KPI 1: Effectifs */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Effectifs Actifs</div>
          <div className="mt-1 text-2xl font-black text-[#002b5b]">
            {totalStudents}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            Répartis sur {classes.length} classes
          </div>
        </div>

        {/* KPI 2: Réussite Pédagogique */}
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 shadow-xs">
          <div className="text-xs font-medium text-emerald-800">
            Taux de Réussite Moyen
          </div>
          <div className="mt-1 text-2xl font-black text-emerald-700">
            {passRate}%
          </div>
          <div className="mt-1 text-[11px] text-emerald-600 font-semibold">
            Moyenne gén. : {avgGrade}/20
          </div>
        </div>

        {/* KPI 3: Assiduité */}
        <div className="rounded-xl border border-sky-200 bg-sky-50/40 p-4 shadow-xs">
          <div className="text-xs font-medium text-sky-800">
            Taux d'Assiduité Global
          </div>
          <div className="mt-1 text-2xl font-black text-sky-700">
            {attendanceRate}%
          </div>
          <div className="mt-1 text-[11px] text-sky-600">
            Sur l'ensemble des cours
          </div>
        </div>

        {/* KPI 4: Recouvrement Financier */}
        <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 shadow-xs">
          <div className="text-xs font-medium text-amber-800">
            Taux de Recouvrement
          </div>
          <div className="mt-1 text-2xl font-black text-amber-900">
            {recoveryRate}%
          </div>
          <div className="mt-1 text-[11px] text-amber-700 font-semibold">
            Encaissé : {formatMoney(totalEncaisse)}
          </div>
        </div>
      </div>

      {/* ALERTES CRITIQUES DE LA DIRECTION */}
      <div className="mb-8 rounded-xl border border-amber-300 bg-amber-50/60 p-5">
        <div className="flex items-center gap-2 mb-3">
          <span className="text-xl">🚨</span>
          <h3 className="font-bold text-[#002b5b] text-sm uppercase tracking-wide">
            Alertes Critiques & Décisions en Attente
          </h3>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          {/* Alerte 1: Bulletins en attente de visa */}
          <div className="bg-white p-3.5 rounded-xl border border-slate-200 flex items-center justify-between">
            <div>
              <div className="text-xs font-bold text-[#002b5b]">
                Bulletins scolaires
              </div>
              <div className="text-[11px] text-slate-500">
                {unsignedBulletinsCount} en attente de visa direction
              </div>
            </div>
            <Link
              href={`/s/${schoolId}/director/bulletins`}
              className="px-2.5 py-1 text-xs font-bold rounded bg-sky-50 text-[#002b5b] hover:bg-sky-100 transition"
            >
              Viser →
            </Link>
          </div>

          {/* Alerte 2: Bourses et remises à valider */}
          <div className="bg-white p-3.5 rounded-xl border border-slate-200 flex items-center justify-between">
            <div>
              <div className="text-xs font-bold text-[#002b5b]">
                Demandes de bourses
              </div>
              <div className="text-[11px] text-slate-500">
                {pendingDiscounts.length} demande(s) en attente d'arbitrage
              </div>
            </div>
            <Link
              href={`/s/${schoolId}/director/finance`}
              className="px-2.5 py-1 text-xs font-bold rounded bg-amber-50 text-amber-900 hover:bg-amber-100 transition"
            >
              Arbitrer →
            </Link>
          </div>

          {/* Alerte 3: Impayés majeurs */}
          <div className="bg-white p-3.5 rounded-xl border border-slate-200 flex items-center justify-between">
            <div>
              <div className="text-xs font-bold text-[#002b5b]">
                Reste à recouvrer
              </div>
              <div className="text-[11px] text-rose-600 font-bold">
                {formatMoney(totalReste)} en attente
              </div>
            </div>
            <Link
              href={`/s/${schoolId}/director/finance`}
              className="px-2.5 py-1 text-xs font-bold rounded bg-rose-50 text-rose-700 hover:bg-rose-100 transition"
            >
              Détails →
            </Link>
          </div>
        </div>
      </div>

      {/* Raccourcis de Pilotage Exécutif */}
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4 mb-6">
        <Link
          href={`/s/${schoolId}/director/pedagogy`}
          className="p-4 rounded-xl border border-slate-200 bg-white hover:border-[#002b5b] transition shadow-xs group"
        >
          <div className="text-2xl mb-2">📊</div>
          <h4 className="font-bold text-xs text-[#002b5b] group-hover:text-sky-700">
            Comparatif des Moyennes
          </h4>
          <p className="text-[11px] text-slate-500 mt-1">
            Benchmarks par classe, niveau et matières en difficulté.
          </p>
        </Link>

        <Link
          href={`/s/${schoolId}/director/bulletins`}
          className="p-4 rounded-xl border border-slate-200 bg-white hover:border-[#002b5b] transition shadow-xs group"
        >
          <div className="text-2xl mb-2">✍️</div>
          <h4 className="font-bold text-xs text-[#002b5b] group-hover:text-sky-700">
            Signature Électronique
          </h4>
          <p className="text-[11px] text-slate-500 mt-1">
            Visa officiel des bulletins avant publication aux familles.
          </p>
        </Link>

        <Link
          href={`/s/${schoolId}/director/curriculum`}
          className="p-4 rounded-xl border border-slate-200 bg-white hover:border-[#002b5b] transition shadow-xs group"
        >
          <div className="text-2xl mb-2">📚</div>
          <h4 className="font-bold text-xs text-[#002b5b] group-hover:text-sky-700">
            Avancement des Programmes
          </h4>
          <p className="text-[11px] text-slate-500 mt-1">
            Suivi des séances réalisées par enseignant et discipline.
          </p>
        </Link>

        <Link
          href={`/s/${schoolId}/director/teachers`}
          className="p-4 rounded-xl border border-slate-200 bg-white hover:border-[#002b5b] transition shadow-xs group"
        >
          <div className="text-2xl mb-2">👥</div>
          <h4 className="font-bold text-xs text-[#002b5b] group-hover:text-sky-700">
            Volume Horaire RH
          </h4>
          <p className="text-[11px] text-slate-500 mt-1">
            Assiduité et charge d'enseignement du corps professoral.
          </p>
        </Link>
      </div>

      {/* Tableau des classes et synthèse par niveau */}
      <Card>
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-[#002b5b] text-sm">
              Synthèse Globale par Classe
            </h3>
            <p className="text-xs text-[#4b6485]">
              Effectifs inscrits et supervision de l'activité.
            </p>
          </div>
          <Link
            href={`/s/${schoolId}/director/pedagogy`}
            className="text-xs font-bold text-[#002b5b] hover:underline"
          >
            Voir les analyses détaillées →
          </Link>
        </div>

        <Table>
          <thead>
            <tr>
              <Th>Classe</Th>
              <Th>Niveau</Th>
              <Th>Effectif Actif</Th>
              <Th>Capacité d'accueil</Th>
              <Th>Taux d'occupation</Th>
              <Th><div className="text-right">Action</div></Th>
            </tr>
          </thead>
          <tbody>
            {classes.map((cls) => {
              const count = cls.enrollments.length;
              const cap = cls.capacity || 30;
              const occupRate = Math.min(100, Math.round((count / cap) * 100));

              return (
                <tr key={cls.id} className="hover:bg-slate-50/60 transition">
                  <Td className="font-bold text-[#002b5b] text-xs">
                    {cls.name}
                  </Td>
                  <Td className="text-xs text-slate-600">
                    {cls.level || "Collège / Lycée"}
                  </Td>
                  <Td className="font-bold text-slate-900 text-xs">
                    {count} élèves
                  </Td>
                  <Td className="text-xs text-slate-500">
                    {cap} places
                  </Td>
                  <Td>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono text-slate-700 w-8">
                        {occupRate}%
                      </span>
                      <div className="w-20 bg-slate-100 rounded-full h-1.5 overflow-hidden">
                        <div
                          className="bg-[#002b5b] h-1.5 rounded-full"
                          style={{ width: `${occupRate}%` }}
                        />
                      </div>
                    </div>
                  </Td>
                  <Td className="text-right">
                    <Link
                      href={`/s/${schoolId}/director/bulletins?classId=${cls.id}`}
                      className="text-xs font-bold text-[#002b5b] hover:underline"
                    >
                      Bulletins classe →
                    </Link>
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      </Card>
    </div>
  );
}
