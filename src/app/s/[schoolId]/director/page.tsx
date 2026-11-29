import { requireSchoolAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getDirectorAnalytics, AnalyticsFilter } from "@/lib/analytics";
import { DirectorDashboardClient } from "@/components/director-dashboard-client";

export default async function DirectorDashboardPage({
  params,
  searchParams,
}: {
  params: Promise<{ schoolId: string }>;
  searchParams: Promise<AnalyticsFilter>;
}) {
  const { schoolId } = await params;
  const sp = await searchParams;
  const { user, school } = await requireSchoolAccess(schoolId, ["DIRECTOR", "SCHOOL_ADMIN"]);

  // Count unsigned report cards for the director visa action
  const unsignedBulletinsCount = await prisma.reportCard.count({
    where: { schoolId, signedByDirector: false },
  });

  // Load comprehensive director analytics
  const directorData = await getDirectorAnalytics(schoolId, sp);

  return (
    <DirectorDashboardClient
      schoolId={schoolId}
      schoolName={school.name}
      directorName={`${user.firstName} ${user.lastName}`}
      unsignedBulletinsCount={unsignedBulletinsCount}
      initialData={directorData}
    />
  );
}
