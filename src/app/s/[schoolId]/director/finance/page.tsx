import { redirect } from "next/navigation";

export default async function DirectorFinancePage({
  params,
}: {
  params: Promise<{ schoolId: string }>;
}) {
  const { schoolId } = await params;
  redirect(`/s/${schoolId}/finance`);
}
