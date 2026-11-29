import { prisma } from "@/lib/prisma";
import { generateXlsxBuffer, XlsxSheetData } from "@/lib/xlsx";
import { resolveClassFiliere, getAdminAttendanceAnalytics } from "@/lib/analytics";
import { formatDate } from "@/lib/utils";
import { AttendanceStatus } from "@prisma/client";

export type ExportPeriodType = "DAILY" | "WEEKLY" | "MONTHLY" | "CUSTOM";

export interface AttendanceExportOptions {
  periodType: ExportPeriodType;
  date?: string;       // For DAILY (YYYY-MM-DD)
  startDate?: string;  // For CUSTOM, WEEKLY, MONTHLY
  endDate?: string;
  filiere?: string;
  academicYearId?: string;
  level?: string;
  classId?: string;
  subjectId?: string;
  teacherId?: string;
  studentId?: string;  // For individual history
  presenceType?: "ALL" | "PRESENT" | "ABSENT" | "LATE";
  justificationStatus?: "ALL" | "JUSTIFIE" | "NON_JUSTIFIE" | "EN_ATTENTE";
  contentMode?: 
    | "ALL_RECORDS" 
    | "ABSENCES_ONLY" 
    | "JUSTIFIED_ONLY" 
    | "UNJUSTIFIED_ONLY" 
    | "LATES_ONLY" 
    | "STUDENT_HISTORY"
    | "GROUP_SUMMARY"
    | "FILIERE_SUMMARY";
}

export interface GradesExportOptions {
  filiere?: string;
  academicYearId?: string;
  level?: string;
  classId?: string;
  subjectId?: string;
  termId?: string;
  evalType?: string;
  includeRank?: boolean;
  contentMode?: 
    | "BY_GROUP" 
    | "BY_FILIERE" 
    | "BY_YEAR" 
    | "GENERAL_AVERAGES" 
    | "PERIOD_RESULTS";
  userRole?: string; // For permission check on unpublished grades
}

export interface ExportResult {
  filename: string;
  title: string;
  periodLabel: string;
  filtersLabel: string;
  columns: { header: string; key: string; width?: number }[];
  rows: Record<string, any>[];
  summary?: string;
}

/**
 * Builds the date range for an attendance export.
 */
function resolveDateRange(opts: AttendanceExportOptions): { start: Date; end: Date; label: string } {
  const now = new Date();
  
  if (opts.periodType === "DAILY") {
    const dStr = opts.date || now.toISOString().slice(0, 10);
    const start = new Date(dStr);
    start.setHours(0, 0, 0, 0);
    const end = new Date(dStr);
    end.setHours(23, 59, 59, 999);
    return { start, end, label: `Journée du ${formatDate(start)}` };
  }

  if (opts.periodType === "WEEKLY") {
    const ref = opts.date ? new Date(opts.date) : now;
    const start = new Date(ref);
    const day = start.getDay();
    const diff = start.getDate() - day + (day === 0 ? -6 : 1); // Monday
    start.setDate(diff);
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    end.setHours(23, 59, 59, 999);
    return { start, end, label: `Semaine du ${formatDate(start)} au ${formatDate(end)}` };
  }

  if (opts.periodType === "MONTHLY") {
    const ref = opts.date ? new Date(opts.date) : now;
    const start = new Date(ref.getFullYear(), ref.getMonth(), 1);
    start.setHours(0, 0, 0, 0);
    const end = new Date(ref.getFullYear(), ref.getMonth() + 1, 0);
    end.setHours(23, 59, 59, 999);
    return { start, end, label: `Mois de ${start.toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}` };
  }

  // CUSTOM
  const start = opts.startDate ? new Date(opts.startDate) : new Date(now.getTime() - 30 * 86400000);
  start.setHours(0, 0, 0, 0);
  const end = opts.endDate ? new Date(opts.endDate) : now;
  end.setHours(23, 59, 59, 999);
  return { start, end, label: `Période du ${formatDate(start)} au ${formatDate(end)}` };
}

