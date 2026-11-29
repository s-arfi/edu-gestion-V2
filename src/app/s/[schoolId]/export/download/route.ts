import { requireSchoolAccess } from "@/lib/auth";
import { logAuditEvent } from "@/lib/audit";
import { generateXlsxBuffer } from "@/lib/xlsx";
import {
  getAttendanceExportData,
  getGradesExportData,
  getPredefinedReport,
  AttendanceExportOptions,
  GradesExportOptions,
} from "@/lib/export-service";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ schoolId: string }> }
) {
  const { schoolId } = await params;
  const url = new URL(request.url);

  const { role, user, school } = await requireSchoolAccess(schoolId, [
    "SCHOOL_ADMIN",
    "DIRECTOR",
    "COMPTABLE",
  ]);

  const type = url.searchParams.get("type") || "attendance"; // attendance | grades | predefined
  const reportCode = url.searchParams.get("reportCode");

  try {
    let result;

    if (type === "predefined" && reportCode) {
      result = await getPredefinedReport(schoolId, reportCode as any);
    } else if (type === "grades") {
      const opts: GradesExportOptions = {
        filiere: url.searchParams.get("filiere") || undefined,
        academicYearId: url.searchParams.get("academicYearId") || undefined,
        level: url.searchParams.get("level") || undefined,
        classId: url.searchParams.get("classId") || undefined,
        subjectId: url.searchParams.get("subjectId") || undefined,
        termId: url.searchParams.get("termId") || undefined,
        evalType: url.searchParams.get("evalType") || undefined,
        contentMode: (url.searchParams.get("contentMode") as any) || "PERIOD_RESULTS",
        userRole: role,
      };
      result = await getGradesExportData(schoolId, opts);
    } else {
      // Default: attendance
      const opts: AttendanceExportOptions = {
        periodType: (url.searchParams.get("periodType") as any) || "CUSTOM",
        date: url.searchParams.get("date") || undefined,
        startDate: url.searchParams.get("startDate") || undefined,
        endDate: url.searchParams.get("endDate") || undefined,
        filiere: url.searchParams.get("filiere") || undefined,
        academicYearId: url.searchParams.get("academicYearId") || undefined,
        level: url.searchParams.get("level") || undefined,
        classId: url.searchParams.get("classId") || undefined,
        subjectId: url.searchParams.get("subjectId") || undefined,
        teacherId: url.searchParams.get("teacherId") || undefined,
        presenceType: (url.searchParams.get("presenceType") as any) || "ALL",
        justificationStatus: (url.searchParams.get("justificationStatus") as any) || "ALL",
        contentMode: (url.searchParams.get("contentMode") as any) || "ALL_RECORDS",
      };
      result = await getAttendanceExportData(schoolId, opts);
    }

    // Generate Excel Buffer
    const buffer = generateXlsxBuffer([
      {
        name: "Rapport",
        metadata: {
          schoolName: school.name,
          reportTitle: result.title,
          period: result.periodLabel,
          filters: result.filtersLabel,
          generatedAt: new Date().toLocaleDateString("fr-FR"),
        },
        columns: result.columns,
        rows: result.rows,
      },
    ]);

    // Log Audit Event
    await logAuditEvent({
      schoolId,
      userId: user.id,
      userName: `${user.firstName} ${user.lastName}`,
      userRole: role,
      action: "EXPORT_DATA",
      resourceType: "EXCEL_EXPORT",
      resourceId: result.filename,
      details: `Export Excel officiel généré : ${result.title} (${result.rows.length} lignes).`,
    });

    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${result.filename}"`,
        "Content-Length": buffer.length.toString(),
      },
    });
  } catch (error: any) {
    console.error("Export download error:", error);
    return new Response(error.message || "Erreur lors de la génération de l'export.", {
      status: 500,
    });
  }
}
