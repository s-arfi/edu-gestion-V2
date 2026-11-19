import { requireSchoolAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { EmptyState, PageHeader, Card } from "@/components/ui";
import { DAYS, fullName } from "@/lib/utils";

export default async function ParentSchedulePage({
  params,
}: {
  params: Promise<{ schoolId: string }>;
}) {
  const { schoolId } = await params;
  const { user } = await requireSchoolAccess(schoolId, ["PARENT", "SCHOOL_ADMIN"]);

  const parent = await prisma.parent.findFirst({
    where: { schoolId, userId: user.id },
    include: {
      children: {
        include: {
          student: {
            include: {
              enrollments: {
                include: { class: true, academicYear: true },
                where: { academicYear: { isCurrent: true } },
                take: 1,
              },
            },
          },
        },
      },
    },
  });

  const timeSlots = await prisma.timeSlot.findMany({
    where: { schoolId },
    orderBy: { order: "asc" },
  });

  if (!parent?.children.length) {
    return <EmptyState message="Aucun enfant lié." />;
  }

  return (
    <div>
      <PageHeader
        title="Emplois du temps"
        description="Planning des classes de vos enfants."
      />
      <div className="space-y-8">
        {await Promise.all(
          parent.children.map(async (link) => {
            const student = link.student;
            const enrollment = student.enrollments[0];
            if (!enrollment) {
              return (
                <Card key={student.id}>
                  <h2 className="font-semibold">
                    {fullName(student.firstName, student.lastName)}
                  </h2>
                  <p className="mt-2 text-sm text-muted">Non inscrit.</p>
                </Card>
              );
            }

            const entries = await prisma.scheduleEntry.findMany({
              where: { schoolId, classId: enrollment.classId },
              include: {
                subject: true,
                teacher: true,
                timeSlot: true,
                room: true,
              },
            });

            return (
              <Card key={student.id} className="p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                  <h2 className="text-lg font-bold text-[#002b5b]">
                    {fullName(student.firstName, student.lastName)} — {enrollment.class.name}
                  </h2>
                  <span className="text-xs font-semibold text-[#4b6485]">Planning hebdomadaire</span>
                </div>
                {timeSlots.length === 0 ? (
                  <EmptyState message="Aucun créneau configuré." />
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-line bg-white shadow-xs">
                    <table className="min-w-full text-sm">
                      <thead>
                        <tr className="bg-[#f8fafc] border-b border-line">
                          <th className="px-3 py-3 text-left font-semibold text-xs uppercase tracking-wider text-[#4b6485]">Créneau</th>
                          {DAYS.map((d) => (
                            <th key={d.value} className="px-3 py-3 text-left font-semibold text-xs uppercase tracking-wider text-[#4b6485]">
                              {d.label}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {timeSlots.map((slot) => (
                          <tr key={slot.id} className="border-t border-line">
                            <td className="px-3 py-3 text-xs font-bold text-[#002b5b] bg-[#f8fafc]/40 whitespace-nowrap">
                              {slot.label}
                            </td>
                            {DAYS.map((d) => {
                              const cell = entries.find(
                                (e) =>
                                  e.timeSlotId === slot.id &&
                                  e.dayOfWeek === d.value
                              );
                              return (
                                <td key={d.value} className="min-w-[130px] p-2 align-top">
                                  {cell ? (
                                    <div className="rounded-xl border border-line border-l-4 border-l-[#002b5b] bg-[#f4f8fc] p-2 text-xs shadow-xs">
                                      <div className="font-bold text-[#002b5b]">
                                        {cell.subject.name}
                                      </div>
                                      <div className="mt-0.5 text-[11px] text-[#4b6485]">
                                        {fullName(
                                          cell.teacher.firstName,
                                          cell.teacher.lastName
                                        )}
                                      </div>
                                      {cell.room && (
                                        <div className="mt-0.5 text-[10px] text-[#64748b]">
                                          📍 {cell.room.name}
                                        </div>
                                      )}
                                    </div>
                                  ) : (
                                    <span className="text-xs text-[#cbd5e1]">—</span>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}
