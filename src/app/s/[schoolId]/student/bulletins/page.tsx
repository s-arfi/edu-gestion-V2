import { redirect } from "next/navigation";

export default async function StudentBulletinsPage({
  params,
}: {
  params: Promise<{ schoolId: string }>;
}) {
  const { schoolId } = await params;
  redirect(`/s/${schoolId}/student/grades`);
}
