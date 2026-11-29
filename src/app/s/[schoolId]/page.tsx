import { requireSchoolAccess } from "@/lib/auth";
import { redirect } from "next/navigation";
import { getAdminAttendanceAnalytics, AnalyticsFilter } from "@/lib/analytics";
import { AdminDashboardClient } from "@/components/admin-dashboard-client";

export default async function SchoolDashboard({
  params,
  searchParams,
}: {
  params: Promise<{ schoolId: string }>;
  searchParams: Promise<AnalyticsFilter>;
}) {
  const { schoolId } = await params;
  const sp = await searchParams;
  const { role, school } = await requireSchoolAccess(schoolId);

  if (role === "PARENT") redirect(`/s/${schoolId}/parent`);
  if (role === "TEACHER") redirect(`/s/${schoolId}/teacher`);
  if (role === "STUDENT") redirect(`/s/${schoolId}/student`);
  if (role === "COMPTABLE") redirect(`/s/${schoolId}/finance`);
  if (role === "DIRECTOR") redirect(`/s/${schoolId}/director`);

  // Load complete admin & surveillant général analytics
  const analyticsData = await getAdminAttendanceAnalytics(schoolId, sp);

  return (
    <AdminDashboardClient
      schoolId={schoolId}
      schoolName={school.name}
      initialData={analyticsData}
    />
  );
}
