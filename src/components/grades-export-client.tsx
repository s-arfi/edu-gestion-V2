"use client";

import { useState } from "react";
import Link from "next/link";
import { Card } from "@/components/ui";

interface Props {
  schoolId: string;
  schoolName: string;
  options: {
    filieres: string[];
    academicYears: { id: string; name: string; isCurrent: boolean }[];
    levels: string[];
    classes: { id: string; name: string; filiere: string; level: string }[];
    subjects: { id: string; name: string }[];
    terms: { id: string; name: string }[];
  };
}

export function GradesExportClient({ schoolId, schoolName, options }: Props) {
  const [contentMode, setContentMode] = useState<
    "BY_GROUP" | "BY_FILIERE" | "BY_YEAR" | "GENERAL_AVERAGES" | "PERIOD_RESULTS"
  >("PERIOD_RESULTS");

  const [filiere, setFiliere] = useState<string>("");
  const [academicYearId, setAcademicYearId] = useState<string>("");
  const [level, setLevel] = useState<string>("");
  const [classId, setClassId] = useState<string>("");
  const [subjectId, setSubjectId] = useState<string>("");
  const [termId, setTermId] = useState<string>("");
  const [evalType, setEvalType] = useState<string>("");

  const queryParams = new URLSearchParams({
    type: "grades",
    contentMode,
    ...(filiere ? { filiere } : {}),
    ...(academicYearId ? { academicYearId } : {}),
    ...(level ? { level } : {}),
    ...(classId ? { classId } : {}),
    ...(subjectId ? { subjectId } : {}),
    ...(termId ? { termId } : {}),
    ...(evalType ? { evalType } : {}),
  }).toString();

  const excelUrl = `/s/${schoolId}/export/download?${queryParams}`;
  const pdfUrl = `/s/${schoolId}/export/pdf?${queryParams}`;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="pb-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
            Direction Pédagogique & Registre des Notes
          </span>
          <h1 className="text-xl sm:text-2xl font-black text-[#002b5b]">
            Centre d'Exportation des Notes & Résultats Académiques
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Édition et extraction certifiée des procès-verbaux de notes, moyennes générales et classements.
          </p>
        </div>

        <Link
          href={`/s/${schoolId}/grades`}
          className="text-xs font-semibold text-[#002b5b] hover:underline self-start sm:self-auto"
        >
          ← Retour aux notes
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Colonnes 1 & 2: Configuration */}
        <div className="lg:col-span-2 space-y-6">
          {/* Format d'export */}
          <Card className="p-5">
            <h3 className="font-bold text-xs uppercase tracking-wider text-[#002b5b] mb-3">
              1. Type d'Exportation Académique
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {[
                {
                  id: "PERIOD_RESULTS",
                  label: "Résultats d'une période d'évaluation",
                  desc: "Relevé détaillé des notes par contrôle / examen",
                },
                {
                  id: "GENERAL_AVERAGES",
                  label: "Export des moyennes générales",
                  desc: "Moyennes calculées avec rangs et appréciations",
                },
                {
                  id: "BY_GROUP",
                  label: "Export des notes par groupe / classe",
                  desc: "Procès-verbal de notes pour un groupe spécifique",
                },
                {
                  id: "BY_FILIERE",
                  label: "Export des notes par filière",
                  desc: "Synthèse académique comparée par filière",
                },
                {
                  id: "BY_YEAR",
                  label: "Export annuel consolidé",
                  desc: "Historique complet sur l'année universitaire",
                },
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
          </Card>

          {/* Filtres multicritères */}
          <Card className="p-5">
            <h3 className="font-bold text-xs uppercase tracking-wider text-[#002b5b] mb-3">
              2. Filtres Académiques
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

              {/* Groupe */}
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

              {/* Période / Trimestre */}
              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">Période / Trimestre</label>
                <select
                  value={termId}
                  onChange={(e) => setTermId(e.target.value)}
                  className="w-full text-xs font-semibold p-2 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="">Toutes les périodes</option>
                  {options.terms.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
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
                  {options.subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Type d'évaluation */}
              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">Type d'évaluation</label>
                <select
                  value={evalType}
                  onChange={(e) => setEvalType(e.target.value)}
                  className="w-full text-xs font-semibold p-2 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="">Tous types confondus</option>
                  <option value="CONTROLE">Contrôle continu</option>
                  <option value="DEVOIR">Devoir sur table</option>
                  <option value="EXAMEN">Examen semestriel / blanc</option>
                  <option value="AUTRE">Autre épreuve</option>
                </select>
              </div>
            </div>
          </Card>
        </div>

        {/* Colonne 3: Boutons d'Exportation */}
        <div className="space-y-6">
          <Card className="p-5 bg-gradient-to-br from-white to-slate-50 border-2 border-[#002b5b]/30 shadow-md">
            <h3 className="font-bold text-sm text-[#002b5b] mb-1">
              Générer le Procès-Verbal
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Export conforme aux normes académiques officielles.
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
                <span>Aperçu Imprimable PDF</span>
              </Link>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-200 text-[10px] text-slate-400">
              Protection stricte de confidentialité : les notes non publiées ou non validées sont exclues des exports non administratifs.
            </div>
          </Card>

          {/* Rapports Rapides */}
          <Card className="p-5">
            <h3 className="font-bold text-xs uppercase tracking-wider text-[#002b5b] mb-1">
              Rapports Prédéfinis de Résultats
            </h3>
            <p className="text-[11px] text-slate-400 mb-3">
              Extraction immédiate des synthèses d'établissement :
            </p>

            <div className="space-y-2">
              {[
                { code: "results-filiere", label: "Résultats d'évaluation par filière" },
                { code: "averages-group", label: "Moyennes et rangs par groupe" },
              ].map((rep) => (
                <div
                  key={rep.code}
                  className="p-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 transition flex items-center justify-between text-xs"
                >
                  <span className="font-bold text-slate-800 text-[11px]">{rep.label}</span>
                  <div className="flex items-center gap-1.5">
                    <a
                      href={`/s/${schoolId}/export/download?type=predefined&reportCode=${rep.code}`}
                      download
                      className="px-2 py-1 text-[11px] font-bold rounded bg-slate-100 text-[#002b5b] hover:bg-slate-200 transition"
                    >
                      XLSX
                    </a>
                    <Link
                      href={`/s/${schoolId}/export/pdf?type=predefined&reportCode=${rep.code}`}
                      target="_blank"
                      className="px-2 py-1 text-[11px] font-bold rounded bg-[#8fe3cf]/40 text-[#002b5b] hover:bg-[#8fe3cf] transition"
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
