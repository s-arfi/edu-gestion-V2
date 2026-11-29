"use client";

import { useState } from "react";
import Link from "next/link";
import { DirectorAnalyticsData } from "@/lib/analytics";
import { Card, Badge, Table, Th, Td } from "@/components/ui";

interface Props {
  schoolId: string;
  schoolName: string;
  directorName: string;
  unsignedBulletinsCount: number;
  initialData: DirectorAnalyticsData;
}

export function DirectorDashboardClient({
  schoolId,
  schoolName,
  directorName,
  unsignedBulletinsCount,
  initialData,
}: Props) {
  const data = initialData;
  const [selectedFiliereTab, setSelectedFiliereTab] = useState<string>(
    data.filierePerformance[0]?.filiere || ""
  );

  return (
    <div className="space-y-6">
      {/* 1. Hero Banner Direction Générale */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#002b5b] via-[#003875] to-[#124b88] p-5 sm:p-7 text-white shadow-md">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="flex items-start sm:items-center gap-4">
            <span className="flex h-14 w-14 sm:h-16 sm:w-16 shrink-0 items-center justify-center rounded-2xl bg-[#8fe3cf] text-2xl sm:text-3xl font-black text-[#002b5b] shadow-md border border-white/20">
              {schoolName.charAt(0).toUpperCase()}
            </span>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#8fe3cf]">
                  Direction Générale
                </span>
                <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] text-slate-200">
                  {schoolName}
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                Bonjour, {directorName}
              </h1>
              <p className="text-xs sm:text-sm text-[#d7e6fb]">
                Supervision exécutive : résultats académiques, assiduité institutionnelle et décisions stratégiques.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-center">
            <Link
              href={`/s/${schoolId}/director/bulletins`}
              className="px-3.5 py-2 text-xs font-bold rounded-xl bg-[#8fe3cf] text-[#002b5b] hover:bg-[#7dd4c0] transition shadow-xs flex items-center gap-2"
            >
              <span>Signer les Bulletins ({unsignedBulletinsCount})</span>
            </Link>
            <Link
              href={`/s/${schoolId}/export/pdf?type=predefined&reportCode=results-filiere`}
              target="_blank"
              className="px-3.5 py-2 text-xs font-semibold rounded-xl bg-white/10 text-white border border-white/20 hover:bg-white/20 transition flex items-center gap-1.5"
            >
              <span>Rapport Direction PDF →</span>
            </Link>
          </div>
        </div>
      </div>

      {/* 2. Indicateurs Clés de Gouvernance */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1 */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
            Effectif Global
          </span>
          <div className="mt-1 text-2xl font-black text-[#002b5b]">
            {data.totalStudents}
          </div>
          <span className="text-[10px] text-slate-400 block mt-0.5">
            Étudiants actifs inscrits
          </span>
        </div>

        {/* KPI 2 */}
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-2xs">
          <span className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider block">
            Taux d'Assiduité Institutionnel
          </span>
          <div className="mt-1 text-2xl font-black text-emerald-700">
            {data.attendanceRate}%
          </div>
          <span className="text-[10px] text-emerald-600 block mt-0.5">
            Moyenne sur l'ensemble des cours
          </span>
        </div>

        {/* KPI 3 */}
        <div className="rounded-xl border-2 border-rose-500 bg-rose-50 p-4 shadow-2xs">
          <span className="text-[11px] font-bold text-rose-800 uppercase tracking-wider block">
            Non Éligibles aux Examens
          </span>
          <div className="mt-1 text-2xl font-black text-rose-700">
            {data.nonEligibleExamStudentsCount}
          </div>
          <span className="text-[10px] text-rose-700 font-semibold block mt-0.5">
            Seuil de 15% (≥ 5 séances à 3%)
          </span>
        </div>

        {/* KPI 4 */}
        <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-4 shadow-2xs">
          <span className="text-[11px] font-bold text-sky-800 uppercase tracking-wider block">
            Corps Enseignant Supervisé
          </span>
          <div className="mt-1 text-2xl font-black text-sky-800">
            {data.teacherAttendanceStats.length}
          </div>
          <span className="text-[10px] text-sky-600 block mt-0.5">
            Professeurs en exercice actif
          </span>
        </div>
      </div>

      {/* 3. Comparatif des Performances & Assiduité par Filière */}
      <Card className="p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 mb-4 gap-2">
          <div>
            <h3 className="font-bold text-sm text-[#002b5b]">
              Performances et Assiduité Comparées par Filière
            </h3>
            <p className="text-xs text-slate-400">
              Indicateurs de pilotage stratégique par filière d'enseignement.
            </p>
          </div>
          <Link
            href={`/s/${schoolId}/export/download?type=predefined&reportCode=weekly-filiere`}
            className="text-xs font-bold text-[#002b5b] hover:underline self-start sm:self-auto"
          >
            Exporter le bilan filières (.xlsx) →
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {data.filierePerformance.map((f) => (
            <div
              key={f.filiere}
              className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-xs text-[#002b5b]">{f.filiere}</span>
                <span className="text-[11px] font-bold text-slate-500 bg-white px-2 py-0.5 rounded border border-slate-200">
                  {f.studentCount} étudiants
                </span>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-600">Assiduité</span>
                  <strong className="text-emerald-700">{f.attendanceRate}%</strong>
                </div>
                <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-emerald-600 h-full rounded-full"
                    style={{ width: `${f.attendanceRate}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-600">Taux d'absence</span>
                  <strong className={f.absenceRate >= 15 ? "text-rose-700" : "text-slate-800"}>
                    {f.absenceRate}%
                  </strong>
                </div>
                <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      f.absenceRate >= 15 ? "bg-rose-600" : "bg-amber-500"
                    }`}
                    style={{ width: `${Math.min(100, f.absenceRate * 4)}%` }}
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200 text-[10px] text-slate-400 flex justify-between">
                <span>{f.absentSessions} absences</span>
                <span>{f.totalSessions} séances auditées</span>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* 4. Évolution des Résultats Académiques & Moyennes par Filière / Groupe */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Évolution Résultats par Trimestre / Période */}
        <Card className="p-5">
          <div className="pb-3 border-b border-slate-100 mb-4">
            <h3 className="font-bold text-sm text-[#002b5b]">
              Évolution des Résultats Académiques
            </h3>
            <p className="text-xs text-slate-400">
              Progression des moyennes générales et taux de validation par période.
            </p>
          </div>

          <div className="space-y-4 pt-1">
            {data.academicResultsEvolution.map((res) => (
              <div key={res.termName} className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs text-[#002b5b]">{res.termName}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black text-[#002b5b] bg-slate-100 px-2 py-0.5 rounded">
                      Moyenne : {res.averageGrade} / 20
                    </span>
                    <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                      Taux réussite : {res.passRate}%
                    </span>
                  </div>
                </div>
                <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-[#002b5b] h-full rounded-full"
                    style={{ width: `${res.passRate}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* Moyennes par Filière & Groupe */}
        <Card className="p-5">
          <div className="pb-3 border-b border-slate-100 mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-sm text-[#002b5b]">
                Moyennes Générales par Groupe
              </h3>
              <p className="text-xs text-slate-400">
                Performance académique par groupe d'étudiants.
              </p>
            </div>
            <Link
              href={`/s/${schoolId}/export/download?type=predefined&reportCode=averages-group`}
              className="text-xs font-bold text-[#002b5b] hover:underline"
            >
              Export (.xlsx) →
            </Link>
          </div>

          <div className="max-h-72 overflow-y-auto space-y-2.5 pr-1">
            {data.generalAveragesByFiliereAndGroup.flatMap((f) =>
              f.groups.map((g) => (
                <div
                  key={g.className}
                  className="flex items-center justify-between p-3 rounded-lg border border-slate-100 bg-slate-50/70 hover:bg-slate-100 transition text-xs"
                >
                  <div>
                    <span className="font-bold text-[#002b5b]">{g.className}</span>
                    <span className="text-[11px] text-slate-400 ml-2">({f.filiere})</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-slate-500 font-mono text-[11px]">{g.studentCount} élèves</span>
                    <strong className="text-xs font-black text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200">
                      {g.average} / 20
                    </strong>
                    <span className="text-[11px] font-bold text-emerald-700 w-12 text-right">
                      {g.passRate}%
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      {/* 5. Comparaison des Taux d'Absence entre Groupes */}
      <Card>
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-[#002b5b] text-sm">
              Comparatif d'Assiduité par Groupe / Classe ({data.groupAbsenceRates.length})
            </h3>
            <p className="text-xs text-slate-400">
              Surveillance transversale des taux d'absentéisme par classe.
            </p>
          </div>
          <Link
            href={`/s/${schoolId}/export/download?type=predefined&reportCode=monthly-group`}
            className="text-xs font-bold text-[#002b5b] hover:underline"
          >
            Télécharger le rapport mensuel Excel →
          </Link>
        </div>

        <div className="overflow-x-auto">
          <Table>
            <thead>
              <tr>
                <Th>Groupe</Th>
                <Th>Filière</Th>
                <Th>Niveau</Th>
                <Th>Effectif</Th>
                <Th>Séances Auditées</Th>
                <Th>Taux d'Absence</Th>
                <Th>Taux d'Assiduité</Th>
                <Th><div className="text-right">Alerte Direction</div></Th>
              </tr>
            </thead>
            <tbody>
              {data.groupAbsenceRates.map((g) => (
                <tr key={g.classId} className="hover:bg-slate-50/60 transition">
                  <Td className="font-bold text-xs text-[#002b5b]">{g.className}</Td>
                  <Td className="text-xs text-slate-600">{g.filiere}</Td>
                  <Td className="text-xs text-slate-500">{g.level}</Td>
                  <Td className="text-xs font-semibold text-slate-800">{g.studentCount} élèves</Td>
                  <Td className="text-xs font-mono text-slate-600">{g.totalSessions}</Td>
                  <Td>
                    <span
                      className={`text-xs font-bold ${
                        g.absenceRate >= 15 ? "text-rose-700" : "text-slate-800"
                      }`}
                    >
                      {g.absenceRate}%
                    </span>
                  </Td>
                  <Td className="text-xs font-bold text-emerald-800">{g.attendanceRate}%</Td>
                  <Td className="text-right">
                    {g.absenceRate >= 15 ? (
                      <Badge tone="danger">Critique (&gt;15%)</Badge>
                    ) : g.absenceRate >= 10 ? (
                      <Badge tone="warning">Vigilance</Badge>
                    ) : (
                      <Badge tone="success">Conforme</Badge>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </div>
      </Card>

      {/* 6. Statistiques de Présence par Enseignant */}
      <Card>
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-[#002b5b] text-sm">
              Suivi de l'Assiduité par Enseignant
            </h3>
            <p className="text-xs text-slate-400">
              Séances réalisées et taux de présence effective des étudiants dans leurs cours.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <Table>
            <thead>
              <tr>
                <Th>Enseignant</Th>
                <Th>Discipline / Spécialité</Th>
                <Th>Séances Planifiées</Th>
                <Th>Séances Pointées</Th>
                <Th>Taux de Présence Élèves</Th>
                <Th><div className="text-right">Statut Suivi</div></Th>
              </tr>
            </thead>
            <tbody>
              {data.teacherAttendanceStats.map((t) => (
                <tr key={t.teacherId} className="hover:bg-slate-50/60 transition">
                  <Td className="font-bold text-xs text-[#002b5b]">{t.teacherName}</Td>
                  <Td className="text-xs text-slate-600">{t.specialty}</Td>
                  <Td className="text-xs font-mono text-slate-500">{t.sessionsPlanned} h</Td>
                  <Td className="text-xs font-mono text-slate-800 font-bold">{t.sessionsRecorded} séances</Td>
                  <Td>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-emerald-800 font-mono">
                        {t.studentAttendanceRate}%
                      </span>
                      <div className="w-16 bg-slate-100 h-1.5 rounded-full overflow-hidden">
                        <div
                          className="bg-emerald-600 h-full rounded-full"
                          style={{ width: `${t.studentAttendanceRate}%` }}
                        />
                      </div>
                    </div>
                  </Td>
                  <Td className="text-right">
                    <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                      Conforme
                    </span>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </div>
      </Card>
    </div>
  );
}
