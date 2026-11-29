import { requireSchoolAccess } from "@/lib/auth";
import { logAuditEvent } from "@/lib/audit";
import { PrintButton } from "@/components/print-button";
import {
  getAttendanceExportData,
  getGradesExportData,
  getPredefinedReport,
  AttendanceExportOptions,
  GradesExportOptions,
  ExportResult,
} from "@/lib/export-service";

export default async function ExportPdfPage({
  params,
  searchParams,
}: {
  params: Promise<{ schoolId: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { schoolId } = await params;
  const sp = await searchParams;

  const { role, user, school } = await requireSchoolAccess(schoolId, [
    "SCHOOL_ADMIN",
    "DIRECTOR",
    "COMPTABLE",
  ]);

  const type = sp.type || "attendance";
  const reportCode = sp.reportCode;

  let result: ExportResult;

  if (type === "predefined" && reportCode) {
    result = await getPredefinedReport(schoolId, reportCode as any);
  } else if (type === "grades") {
    const opts: GradesExportOptions = {
      filiere: sp.filiere,
      academicYearId: sp.academicYearId,
      level: sp.level,
      classId: sp.classId,
      subjectId: sp.subjectId,
      termId: sp.termId,
      evalType: sp.evalType,
      contentMode: (sp.contentMode as any) || "PERIOD_RESULTS",
      userRole: role,
    };
    result = await getGradesExportData(schoolId, opts);
  } else {
    const opts: AttendanceExportOptions = {
      periodType: (sp.periodType as any) || "CUSTOM",
      date: sp.date,
      startDate: sp.startDate,
      endDate: sp.endDate,
      filiere: sp.filiere,
      academicYearId: sp.academicYearId,
      level: sp.level,
      classId: sp.classId,
      subjectId: sp.subjectId,
      teacherId: sp.teacherId,
      presenceType: (sp.presenceType as any) || "ALL",
      justificationStatus: (sp.justificationStatus as any) || "ALL",
      contentMode: (sp.contentMode as any) || "ALL_RECORDS",
    };
    result = await getAttendanceExportData(schoolId, opts);
  }

  // Log audit
  await logAuditEvent({
    schoolId,
    userId: user.id,
    userName: `${user.firstName} ${user.lastName}`,
    userRole: role,
    action: "EXPORT_DATA",
    resourceType: "PDF_EXPORT",
    resourceId: result.filename,
    details: `Export PDF officiel consulté/imprimé : ${result.title} (${result.rows.length} lignes).`,
  });

  return (
    <div className="min-h-screen bg-slate-50 p-4 sm:p-8 print:p-0 print:bg-white text-slate-800">
      <div className="mx-auto max-w-6xl bg-white p-6 sm:p-10 shadow-lg rounded-xl print:shadow-none print:p-0 print:max-w-none">
        {/* Controls - Hidden in Print */}
        <div className="no-print mb-6 pb-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Aperçu avant impression & Export PDF
            </span>
            <p className="text-xs text-slate-400 mt-0.5">
              Utilisez la fonction d'impression de votre navigateur pour enregistrer au format PDF.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <PrintButton />
          </div>
        </div>

        {/* Header Institutionnel */}
        <div className="pb-6 border-b-2 border-[#002b5b] flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="h-16 w-16 rounded-xl bg-[#002b5b] text-white flex items-center justify-center font-black text-2xl shadow-sm">
              {school.name.charAt(0).toUpperCase()}
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-[#002b5b]">
                {school.name}
              </h1>
              <p className="text-xs text-slate-500 font-medium">
                Système Centralisé de Gestion Académique & Assiduité
              </p>
              {school.address && (
                <p className="text-[11px] text-slate-400 mt-0.5">{school.address}</p>
              )}
            </div>
          </div>

          <div className="text-left sm:text-right">
            <span className="inline-block text-[10px] font-black uppercase tracking-wider bg-slate-100 text-[#002b5b] px-2.5 py-1 rounded">
              Document Officiel
            </span>
            <div className="text-xs font-semibold text-slate-600 mt-1">
              Généré le : {new Date().toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" })}
            </div>
            <div className="text-[11px] font-mono text-slate-400">
              Réf : {result.filename.replace(".xlsx", "")}
            </div>
          </div>
        </div>

        {/* Titre & Filtres du Rapport */}
        <div className="my-6 bg-slate-50 rounded-xl p-4 border border-slate-200">
          <h2 className="text-lg font-bold text-[#002b5b]">
            {result.title}
          </h2>
          <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-600">
            <div>
              <span className="font-semibold text-slate-800">Période concernée :</span>{" "}
              {result.periodLabel}
            </div>
            <div>
              <span className="font-semibold text-slate-800">Filtres appliqués :</span>{" "}
              {result.filtersLabel}
            </div>
          </div>
          {result.summary && (
            <p className="mt-2 text-xs font-semibold text-emerald-800 bg-emerald-50 p-2 rounded border border-emerald-200">
              {result.summary}
            </p>
          )}
        </div>

        {/* Table des Données */}
        <div className="overflow-x-auto my-6">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="bg-[#002b5b] text-white">
                {result.columns.map((c) => (
                  <th
                    key={c.key}
                    className="p-2.5 font-bold uppercase tracking-wider text-[11px] border border-[#002b5b]"
                  >
                    {c.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {result.rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={result.columns.length}
                    className="p-8 text-center text-slate-400 italic"
                  >
                    Aucune donnée correspondant aux critères sélectionnés.
                  </td>
                </tr>
              ) : (
                result.rows.map((row, idx) => (
                  <tr
                    key={idx}
                    className={idx % 2 === 0 ? "bg-white" : "bg-slate-50/70"}
                  >
                    {result.columns.map((c) => (
                      <td
                        key={c.key}
                        className="p-2.5 border border-slate-200 text-slate-700 align-top"
                      >
                        {row[c.key] !== null && row[c.key] !== undefined
                          ? String(row[c.key])
                          : "—"}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pied de Page & Authentification Officielle */}
        <div className="mt-10 pt-6 border-t-2 border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-6 text-xs text-slate-500">
          <div>
            <p className="font-semibold text-slate-700">
              Certification de l'Administration Scolaire
            </p>
            <p className="text-[10px] text-slate-400 mt-0.5">
              Données certifiées conformes aux registres électroniques d'appel et d'évaluation. Règle d'assiduité : 1 séance d'absence = 3% de pénalité (seuil d'exclusion aux examens à 15% dès 5 séances).
            </p>
          </div>

          <div className="border-2 border-[#002b5b] rounded-lg p-3 text-center bg-slate-50 min-w-44">
            <span className="text-[9px] uppercase tracking-widest font-black text-[#002b5b] block">
              SCEAU OFFICIEL
            </span>
            <span className="text-[10px] font-bold text-slate-800 block mt-0.5">
              DIRECTION GÉNÉRALE
            </span>
            <span className="text-[8px] font-mono text-slate-400 block mt-1">
              VISA ÉLECTRONIQUE VALIDE
            </span>
          </div>
        </div>

        {/* Numérotation de page CSS pour l'impression */}
        <div className="hidden print:block text-right text-[10px] text-slate-400 mt-4">
          Page imprimée via EduGestion
        </div>
      </div>
    </div>
  );
}
