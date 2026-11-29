"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { AdminAnalyticsData, StudentVigilanceItem } from "@/lib/analytics";
import { Card, Badge, Table, Th, Td } from "@/components/ui";

interface Props {
  schoolId: string;
  schoolName: string;
  initialData: AdminAnalyticsData;
}

export function AdminDashboardClient({ schoolId, schoolName, initialData }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  // Filters state
  const [filiere, setFiliere] = useState(searchParams.get("filiere") || "");
  const [academicYearId, setAcademicYearId] = useState(searchParams.get("academicYearId") || "");
  const [level, setLevel] = useState(searchParams.get("level") || "");
  const [classId, setClassId] = useState(searchParams.get("classId") || "");
  const [subjectId, setSubjectId] = useState(searchParams.get("subjectId") || "");
  const [teacherId, setTeacherId] = useState(searchParams.get("teacherId") || "");
  const [startDate, setStartDate] = useState(searchParams.get("startDate") || "");
  const [endDate, setEndDate] = useState(searchParams.get("endDate") || "");

  // Advanced filters visibility toggle (default false for clean simplicity)
  const hasActiveFilters = Boolean(
    filiere || academicYearId || level || classId || subjectId || teacherId || startDate || endDate
  );
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(hasActiveFilters);
  const [showGuide, setShowGuide] = useState(true);

  // Active admin table tab
  const [activeTableTab, setActiveTableTab] = useState<
    "top" | "exceeded" | "approaching" | "repetitive" | "pending" | "groups"
  >("top");

  // Table search & pagination state
  const [tableSearch, setTableSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 8;

  // Active chart view mode (weekly vs monthly)
  const [timelineMode, setTimelineMode] = useState<"weekly" | "monthly">("weekly");

  const applyFilters = (newParams: Record<string, string>) => {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(newParams).forEach(([k, v]) => {
      if (v) params.set(k, v);
      else params.delete(k);
    });
    startTransition(() => {
      router.push(`${pathname}?${params.toString()}`);
    });
  };

  const handleResetFilters = () => {
    setFiliere("");
    setAcademicYearId("");
    setLevel("");
    setClassId("");
    setSubjectId("");
    setTeacherId("");
    setStartDate("");
    setEndDate("");
    startTransition(() => {
      router.push(pathname);
    });
  };

  const data = initialData;

  // Build query string for export buttons
  const exportQuery = new URLSearchParams({
    ...(filiere ? { filiere } : {}),
    ...(academicYearId ? { academicYearId } : {}),
    ...(level ? { level } : {}),
    ...(classId ? { classId } : {}),
    ...(subjectId ? { subjectId } : {}),
    ...(teacherId ? { teacherId } : {}),
    ...(startDate ? { startDate } : {}),
    ...(endDate ? { endDate } : {}),
  }).toString();

  // Filter students in current table
  const filterList = (items: StudentVigilanceItem[]) => {
    if (!tableSearch.trim()) return items;
    const q = tableSearch.toLowerCase();
    return items.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.matricule.toLowerCase().includes(q) ||
        s.className.toLowerCase().includes(q) ||
        s.filiere.toLowerCase().includes(q)
    );
  };

  return (
    <div className="space-y-6">
      {/* 1. Header Banner & Quick Export Bar */}
      <div className="rounded-2xl bg-gradient-to-r from-[#002b5b] via-[#003875] to-[#124b88] p-5 sm:p-7 text-white shadow-md relative overflow-hidden">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="rounded-full bg-white/15 px-3 py-0.5 text-xs font-bold uppercase tracking-wider text-[#8fe3cf]">
                Surveillance Générale & Administration
              </span>
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs text-slate-200">
                {schoolName}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Tableau de Bord Centralisé d'Assiduité
            </h1>
            <p className="text-xs sm:text-sm text-[#d7e6fb] mt-1 max-w-2xl">
              Pilotage des présences, détection du seuil réglementaire (15%) et exportation des rapports officiels.
            </p>
          </div>

          {/* Boutons d'export rapide en 1 clic */}
          <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-center">
            <Link
              href={`/s/${schoolId}/export/download?type=attendance&${exportQuery}`}
              className="px-4 py-2.5 text-xs font-bold rounded-xl bg-white text-[#002b5b] hover:bg-slate-100 transition shadow-xs flex items-center gap-2"
              title="Télécharger l'ensemble des données visibles en Excel"
            >
              <svg className="w-4 h-4 stroke-current fill-none" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <span>Export Excel (.xlsx)</span>
            </Link>

            <Link
              href={`/s/${schoolId}/export/pdf?type=attendance&${exportQuery}`}
              target="_blank"
              className="px-4 py-2.5 text-xs font-bold rounded-xl bg-[#8fe3cf] text-[#002b5b] hover:bg-[#7dd4c0] transition shadow-xs flex items-center gap-2"
              title="Ouvrir l'aperçu PDF officiel pour impression"
            >
              <svg className="w-4 h-4 stroke-current fill-none" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
              </svg>
              <span>Imprimer / PDF</span>
            </Link>

            <Link
              href={`/s/${schoolId}/attendance/export`}
              className="px-3.5 py-2.5 text-xs font-semibold rounded-xl bg-white/10 text-white border border-white/20 hover:bg-white/20 transition flex items-center gap-1.5"
            >
              <span>Centre d'Exports →</span>
            </Link>
          </div>
        </div>
      </div>

      {/* 2. Guide de Prise en Main Rapide (Facile à apprendre) */}
      {showGuide && (
        <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 relative text-xs text-[#002b5b] shadow-2xs">
          <button
            type="button"
            onClick={() => setShowGuide(false)}
            className="absolute top-3 right-3 text-slate-400 hover:text-slate-700 p-1 rounded"
            title="Masquer ce guide"
            aria-label="Fermer le guide"
          >
            <svg className="w-4 h-4 stroke-current fill-none" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
          <span className="font-bold text-sm block mb-1">
            Guide d'utilisation en 3 étapes simples :
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-2 text-slate-700">
            <div className="bg-white/80 p-3 rounded-lg border border-blue-100">
              <strong className="block text-[#002b5b] mb-0.5">Étape 1 : Observez les 10 compteurs</strong>
              <span>Visualisez immédiatement le total d'élèves, les présences, et l'alerte rouge des étudiants dépassant le seuil de 15% (règle officielle : 1 séance d'absence = 3%, seuil éliminatoire dès 5 séances).</span>
            </div>
            <div className="bg-white/80 p-3 rounded-lg border border-blue-100">
              <strong className="block text-[#002b5b] mb-0.5">Étape 2 : Filtrez en 1 clic</strong>
              <span>Cliquez sur les raccourcis de filières ou sur un onglet du tableau (ex: Dépassant 15%) pour voir la liste nominative.</span>
            </div>
            <div className="bg-white/80 p-3 rounded-lg border border-blue-100">
              <strong className="block text-[#002b5b] mb-0.5">Étape 3 : Exportez vos rapports</strong>
              <span>Cliquez sur "Export Excel (.xlsx)" ou "Imprimer / PDF" pour obtenir vos documents officiels certifiés.</span>
            </div>
          </div>
        </div>
      )}

      {/* 3. Filtres Rapides & Filtres Avancés Repliables */}
      <Card className="p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <span className="font-bold text-xs uppercase tracking-wider text-[#002b5b] block">
              Filtres d'Analyse Rapides (1 Clic)
            </span>
            <p className="text-[11px] text-slate-400">
              Cliquez sur une filière ou une vue pour filtrer instantanément toute la page :
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAdvancedFilters((v) => !v)}
              className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 transition flex items-center gap-1.5"
            >
              <span>{showAdvancedFilters ? "Masquer les filtres détaillés" : "Filtres détaillés (Dates, Profs...)"}</span>
              <span className="text-[10px] font-bold">{showAdvancedFilters ? "▲" : "▼"}</span>
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="text-xs font-bold text-rose-700 hover:underline px-2 py-1"
              >
                Réinitialiser tout
              </button>
            )}
          </div>
        </div>

        {/* Pilules de filtres rapides */}
        <div className="flex flex-wrap items-center gap-2 pt-3">
          <button
            type="button"
            onClick={handleResetFilters}
            className={`px-3 py-1.5 text-xs font-bold rounded-lg transition ${
              !filiere && !level && !classId
                ? "bg-[#002b5b] text-white shadow-2xs"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            Vue globale (Tout l'établissement)
          </button>

          {data.filterOptions.filieres.map((f) => (
            <button
              type="button"
              key={f}
              onClick={() => {
                const nextF = filiere === f ? "" : f;
                setFiliere(nextF);
                applyFilters({ filiere: nextF, classId: "" });
              }}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition ${
                filiere === f
                  ? "bg-[#002b5b] text-white shadow-2xs"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {f}
            </button>
          ))}

          <button
            type="button"
            onClick={() => {
              setActiveTableTab("exceeded");
              const el = document.getElementById("admin-tables-section");
              el?.scrollIntoView({ behavior: "smooth" });
            }}
            className="px-3 py-1.5 text-xs font-bold rounded-lg bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 transition"
          >
            Voir les Dépassant 15% ({data.exceededThresholdCount})
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTableTab("pending");
              const el = document.getElementById("admin-tables-section");
              el?.scrollIntoView({ behavior: "smooth" });
            }}
            className="px-3 py-1.5 text-xs font-bold rounded-lg bg-orange-50 text-orange-800 border border-orange-200 hover:bg-orange-100 transition"
          >
            Justificatifs en Attente ({data.pendingJustificationsCount})
          </button>
        </div>

        {/* Panneau des filtres avancés (Repliable) */}
        {showAdvancedFilters && (
          <div className="mt-4 pt-4 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">Filière</label>
              <select
                value={filiere}
                onChange={(e) => {
                  setFiliere(e.target.value);
                  applyFilters({ filiere: e.target.value });
                }}
                className="w-full text-xs font-semibold p-2 rounded-lg border border-slate-300 bg-white"
              >
                <option value="">Toutes filières</option>
                {data.filterOptions.filieres.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">Année Univ.</label>
              <select
                value={academicYearId}
                onChange={(e) => {
                  setAcademicYearId(e.target.value);
                  applyFilters({ academicYearId: e.target.value });
                }}
                className="w-full text-xs font-semibold p-2 rounded-lg border border-slate-300 bg-white"
              >
                <option value="">Année active</option>
                {data.filterOptions.academicYears.map((ay) => (
                  <option key={ay.id} value={ay.id}>
                    {ay.name} {ay.isCurrent ? "(En cours)" : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">Niveau d'étude</label>
              <select
                value={level}
                onChange={(e) => {
                  setLevel(e.target.value);
                  applyFilters({ level: e.target.value });
                }}
                className="w-full text-xs font-semibold p-2 rounded-lg border border-slate-300 bg-white"
              >
                <option value="">Tous niveaux</option>
                {data.filterOptions.levels.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">Groupe / Classe</label>
              <select
                value={classId}
                onChange={(e) => {
                  setClassId(e.target.value);
                  applyFilters({ classId: e.target.value });
                }}
                className="w-full text-xs font-semibold p-2 rounded-lg border border-slate-300 bg-white"
              >
                <option value="">Tous les groupes</option>
                {data.filterOptions.classes
                  .filter((c) => !filiere || c.filiere === filiere)
                  .map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name}
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">Matière</label>
              <select
                value={subjectId}
                onChange={(e) => {
                  setSubjectId(e.target.value);
                  applyFilters({ subjectId: e.target.value });
                }}
                className="w-full text-xs font-semibold p-2 rounded-lg border border-slate-300 bg-white"
              >
                <option value="">Toutes matières</option>
                {data.filterOptions.subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">Date Début</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  applyFilters({ startDate: e.target.value });
                }}
                className="w-full text-xs font-semibold p-2 rounded-lg border border-slate-300 bg-white"
              />
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">Date Fin</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  applyFilters({ endDate: e.target.value });
                }}
                className="w-full text-xs font-semibold p-2 rounded-lg border border-slate-300 bg-white"
              />
            </div>
          </div>
        )}
      </Card>

      {/* 4. Les 10 Indicateurs Clés (KPIs) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
            Total Étudiants
          </span>
          <div className="mt-1 text-2xl font-black text-[#002b5b]">
            {data.totalStudents}
          </div>
          <span className="text-[10px] text-slate-400 block mt-0.5">
            Effectifs inscrits
          </span>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-2xs">
          <span className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider block">
            Étudiants Présents
          </span>
          <div className="mt-1 text-2xl font-black text-emerald-700">
            {data.presentCount}
          </div>
          <span className="text-[10px] text-emerald-600 block mt-0.5">
            Pointages conformes
          </span>
        </div>

        <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-4 shadow-2xs">
          <span className="text-[11px] font-bold text-rose-800 uppercase tracking-wider block">
            Total Absences
          </span>
          <div className="mt-1 text-2xl font-black text-rose-700">
            {data.absentCount}
          </div>
          <span className="text-[10px] text-rose-600 block mt-0.5">
            Justifiées + non justifiées
          </span>
        </div>

        <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-4 shadow-2xs">
          <span className="text-[11px] font-bold text-sky-800 uppercase tracking-wider block">
            Absences Justifiées
          </span>
          <div className="mt-1 text-2xl font-black text-sky-700">
            {data.justifiedCount}
          </div>
          <span className="text-[10px] text-sky-600 block mt-0.5">
            Certificats validés
          </span>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 shadow-2xs">
          <span className="text-[11px] font-bold text-amber-800 uppercase tracking-wider block">
            Non Justifiées
          </span>
          <div className="mt-1 text-2xl font-black text-amber-700">
            {data.unjustifiedCount}
          </div>
          <span className="text-[10px] text-amber-600 block mt-0.5">
            Pénalisantes
          </span>
        </div>

        <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 shadow-2xs">
          <span className="text-[11px] font-bold text-indigo-800 uppercase tracking-wider block">
            Retards Enregistrés
          </span>
          <div className="mt-1 text-2xl font-black text-indigo-700">
            {data.lateCount}
          </div>
          <span className="text-[10px] text-indigo-600 block mt-0.5">
            Ponctualité cours
          </span>
        </div>

        <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 shadow-2xs">
          <span className="text-[11px] font-bold text-[#002b5b] uppercase tracking-wider block">
            Taux d'Assiduité
          </span>
          <div className="mt-1 text-2xl font-black text-[#002b5b]">
            {data.attendanceRate}%
          </div>
          <span className="text-[10px] text-slate-500 block mt-0.5">
            Ratio global présence
          </span>
        </div>

        {/* ALERTE ROUGE 15% */}
        <div className="rounded-xl border-2 border-rose-600 bg-rose-50 p-4 shadow-xs">
          <span className="text-[11px] font-bold text-rose-800 uppercase tracking-wider block">
            Dépassant 15%
          </span>
          <div className="mt-1 text-2xl font-black text-rose-700">
            {data.exceededThresholdCount}
          </div>
          <span className="text-[10px] text-rose-700 font-bold block mt-0.5">
            Non éligibles (≥ 5 séances à 3%)
          </span>
        </div>

        <div className="rounded-xl border border-orange-200 bg-orange-50/50 p-4 shadow-2xs">
          <span className="text-[11px] font-bold text-orange-800 uppercase tracking-wider block">
            Justificatifs en Attente
          </span>
          <div className="mt-1 text-2xl font-black text-orange-700">
            {data.pendingJustificationsCount}
          </div>
          <span className="text-[10px] text-orange-600 block mt-0.5">
            À viser par la vie scolaire
          </span>
        </div>

        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 shadow-2xs">
          <span className="text-[11px] font-bold text-amber-900 uppercase tracking-wider block">
            Zone Vigilance
          </span>
          <div className="mt-1 text-2xl font-black text-amber-800">
            {data.atRiskCount}
          </div>
          <span className="text-[10px] text-amber-700 block mt-0.5">
            3 à 4 séances (9% à 12%)
          </span>
        </div>
      </div>

      {/* 5. Graphiques Visuels & Benchmark */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Évolution chronologique */}
        <Card className="p-5">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
            <div>
              <h3 className="font-bold text-sm text-[#002b5b]">
                Évolution Chronologique des Absences
              </h3>
              <p className="text-xs text-slate-400">
                Suivi du volume d'absences dans le temps.
              </p>
            </div>
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
              <button
                type="button"
                onClick={() => setTimelineMode("weekly")}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition ${
                  timelineMode === "weekly" ? "bg-white text-[#002b5b] shadow-2xs font-bold" : "text-slate-600"
                }`}
              >
                Par Semaine
              </button>
              <button
                type="button"
                onClick={() => setTimelineMode("monthly")}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition ${
                  timelineMode === "monthly" ? "bg-white text-[#002b5b] shadow-2xs font-bold" : "text-slate-600"
                }`}
              >
                Par Mois
              </button>
            </div>
          </div>

          <div className="space-y-3 pt-2">
            {(timelineMode === "weekly" ? data.weeklyEvolution : data.monthlyEvolution).map((item) => {
              const maxVal = Math.max(
                ...(timelineMode === "weekly" ? data.weeklyEvolution : data.monthlyEvolution).map(
                  (i) => i.absences + i.lates
                ),
                1
              );

              return (
                <div key={item.period} className="space-y-1">
                  <div className="flex justify-between text-xs font-semibold text-slate-700">
                    <span>{item.period}</span>
                    <span className="font-mono text-[11px] text-[#002b5b]">
                      {item.absences} abs ({item.unjustified} non justif.) · {item.attendanceRate}% assiduité
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden flex">
                    <div
                      className="bg-rose-500 h-full"
                      style={{ width: `${Math.round((item.unjustified / maxVal) * 100)}%` }}
                      title={`Non justifiées: ${item.unjustified}`}
                    />
                    <div
                      className="bg-sky-500 h-full"
                      style={{ width: `${Math.round((item.justified / maxVal) * 100)}%` }}
                      title={`Justifiées: ${item.justified}`}
                    />
                    <div
                      className="bg-amber-400 h-full"
                      style={{ width: `${Math.round((item.lates / maxVal) * 100)}%` }}
                      title={`Retards: ${item.lates}`}
                    />
                  </div>
                </div>
              );
            })}
            <div className="flex items-center justify-end gap-4 text-[10px] text-slate-500 pt-2">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> Non justifiées
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-500" /> Justifiées
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400" /> Retards
              </span>
            </div>
          </div>
        </Card>

        {/* Comparaison par filière */}
        <Card className="p-5">
          <div className="pb-3 border-b border-slate-100 mb-4">
            <h3 className="font-bold text-sm text-[#002b5b]">
              Comparaison des Taux d'Absence par Filière
            </h3>
            <p className="text-xs text-slate-400">
              Assiduité comparée entre les filières d'enseignement.
            </p>
          </div>

          <div className="space-y-3.5 pt-2">
            {data.filiereStats.map((f) => (
              <div key={f.filiere} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-bold text-[#002b5b]">{f.filiere}</span>
                  <span className="font-semibold text-slate-600">
                    Taux d'absence : <strong className={f.absenceRate >= 15 ? "text-rose-700" : "text-slate-800"}>{f.absenceRate}%</strong> ({f.attendanceRate}% présence)
                  </span>
                </div>
                <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      f.absenceRate >= 15
                        ? "bg-rose-600"
                        : f.absenceRate >= 10
                        ? "bg-amber-500"
                        : "bg-[#002b5b]"
                    }`}
                    style={{ width: `${Math.min(100, f.absenceRate * 4)}%` }}
                  />
                </div>
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>{f.studentCount} étudiants</span>
                  <span>{f.absentSessions} absences sur {f.totalSessions} pointages</span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* 6. Tableaux Administratifs avec Onglets Clairs */}
      <div id="admin-tables-section">
        <Card>
          <div className="border-b border-slate-200 px-4 pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1 overflow-x-auto pb-1 scrollbar-none">
              <button
                type="button"
                onClick={() => {
                  setActiveTableTab("top");
                  setCurrentPage(1);
                }}
                className={`whitespace-nowrap px-3.5 py-2 text-xs font-bold transition rounded-t-lg border-b-2 -mb-[1px] ${
                  activeTableTab === "top"
                    ? "border-[#002b5b] text-[#002b5b] bg-slate-50"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                Top Absences ({data.topAbsentees.length})
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTableTab("exceeded");
                  setCurrentPage(1);
                }}
                className={`whitespace-nowrap px-3.5 py-2 text-xs font-bold transition rounded-t-lg border-b-2 -mb-[1px] ${
                  activeTableTab === "exceeded"
                    ? "border-rose-600 text-rose-700 bg-rose-50/50"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                Dépassant 15% ({data.exceededThresholdStudents.length})
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTableTab("approaching");
                  setCurrentPage(1);
                }}
                className={`whitespace-nowrap px-3.5 py-2 text-xs font-bold transition rounded-t-lg border-b-2 -mb-[1px] ${
                  activeTableTab === "approaching"
                    ? "border-amber-500 text-amber-800 bg-amber-50/50"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                Approchant Seuil ({data.approachingThresholdStudents.length})
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTableTab("repetitive");
                  setCurrentPage(1);
                }}
                className={`whitespace-nowrap px-3.5 py-2 text-xs font-bold transition rounded-t-lg border-b-2 -mb-[1px] ${
                  activeTableTab === "repetitive"
                    ? "border-indigo-600 text-indigo-800 bg-indigo-50/50"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                Absences Répétitives ({data.repetitiveAbsencesStudents.length})
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTableTab("pending");
                  setCurrentPage(1);
                }}
                className={`whitespace-nowrap px-3.5 py-2 text-xs font-bold transition rounded-t-lg border-b-2 -mb-[1px] ${
                  activeTableTab === "pending"
                    ? "border-orange-500 text-orange-800 bg-orange-50/50"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                Justificatifs en Attente ({data.pendingJustifications.length})
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTableTab("groups");
                  setCurrentPage(1);
                }}
                className={`whitespace-nowrap px-3.5 py-2 text-xs font-bold transition rounded-t-lg border-b-2 -mb-[1px] ${
                  activeTableTab === "groups"
                    ? "border-[#002b5b] text-[#002b5b] bg-slate-50"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                Groupes les Plus Absents ({data.highestAbsenceGroups.length})
              </button>
            </div>

            {/* Barre de recherche dans le tableau actif */}
            <div className="pb-2">
              <input
                type="text"
                placeholder="Rechercher nom, matricule, classe..."
                value={tableSearch}
                onChange={(e) => {
                  setTableSearch(e.target.value);
                  setCurrentPage(1);
                }}
                className="text-xs px-3 py-1.5 rounded-lg border border-slate-300 focus:border-[#002b5b] outline-hidden min-w-[220px]"
              />
            </div>
          </div>

          <div className="p-4">
            {activeTableTab === "pending" ? (
              <div className="overflow-x-auto">
                <Table>
                  <thead>
                    <tr>
                      <Th>Date Séance</Th>
                      <Th>Étudiant</Th>
                      <Th>Classe & Filière</Th>
                      <Th>Matière</Th>
                      <Th>Enseignant</Th>
                      <Th>Motif Déclaré</Th>
                      <Th><div className="text-right">Action Visa</div></Th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.pendingJustifications.length === 0 ? (
                      <tr>
                        <Td colSpan={7} className="text-center py-8 text-xs text-slate-400">
                          Aucun justificatif d'absence en attente de visa.
                        </Td>
                      </tr>
                    ) : (
                      data.pendingJustifications.map((j) => (
                        <tr key={j.id} className="hover:bg-slate-50/60 transition">
                          <Td className="font-mono text-xs text-slate-600">{j.date}</Td>
                          <Td>
                            <div className="font-bold text-xs text-slate-900">{j.studentName}</div>
                            <div className="text-[11px] font-mono text-slate-400">{j.studentMatricule}</div>
                          </Td>
                          <Td className="text-xs font-semibold text-[#002b5b]">{j.className}</Td>
                          <Td className="text-xs text-slate-700">{j.subjectName}</Td>
                          <Td className="text-xs text-slate-500">{j.teacherName}</Td>
                          <Td className="text-xs text-slate-600 max-w-xs truncate">{j.reason}</Td>
                          <Td className="text-right">
                            <Link
                              href={`/s/${schoolId}/attendance`}
                              className="px-2.5 py-1 text-xs font-bold rounded-lg bg-orange-50 text-orange-800 border border-orange-200 hover:bg-orange-100 transition inline-flex items-center gap-1"
                            >
                              <span>Examiner</span>
                            </Link>
                          </Td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </Table>
              </div>
            ) : activeTableTab === "groups" ? (
              <div className="overflow-x-auto">
                <Table>
                  <thead>
                    <tr>
                      <Th>Groupe / Classe</Th>
                      <Th>Filière</Th>
                      <Th>Niveau</Th>
                      <Th>Effectif</Th>
                      <Th>Total Pointages</Th>
                      <Th>Séances Absentes</Th>
                      <Th>Taux d'Absence</Th>
                      <Th>Taux d'Assiduité</Th>
                      <Th><div className="text-right">Statut</div></Th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.highestAbsenceGroups.map((g) => (
                      <tr key={g.classId} className="hover:bg-slate-50/60 transition">
                        <Td className="font-bold text-xs text-[#002b5b]">{g.className}</Td>
                        <Td className="text-xs text-slate-600">{g.filiere}</Td>
                        <Td className="text-xs text-slate-500">{g.level}</Td>
                        <Td className="text-xs font-semibold text-slate-800">{g.studentCount} élèves</Td>
                        <Td className="text-xs font-mono text-slate-600">{g.totalSessions}</Td>
                        <Td className="text-xs font-mono text-rose-700 font-bold">{g.absentSessions}</Td>
                        <Td>
                          <span className={`text-xs font-bold ${g.absenceRate >= 15 ? "text-rose-700" : "text-amber-700"}`}>
                            {g.absenceRate}%
                          </span>
                        </Td>
                        <Td className="text-xs font-bold text-emerald-800">{g.attendanceRate}%</Td>
                        <Td className="text-right">
                          {g.absenceRate >= 15 ? (
                            <Badge tone="danger">Critique</Badge>
                          ) : g.absenceRate >= 10 ? (
                            <Badge tone="warning">Vigilance</Badge>
                          ) : (
                            <Badge tone="success">Normal</Badge>
                          )}
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </div>
            ) : (
              <div>
                {(() => {
                  const rawItems =
                    activeTableTab === "top"
                      ? data.topAbsentees
                      : activeTableTab === "exceeded"
                      ? data.exceededThresholdStudents
                      : activeTableTab === "approaching"
                      ? data.approachingThresholdStudents
                      : data.repetitiveAbsencesStudents;

                  const filtered = filterList(rawItems);
                  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
                  const paginated = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

                  return (
                    <div>
                      <div className="overflow-x-auto">
                        <Table>
                          <thead>
                            <tr>
                              <Th>Matricule</Th>
                              <Th>Étudiant</Th>
                              <Th>Filière & Groupe</Th>
                              <Th>Pointages</Th>
                              <Th>Total Absences</Th>
                              <Th>Non Justifiées</Th>
                              <Th>Taux Absence (3%/séance)</Th>
                              <Th>Éligibilité Examens</Th>
                              <Th><div className="text-right">Vigilance</div></Th>
                            </tr>
                          </thead>
                          <tbody>
                            {paginated.length === 0 ? (
                              <tr>
                                <Td colSpan={9} className="text-center py-8 text-xs text-slate-400">
                                  Aucun étudiant ne correspond aux critères de cette vue.
                                </Td>
                              </tr>
                            ) : (
                              paginated.map((s) => (
                                <tr key={s.id} className="hover:bg-slate-50/60 transition">
                                  <Td className="font-mono text-xs text-[#002b5b] font-bold">
                                    {s.matricule}
                                  </Td>
                                  <Td>
                                    <div className="font-bold text-xs text-slate-900">{s.name}</div>
                                    {s.repetitiveSubjects && s.repetitiveSubjects.length > 0 && (
                                      <div className="text-[10px] text-amber-700 mt-0.5">
                                        Absences répétitives : {s.repetitiveSubjects.join(", ")}
                                      </div>
                                    )}
                                  </Td>
                                  <Td>
                                    <div className="text-xs font-semibold text-[#002b5b]">{s.className}</div>
                                    <div className="text-[11px] text-slate-400">{s.filiere}</div>
                                  </Td>
                                  <Td className="text-xs font-mono text-slate-600">{s.totalSessions}</Td>
                                  <Td className="text-xs font-bold text-slate-800">{s.absencesCount}</Td>
                                  <Td className="text-xs font-bold text-rose-700">{s.unjustifiedCount}</Td>
                                  <Td>
                                    <span
                                      className={`text-xs font-black font-mono ${
                                        s.absenceRate >= 15
                                          ? "text-rose-700"
                                          : s.absenceRate >= 9
                                          ? "text-amber-700"
                                          : "text-slate-800"
                                      }`}
                                    >
                                      {s.absenceRate}%
                                    </span>
                                    <span className="text-[10px] text-slate-400 block font-normal">
                                      {s.unjustifiedCount} séance{s.unjustifiedCount > 1 ? "s" : ""}
                                    </span>
                                  </Td>
                                  <Td>
                                    {s.isEligibleForExams ? (
                                      <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                                        Éligible
                                      </span>
                                    ) : (
                                      <span className="text-[11px] font-bold text-rose-800 bg-rose-50 px-2 py-0.5 rounded border border-rose-300">
                                        Non Éligible (&gt;15%)
                                      </span>
                                    )}
                                  </Td>
                                  <Td className="text-right">
                                    {s.status === "CRITIQUE" ? (
                                      <Badge tone="danger">Critique</Badge>
                                    ) : s.status === "VIGILANCE" ? (
                                      <Badge tone="warning">Vigilance</Badge>
                                    ) : (
                                      <Badge tone="success">Normal</Badge>
                                    )}
                                  </Td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </Table>
                      </div>

                      {totalPages > 1 && (
                        <div className="flex items-center justify-between pt-4 mt-2 border-t border-slate-100 text-xs">
                          <span className="text-slate-500">
                            Page {currentPage} sur {totalPages} ({filtered.length} résultats)
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={currentPage === 1}
                              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                              className="px-2.5 py-1 rounded border border-slate-200 text-slate-700 disabled:opacity-40"
                            >
                              Précédent
                            </button>
                            <button
                              type="button"
                              disabled={currentPage === totalPages}
                              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                              className="px-2.5 py-1 rounded border border-slate-200 text-slate-700 disabled:opacity-40"
                            >
                              Suivant
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