/**
 * Builds automated normalized file names like:
 * Absences_Filiere_Annee_Groupe_2026.xlsx
 */
export function buildExportFilename(
  prefix: string,
  parts: { filiere?: string; annee?: string; groupe?: string; extra?: string },
  ext: "xlsx" | "pdf" = "xlsx"
): string {
  const sanitize = (s?: string) =>
    (s || "")
      .trim()
      .replace(/[\s/\\?%*:|"<>]+/g, "_")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");

  const segments = [
    sanitize(prefix),
    sanitize(parts.filiere),
    sanitize(parts.annee),
    sanitize(parts.groupe),
    sanitize(parts.extra),
    new Date().getFullYear().toString(),
  ].filter(Boolean);

  return `${segments.join("_")}.${ext}`;
}

/**
 * Core attendance export processor.
 */
export async function getAttendanceExportData(
  schoolId: string,
  opts: AttendanceExportOptions
): Promise<ExportResult> {
  const school = await prisma.school.findUnique({ where: { id: schoolId } });
  const schoolName = school?.name || "Établissement";

  const { start, end, label: periodLabel } = resolveDateRange(opts);

  // Fetch classes to map filière
  const classes = await prisma.class.findMany({ where: { schoolId } });
  const classMap = new Map(classes.map((c) => [c.id, { ...c, filiere: resolveClassFiliere(c) }]));

  let targetClassIds = classes.map((c) => c.id);
  if (opts.filiere) {
    targetClassIds = classes.filter((c) => resolveClassFiliere(c) === opts.filiere).map((c) => c.id);
  }
  if (opts.level) {
    targetClassIds = classes.filter((c) => c.level === opts.level && targetClassIds.includes(c.id)).map((c) => c.id);
  }
  if (opts.classId) {
    targetClassIds = targetClassIds.filter((id) => id === opts.classId);
  }

  // Where query
  const where: any = {
    schoolId,
    date: { gte: start, lte: end },
    classId: { in: targetClassIds },
  };

  if (opts.subjectId) where.subjectId = opts.subjectId;
  if (opts.teacherId) where.teacherId = opts.teacherId;
  if (opts.studentId) where.studentId = opts.studentId;

  // Status filtering based on presenceType and contentMode
  if (opts.contentMode === "ABSENCES_ONLY" || opts.presenceType === "ABSENT") {
    where.status = { in: [AttendanceStatus.ABSENT, AttendanceStatus.EXCUSED] };
  } else if (opts.contentMode === "JUSTIFIED_ONLY") {
    where.OR = [
      { status: AttendanceStatus.EXCUSED },
      { justified: true },
      { justificationStatus: "VALIDE" },
      { justificationStatus: "JUSTIFIE" },
    ];
  } else if (opts.contentMode === "UNJUSTIFIED_ONLY") {
    where.status = AttendanceStatus.ABSENT;
    where.justified = false;
    where.justificationStatus = { notIn: ["VALIDE", "JUSTIFIE"] };
  } else if (opts.contentMode === "LATES_ONLY" || opts.presenceType === "LATE") {
    where.status = AttendanceStatus.LATE;
  } else if (opts.presenceType === "PRESENT") {
    where.status = AttendanceStatus.PRESENT;
  }

  // Justification status filter
  if (opts.justificationStatus === "JUSTIFIE") {
    where.justified = true;
  } else if (opts.justificationStatus === "NON_JUSTIFIE") {
    where.justified = false;
    where.justificationStatus = { notIn: ["VALIDE", "JUSTIFIE", "EN_ATTENTE_VALIDATION"] };
  } else if (opts.justificationStatus === "EN_ATTENTE") {
    where.justificationStatus = { in: ["EN_ATTENTE_VALIDATION", "EN_ATTENTE"] };
  }

  const records = await prisma.attendance.findMany({
    where,
    include: {
      student: true,
      class: true,
      subject: true,
      teacher: true,
    },
    orderBy: [
      { date: "desc" },
      { class: { name: "asc" } },
      { student: { lastName: "asc" } },
    ],
  });

  // Handle Summaries (Group or Filière)
  if (opts.contentMode === "GROUP_SUMMARY") {
    const summaryMap = new Map<string, {
      className: string;
      filiere: string;
      level: string;
      total: number;
      presents: number;
      absents: number;
      unjustified: number;
      justified: number;
      lates: number;
    }>();

    for (const r of records) {
      const cls = classMap.get(r.classId) || r.class;
      const key = r.classId;
      let s = summaryMap.get(key);
      if (!s) {
        s = {
          className: cls.name,
          filiere: resolveClassFiliere(cls),
          level: cls.level || "Général",
          total: 0,
          presents: 0,
          absents: 0,
          unjustified: 0,
          justified: 0,
          lates: 0,
        };
        summaryMap.set(key, s);
      }
      s.total++;
      if (r.status === AttendanceStatus.PRESENT) s.presents++;
      if (r.status === AttendanceStatus.LATE) s.lates++;
      if (r.status === AttendanceStatus.ABSENT || r.status === AttendanceStatus.EXCUSED) {
        s.absents++;
        if (r.justified || r.status === AttendanceStatus.EXCUSED) s.justified++;
        else s.unjustified++;
      }
    }

    const rows = Array.from(summaryMap.values()).map((s) => {
      const attRate = s.total > 0 ? Math.round(((s.total - s.unjustified) / s.total) * 1000) / 10 : 100;
      const absRate = s.total > 0 ? Math.round((s.unjustified / s.total) * 1000) / 10 : 0;
      return {
        className: s.className,
        filiere: s.filiere,
        level: s.level,
        total: s.total,
        presents: s.presents,
        absents: s.absents,
        unjustified: s.unjustified,
        justified: s.justified,
        lates: s.lates,
        absenceRate: `${absRate}%`,
        attendanceRate: `${attRate}%`,
        status: absRate >= 15 ? "Critique" : absRate >= 10 ? "Vigilance" : "Normal",
      };
    });

    const filename = buildExportFilename("Bilan_Assiduite_Groupes", {
      filiere: opts.filiere,
      groupe: opts.classId ? classMap.get(opts.classId)?.name : undefined,
    });

    return {
      filename,
      title: "Bilan d'Assiduité par Groupe / Classe",
      periodLabel,
      filtersLabel: `Filière : ${opts.filiere || "Toutes"} | Niveau : ${opts.level || "Tous"}`,
      columns: [
        { header: "Groupe / Classe", key: "className", width: 20 },
        { header: "Filière", key: "filiere", width: 22 },
        { header: "Niveau", key: "level", width: 14 },
        { header: "Pointages", key: "total", width: 12 },
        { header: "Présents", key: "presents", width: 12 },
        { header: "Absences", key: "absents", width: 12 },
        { header: "Non Justifiées", key: "unjustified", width: 16 },
        { header: "Justifiées", key: "justified", width: 14 },
        { header: "Retards", key: "lates", width: 12 },
        { header: "Taux Absence", key: "absenceRate", width: 14 },
        { header: "Taux Assiduité", key: "attendanceRate", width: 16 },
        { header: "Vigilance", key: "status", width: 14 },
      ],
      rows,
      summary: `Total de ${rows.length} groupe(s) audité(s) sur la période.`,
    };
  }

  if (opts.contentMode === "FILIERE_SUMMARY") {
    const summaryMap = new Map<string, {
      filiere: string;
      total: number;
      presents: number;
      absents: number;
      unjustified: number;
      justified: number;
      lates: number;
    }>();

    for (const r of records) {
      const cls = classMap.get(r.classId) || r.class;
      const filiere = resolveClassFiliere(cls);
      let s = summaryMap.get(filiere);
      if (!s) {
        s = { filiere, total: 0, presents: 0, absents: 0, unjustified: 0, justified: 0, lates: 0 };
        summaryMap.set(filiere, s);
      }
      s.total++;
      if (r.status === AttendanceStatus.PRESENT) s.presents++;
      if (r.status === AttendanceStatus.LATE) s.lates++;
      if (r.status === AttendanceStatus.ABSENT || r.status === AttendanceStatus.EXCUSED) {
        s.absents++;
        if (r.justified || r.status === AttendanceStatus.EXCUSED) s.justified++;
        else s.unjustified++;
      }
    }

    const rows = Array.from(summaryMap.values()).map((s) => {
      const attRate = s.total > 0 ? Math.round(((s.total - s.unjustified) / s.total) * 1000) / 10 : 100;
      const absRate = s.total > 0 ? Math.round((s.unjustified / s.total) * 1000) / 10 : 0;
      return {
        filiere: s.filiere,
        total: s.total,
        presents: s.presents,
        absents: s.absents,
        unjustified: s.unjustified,
        justified: s.justified,
        lates: s.lates,
        absenceRate: `${absRate}%`,
        attendanceRate: `${attRate}%`,
      };
    });

    const filename = buildExportFilename("Bilan_Assiduite_Filieres", { filiere: opts.filiere });

    return {
      filename,
      title: "Bilan d'Assiduité par Filière d'Études",
      periodLabel,
      filtersLabel: `Filière : ${opts.filiere || "Toutes"}`,
      columns: [
        { header: "Filière", key: "filiere", width: 28 },
        { header: "Total Séances", key: "total", width: 15 },
        { header: "Présents", key: "presents", width: 14 },
        { header: "Absences", key: "absents", width: 14 },
        { header: "Non Justifiées", key: "unjustified", width: 16 },
        { header: "Justifiées", key: "justified", width: 14 },
        { header: "Retards", key: "lates", width: 12 },
        { header: "Taux d'Absence", key: "absenceRate", width: 16 },
        { header: "Taux d'Assiduité", key: "attendanceRate", width: 16 },
      ],
      rows,
      summary: `Synthèse de performance assiduité sur ${rows.length} filière(s).`,
    };
  }

  // Standard Detailed Records List
  const rows = records.map((r) => {
    const cls = classMap.get(r.classId) || r.class;
    let statusLabel = "Présent";
    if (r.status === AttendanceStatus.LATE) statusLabel = "Retard";
    if (r.status === AttendanceStatus.ABSENT || r.status === AttendanceStatus.EXCUSED) {
      if (r.justified || r.status === AttendanceStatus.EXCUSED || r.justificationStatus === "VALIDE") {
        statusLabel = "Absent Justifié";
      } else if (r.justificationStatus === "EN_ATTENTE_VALIDATION" || r.justificationStatus === "EN_ATTENTE") {
        statusLabel = "Justificatif En Attente";
      } else {
        statusLabel = "Absent Non Justifié";
      }
    }

    return {
      date: formatDate(r.date),
      matricule: r.student.matricule || "—",
      studentName: `${r.student.lastName.toUpperCase()} ${r.student.firstName}`,
      filiere: resolveClassFiliere(cls),
      className: cls.name,
      subjectName: r.subject?.name || "Général",
      teacherName: r.teacher ? `${r.teacher.lastName} ${r.teacher.firstName}` : "—",
      status: statusLabel,
      reason: r.reason || r.justificationComment || "—",
    };
  });

  const titlePrefix =
    opts.contentMode === "ABSENCES_ONLY"
      ? "Registre des Absences"
      : opts.contentMode === "JUSTIFIED_ONLY"
      ? "Registre des Absences Justifiées"
      : opts.contentMode === "UNJUSTIFIED_ONLY"
      ? "Registre des Absences Non Justifiées"
      : opts.contentMode === "LATES_ONLY"
      ? "Registre des Retards"
      : opts.contentMode === "STUDENT_HISTORY"
      ? "Historique d'Assiduité de l'Étudiant"
      : "Registre Complet des Présences et Absences";

  const targetClass = opts.classId ? classMap.get(opts.classId) : undefined;
  const filename = buildExportFilename(
    opts.contentMode === "ABSENCES_ONLY" ? "Absences" : "Presences",
    {
      filiere: opts.filiere,
      groupe: targetClass?.name,
    }
  );

  return {
    filename,
    title: `${titlePrefix} — ${schoolName}`,
    periodLabel,
    filtersLabel: `Filière : ${opts.filiere || "Toutes"} | Groupe : ${targetClass?.name || "Tous"} | Matière : ${opts.subjectId ? "Filtrée" : "Toutes"}`,
    columns: [
      { header: "Date", key: "date", width: 14 },
      { header: "Matricule", key: "matricule", width: 16 },
      { header: "Étudiant", key: "studentName", width: 24 },
      { header: "Filière", key: "filiere", width: 22 },
      { header: "Groupe / Classe", key: "className", width: 18 },
      { header: "Matière", key: "subjectName", width: 20 },
      { header: "Enseignant", key: "teacherName", width: 20 },
      { header: "Statut", key: "status", width: 20 },
      { header: "Motif / Justification", key: "reason", width: 28 },
    ],
    rows,
    summary: `Total de ${rows.length} enregistrement(s) répertorié(s).`,
  };
}

/**
 * Core grades export processor.
 */
export async function getGradesExportData(
  schoolId: string,
  opts: GradesExportOptions
): Promise<ExportResult> {
  const school = await prisma.school.findUnique({ where: { id: schoolId } });
  const schoolName = school?.name || "Établissement";

  const classes = await prisma.class.findMany({ where: { schoolId } });
  const classMap = new Map(classes.map((c) => [c.id, { ...c, filiere: resolveClassFiliere(c) }]));

  let targetClassIds = classes.map((c) => c.id);
  if (opts.filiere) {
    targetClassIds = classes.filter((c) => resolveClassFiliere(c) === opts.filiere).map((c) => c.id);
  }
  if (opts.level) {
    targetClassIds = classes.filter((c) => c.level === opts.level && targetClassIds.includes(c.id)).map((c) => c.id);
  }
  if (opts.classId) {
    targetClassIds = targetClassIds.filter((id) => id === opts.classId);
  }

  // If exporting report cards or general averages
  if (opts.contentMode === "GENERAL_AVERAGES" || opts.contentMode === "PERIOD_RESULTS") {
    // Respect strict permission rule:
    // Unauthorized users must NOT see unpublished grades!
    const isAuthorized = opts.userRole === "SCHOOL_ADMIN" || opts.userRole === "DIRECTOR";
    const reportCards = await prisma.reportCard.findMany({
      where: {
        schoolId,
        student: {
          enrollments: {
            some: {
              classId: { in: targetClassIds },
              ...(opts.academicYearId ? { academicYearId: opts.academicYearId } : {}),
            },
          },
        },
        ...(opts.termId ? { termId: opts.termId } : {}),
        ...(!isAuthorized ? { published: true } : {}),
      },
      include: {
        student: {
          include: {
            enrollments: {
              include: { class: true },
              take: 1,
            },
          },
        },
        term: true,
      },
      orderBy: { average: "desc" },
    });

    const rows = reportCards.map((rc, idx) => {
      const cls = rc.student.enrollments?.[0]?.class;
      return {
        rank: idx + 1,
        matricule: rc.student.matricule || "—",
        studentName: `${rc.student.lastName.toUpperCase()} ${rc.student.firstName}`,
        filiere: cls ? resolveClassFiliere(cls) : "Général",
        className: cls?.name || "Sans groupe",
        termName: rc.term?.name || "Trimestre",
        average: rc.average !== null ? `${rc.average.toFixed(2)} / 20` : "En attente",
        status: (rc.average || 0) >= 10 ? "Admis" : "Ajourné / Rapprochement",
        appreciation: rc.appreciation || "Résultats validés par le conseil pédagogique",
      };
    });

    const filename = buildExportFilename("Resultats_Moyennes_Generales", {
      filiere: opts.filiere,
      groupe: opts.classId ? classMap.get(opts.classId)?.name : undefined,
    });

    return {
      filename,
      title: `Résultats Académiques et Moyennes Générales — ${schoolName}`,
      periodLabel: opts.termId ? "Période sélectionnée" : "Toutes périodes confondues",
      filtersLabel: `Filière : ${opts.filiere || "Toutes"} | Groupe : ${opts.classId ? classMap.get(opts.classId)?.name : "Tous"}`,
      columns: [
        { header: "Rang", key: "rank", width: 10 },
        { header: "Matricule", key: "matricule", width: 16 },
        { header: "Étudiant", key: "studentName", width: 24 },
        { header: "Filière", key: "filiere", width: 22 },
        { header: "Groupe / Classe", key: "className", width: 18 },
        { header: "Période", key: "termName", width: 16 },
        { header: "Moyenne Générale", key: "average", width: 18 },
        { header: "Décision", key: "status", width: 16 },
        { header: "Appréciation", key: "appreciation", width: 32 },
      ],
      rows,
      summary: `Moyenne de promotion : ${(rows.reduce((acc, r) => acc + (parseFloat(r.average) || 0), 0) / Math.max(rows.length, 1)).toFixed(2)}/20 sur ${rows.length} étudiant(s).`,
    };
  }

  // Detailed Grades / Evaluations Export
  const grades = await prisma.grade.findMany({
    where: {
      schoolId,
      student: {
        enrollments: {
          some: {
            classId: { in: targetClassIds },
            ...(opts.academicYearId ? { academicYearId: opts.academicYearId } : {}),
          },
        },
      },
      ...(opts.subjectId ? { subjectId: opts.subjectId } : {}),
      ...(opts.termId ? { termId: opts.termId } : {}),
      ...(opts.evalType ? { type: opts.evalType as any } : {}),
    },
    include: {
      student: {
        include: {
          enrollments: {
            include: { class: true },
            take: 1,
          },
        },
      },
      subject: true,
      term: true,
    },
    orderBy: [
      { subject: { name: "asc" } },
      { score: "desc" },
    ],
  });

  const rows = grades.map((g) => {
    const cls = g.student.enrollments?.[0]?.class;
    const score20 = (g.score / g.maxScore) * 20;

    return {
      matricule: g.student.matricule || "—",
      studentName: `${g.student.lastName.toUpperCase()} ${g.student.firstName}`,
      filiere: cls ? resolveClassFiliere(cls) : "Général",
      className: cls?.name || "Sans groupe",
      subject: g.subject.name,
      evalTitle: g.title || g.type,
      evalType: g.type,
      term: g.term.name,
      score: `${g.score} / ${g.maxScore}`,
      normalizedScore: `${score20.toFixed(2)} / 20`,
      coefficient: g.coefficient,
      comment: g.comment || "—",
    };
  });

  const filename = buildExportFilename("Notes_Evaluations", {
    filiere: opts.filiere,
    groupe: opts.classId ? classMap.get(opts.classId)?.name : undefined,
  });

  return {
    filename,
    title: `Relevé des Notes et Évaluations — ${schoolName}`,
    periodLabel: opts.termId ? "Période d'évaluation sélectionnée" : "Toutes les périodes",
    filtersLabel: `Filière : ${opts.filiere || "Toutes"} | Groupe : ${opts.classId ? classMap.get(opts.classId)?.name : "Tous"} | Matière : ${opts.subjectId ? "Filtrée" : "Toutes"}`,
    columns: [
      { header: "Matricule", key: "matricule", width: 16 },
      { header: "Étudiant", key: "studentName", width: 24 },
      { header: "Filière", key: "filiere", width: 22 },
      { header: "Groupe", key: "className", width: 16 },
      { header: "Matière", key: "subject", width: 20 },
      { header: "Évaluation", key: "evalTitle", width: 24 },
      { header: "Période", key: "term", width: 16 },
      { header: "Note Brute", key: "score", width: 14 },
      { header: "Note / 20", key: "normalizedScore", width: 14 },
      { header: "Coeff", key: "coefficient", width: 10 },
      { header: "Commentaire", key: "comment", width: 26 },
    ],
    rows,
    summary: `Total de ${rows.length} note(s) répertoriée(s).`,
  };
}

/**
 * Predefined one-click automated reports.
 */
export async function getPredefinedReport(
  schoolId: string,
  reportCode: 
    | "daily-absences"
    | "weekly-filiere"
    | "monthly-group"
    | "threshold-15"
    | "unjustified-absences"
    | "results-filiere"
    | "averages-group"
): Promise<ExportResult> {
  const now = new Date();

  switch (reportCode) {
    case "daily-absences":
      return getAttendanceExportData(schoolId, {
        periodType: "DAILY",
        date: now.toISOString().slice(0, 10),
        contentMode: "ABSENCES_ONLY",
      });

    case "weekly-filiere":
      return getAttendanceExportData(schoolId, {
        periodType: "WEEKLY",
        contentMode: "FILIERE_SUMMARY",
      });

    case "monthly-group":
      return getAttendanceExportData(schoolId, {
        periodType: "MONTHLY",
        contentMode: "GROUP_SUMMARY",
      });

    case "threshold-15": {
      const analytics = await getAdminAttendanceAnalytics(schoolId, {});
      const rows = analytics.exceededThresholdStudents.map((s) => ({
        matricule: s.matricule,
        studentName: s.name,
        filiere: s.filiere,
        className: s.className,
        unjustifiedCount: s.unjustifiedCount,
        penaltyRate: `${s.absenceRate}%`,
        eligibility: "Non éligible aux examens",
        decision: `Seuil de 15% atteint (${s.unjustifiedCount} séances d'absence à 3% = ${s.absenceRate}%)`,
      }));

      return {
        filename: buildExportFilename("Etudiants_Seuil_15_Non_Eligibles", {}),
        title: "Procès-Verbal : Étudiants Non Éligibles aux Examens (Seuil de 15%)",
        periodLabel: "Année académique en cours",
        filtersLabel: "Règle officielle : 1 séance d'absence = 3% de pénalité | Seuil éliminatoire : ≥ 15% (dès 5 séances)",
        columns: [
          { header: "Matricule", key: "matricule", width: 16 },
          { header: "Étudiant", key: "studentName", width: 26 },
          { header: "Filière", key: "filiere", width: 22 },
          { header: "Groupe / Classe", key: "className", width: 18 },
          { header: "Séances Injustifiées", key: "unjustifiedCount", width: 22 },
          { header: "Taux Pénalité (3%/s)", key: "penaltyRate", width: 18 },
          { header: "Éligibilité Examens", key: "eligibility", width: 24 },
          { header: "Motif Réglementaire", key: "decision", width: 36 },
        ],
        rows,
        summary: `Total de ${rows.length} étudiant(s) ayant atteint ou dépassé le seuil réglementaire de 15% (3% par séance).`,
      };
    }

    case "unjustified-absences":
      return getAttendanceExportData(schoolId, {
        periodType: "CUSTOM",
        contentMode: "UNJUSTIFIED_ONLY",
      });

    case "results-filiere":
      return getGradesExportData(schoolId, {
        contentMode: "PERIOD_RESULTS",
      });

    case "averages-group":
      return getGradesExportData(schoolId, {
        contentMode: "GENERAL_AVERAGES",
      });

    default:
      throw new Error(`Rapport prédéfini inconnu : ${reportCode}`);
  }
}
