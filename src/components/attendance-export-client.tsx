"use client";

import { useState } from "react";
import Link from "next/link";
import { Card, Button } from "@/components/ui";

interface Props {
  schoolId: string;
  schoolName: string;
  options: {
    filieres: string[];
    academicYears: { id: string; name: string; isCurrent: boolean }[];
    levels: string[];
    classes: { id: string; name: string; filiere: string; level: string }[];
    subjects: { id: string; name: string }[];
    teachers: { id: string; name: string }[];
    students: { id: string; name: string; matricule: string; className: string }[];
  };
}

export function AttendanceExportClient({ schoolId, schoolName, options }: Props) {
  // Period Selection
  const [periodType, setPeriodType] = useState<"DAILY" | "WEEKLY" | "MONTHLY" | "CUSTOM">("CUSTOM");
  const [date, setDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [startDate, setStartDate] = useState<string>(
    new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10)
  );
  const [endDate, setEndDate] = useState<string>(new Date().toISOString().slice(0, 10));

  // Filters
  const [filiere, setFiliere] = useState<string>("");
  const [academicYearId, setAcademicYearId] = useState<string>("");
  const [level, setLevel] = useState<string>("");
  const [classId, setClassId] = useState<string>("");
  const [subjectId, setSubjectId] = useState<string>("");
  const [teacherId, setTeacherId] = useState<string>("");
  const [studentId, setStudentId] = useState<string>("");
  const [presenceType, setPresenceType] = useState<"ALL" | "PRESENT" | "ABSENT" | "LATE">("ALL");
  const [justificationStatus, setJustificationStatus] = useState<"ALL" | "JUSTIFIE" | "NON_JUSTIFIE" | "EN_ATTENTE">("ALL");

  // Content Mode
  const [contentMode, setContentMode] = useState<
    | "ALL_RECORDS"
    | "ABSENCES_ONLY"
    | "JUSTIFIED_ONLY"
    | "UNJUSTIFIED_ONLY"
    | "LATES_ONLY"
    | "STUDENT_HISTORY"
    | "GROUP_SUMMARY"
    | "FILIERE_SUMMARY"
  >("ALL_RECORDS");

  // Construct query parameters
  const queryParams = new URLSearchParams({
    type: "attendance",
    periodType,
    ...(periodType === "DAILY" ? { date } : {}),
    ...(periodType === "WEEKLY" || periodType === "MONTHLY" ? { date } : {}),
    ...(periodType === "CUSTOM" ? { startDate, endDate } : {}),
    ...(filiere ? { filiere } : {}),
    ...(academicYearId ? { academicYearId } : {}),
    ...(level ? { level } : {}),
    ...(classId ? { classId } : {}),
    ...(subjectId ? { subjectId } : {}),
    ...(teacherId ? { teacherId } : {}),
    ...(studentId ? { studentId } : {}),
    ...(presenceType !== "ALL" ? { presenceType } : {}),
    ...(justificationStatus !== "ALL" ? { justificationStatus } : {}),
    contentMode,
  }).toString();

  const excelUrl = `/s/${schoolId}/export/download?${queryParams}`;
  const pdfUrl = `/s/${schoolId}/export/pdf?${queryParams}`;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="pb-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
            Surveillance Générale & Contrôle d'Assiduité
          </span>
          <h1 className="text-xl sm:text-2xl font-black text-[#002b5b]">
            Centre d'Exportation des Présences & Absences
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Générez des rapports certifiés aux formats Excel (.xlsx) et PDF selon vos critères et périodes.
          </p>
        </div>

        <Link
          href={`/s/${schoolId}`}
          className="text-xs font-semibold text-[#002b5b] hover:underline self-start sm:self-auto"
        >
          ← Retour au tableau de bord
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Colonne 1 & 2: Configuration des Critères */}
        <div className="lg:col-span-2 space-y-6">
          {/* Section 1: Contenu du Rapport */}
          <Card className="p-5">
            <h3 className="font-bold text-xs uppercase tracking-wider text-[#002b5b] mb-3">
              1. Type de Contenu Souhaité
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {[
                { id: "ALL_RECORDS", label: "Liste complète des présences et absences", desc: "Tous les pointages individuels" },
                { id: "ABSENCES_ONLY", label: "Liste de toutes les absences", desc: "Justifiées et non justifiées confondues" },
                { id: "JUSTIFIED_ONLY", label: "Liste des absences justifiées", desc: "Avec certificat ou motif validé" },
                { id: "UNJUSTIFIED_ONLY", label: "Liste des absences non justifiées", desc: "Impactant les seuils et pénalités" },
                { id: "LATES_ONLY", label: "Liste des retards", desc: "Pointages avec statut retard" },
                { id: "STUDENT_HISTORY", label: "Historique d'un étudiant spécifique", desc: "Relevé individuel complet" },
                { id: "GROUP_SUMMARY", label: "Bilan d'assiduité par groupe / classe", desc: "Statistiques et taux par groupe" },
                { id: "FILIERE_SUMMARY", label: "Bilan d'assiduité par filière", desc: "Synthèse générale par filière" },
              ].map((opt) => (
                <label
                  key={opt.id}
                  onClick={() => setContentMode(opt.id as any)}
                  className={`p-3 rounded-xl border cursor-pointer transition text-left flex flex-col justify-between ${
                    contentMode === opt.id
                      ? "border-[#002b5b] bg-sky-50/60 ring-1 ring-[#002b5b]"
                      : "border-slate-200 bg-white hover:bg-slate-50"
                  }`}
                >
                  <span className="text-xs font-bold text-[#002b5b]">{opt.label}</span>
                  <span className="text-[11px] text-slate-500 mt-1">{opt.desc}</span>
                </label>
              ))}
            </div>

            {contentMode === "STUDENT_HISTORY" && (
              <div className="mt-4 pt-4 border-t border-slate-200">
                <label className="text-xs font-bold text-[#002b5b] block mb-1">
                  Sélectionnez l'étudiant concerné *
                </label>
                <select
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  className="w-full text-xs font-semibold p-2.5 rounded-lg border border-slate-300 bg-white focus:border-[#002b5b] outline-hidden"
                >
                  <option value="">Sélectionnez un étudiant...</option>
                  {options.students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.matricule}) — {s.className}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </Card>

          {/* Section 2: Sélection de la Période */}
          <Card className="p-5">
            <h3 className="font-bold text-xs uppercase tracking-wider text-[#002b5b] mb-3">
              2. Sélection de la Période Temporelle
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
              {[
                { id: "DAILY", label: "Journalier" },
                { id: "WEEKLY", label: "Hebdomadaire" },
                { id: "MONTHLY", label: "Mensuel" },
                { id: "CUSTOM", label: "Période Personnalisée" },
              ].map((p) => (
                <button
                  type="button"
                  key={p.id}
                  onClick={() => setPeriodType(p.id as any)}
                  className={`p-2.5 text-xs font-bold rounded-xl border transition ${
                    periodType === p.id
                      ? "border-[#002b5b] bg-[#002b5b] text-white shadow-2xs"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {periodType === "DAILY" && (
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Sélectionnez la date du jour :
                </label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="text-xs font-semibold p-2 rounded-lg border border-slate-300 bg-white"
                />
              </div>
            )}

            {(periodType === "WEEKLY" || periodType === "MONTHLY") && (
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Date de référence dans la période :
                </label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="text-xs font-semibold p-2 rounded-lg border border-slate-300 bg-white"
                />
              </div>
            )}

            {periodType === "CUSTOM" && (
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Date de début :
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full text-xs font-semibold p-2 rounded-lg border border-slate-300 bg-white"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Date de fin :
                  </label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full text-xs font-semibold p-2 rounded-lg border border-slate-300 bg-white"
                  />
                </div>
              </div>
            )}
          </Card>

          {/* Section 3: Filtres Multi-Niveaux */}
          <Card className="p-5">
            <h3 className="font-bold text-xs uppercase tracking-wider text-[#002b5b] mb-3">
              3. Filtres Multicritères
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Filière */}
              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">Filière</label>
                <select
                  value={filiere}
                  onChange={(e) => setFiliere(e.target.value)}
                  className="w-full text-xs font-semibold p-2 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="">Toutes les filières</option>
                  {options.filieres.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>

              {/* Année */}
              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">Année Univ.</label>
                <select
                  value={academicYearId}
                  onChange={(e) => setAcademicYearId(e.target.value)}
                  className="w-full text-xs font-semibold p-2 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="">Année en cours</option>
                  {options.academicYears.map((ay) => (
                    <option key={ay.id} value={ay.id}>
                      {ay.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Niveau */}
              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">Niveau</label>
                <select
                  value={level}
                  onChange={(e) => setLevel(e.target.value)}
                  className="w-full text-xs font-semibold p-2 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="">Tous les niveaux</option>
                  {options.levels.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
              </div>

              {/* Groupe / Classe */}
              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">Groupe / Classe</label>
                <select
                  value={classId}
                  onChange={(e) => setClassId(e.target.value)}
                  className="w-full text-xs font-semibold p-2 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="">Tous les groupes</option>
                  {options.classes
                    .filter((c) => !filiere || c.filiere === filiere)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </div>

              {/* Matière */}
              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">Matière</label>
                <select
                  value={subjectId}
                  onChange={(e) => setSubjectId(e.target.value)}
                  className="w-full text-xs font-semibold p-2 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="">Toutes les matières</option>
                  {options.subjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Enseignant */}
              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">Enseignant</label>
                <select
                  value={teacherId}
                  onChange={(e) => setTeacherId(e.target.value)}
                  className="w-full text-xs font-semibold p-2 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="">Tous les enseignants</option>
                  {options.teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </Card>
        </div>

        {/* Colonne 3: Panneau d'Exportation & Rapports Prédéfinis */}
        <div className="space-y-6">
          <Card className="p-5 bg-gradient-to-br from-white to-slate-50 border-2 border-[#002b5b]/30 shadow-md">
            <h3 className="font-bold text-sm text-[#002b5b] mb-1">
              Générer l'Export
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Téléchargez immédiatement le fichier ou ouvrez l'aperçu avant impression PDF.
            </p>

            <div className="space-y-3">
              <a
                href={excelUrl}
                download
                className="w-full p-3 rounded-xl bg-[#002b5b] text-white font-bold text-xs hover:bg-[#001f42] transition shadow-xs flex items-center justify-center gap-2"
              >
                <svg className="w-4 h-4 stroke-current fill-none" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                <span>Télécharger en Excel (.xlsx)</span>
              </a>

              <Link
                href={pdfUrl}
                target="_blank"
                className="w-full p-3 rounded-xl bg-[#8fe3cf] text-[#002b5b] font-bold text-xs hover:bg-[#7dd4c0] transition shadow-xs flex items-center justify-center gap-2"
              >
                <svg className="w-4 h-4 stroke-current fill-none" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
                </svg>
                <span>Ouvrir l'Aperçu / Imprimer PDF</span>
              </Link>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-200 text-[10px] text-slate-400">
              Nommage normalisé automatique, en-tête officiel certifié et traçabilité au registre d'audit.
            </div>
          </Card>

          {/* Rapports Prédéfinis One-Click */}
          <Card className="p-5">
            <h3 className="font-bold text-xs uppercase tracking-wider text-[#002b5b] mb-1">
              Rapports Prédéfinis Automatiques
            </h3>
            <p className="text-[11px] text-slate-400 mb-3">
              Téléchargements en un clic des synthèses standardisées :
            </p>

            <div className="space-y-2">
              {[
                { code: "daily-absences", label: "Rapport quotidien des absences", badge: "Aujourd'hui" },
                { code: "weekly-filiere", label: "Rapport hebdomadaire par filière", badge: "Filières" },
                { code: "monthly-group", label: "Rapport mensuel par groupe", badge: "Groupes" },
                { code: "threshold-15", label: "Rapport des étudiants > 15%", badge: "Critique" },
                { code: "unjustified-absences", label: "Rapport des absences non justifiées", badge: "Pénalités" },
              ].map((rep) => (
                <div
                  key={rep.code}
                  className="p-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 transition flex items-center justify-between text-xs"
                >
                  <div>
                    <span className="font-bold text-slate-800 block text-[11px]">{rep.label}</span>
                    <span className="text-[9px] text-slate-400 font-semibold uppercase">{rep.badge}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <a
                      href={`/s/${schoolId}/export/download?type=predefined&reportCode=${rep.code}`}
                      download
                      className="px-2 py-1 text-[11px] font-bold rounded bg-slate-100 text-[#002b5b] hover:bg-slate-200 transition"
                      title="Télécharger Excel"
                    >
                      XLSX
                    </a>
                    <Link
                      href={`/s/${schoolId}/export/pdf?type=predefined&reportCode=${rep.code}`}
                      target="_blank"
                      className="px-2 py-1 text-[11px] font-bold rounded bg-[#8fe3cf]/40 text-[#002b5b] hover:bg-[#8fe3cf] transition"
                      title="Imprimer PDF"
                    >
                      PDF
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
