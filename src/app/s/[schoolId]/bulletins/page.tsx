import Link from "next/link";
import { requireSchoolAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  Badge,
  Button,
  Card,
  Field,
  PageHeader,
  Select,
  Table,
  Td,
  Th,
  EmptyState,
} from "@/components/ui";
import {
  generateBulletinAction,
  publishBulletinAction,
} from "@/app/actions/grades";
import { schoolTrail } from "@/components/breadcrumbs";
import { GuidedEmpty } from "@/components/guided-empty";
import { PASSING_AVERAGE } from "@/lib/grades";
import { fullName } from "@/lib/utils";

export default async function BulletinsPage({
  params,
}: {
  params: Promise<{ schoolId: string }>;
}) {
  const { schoolId } = await params;
  await requireSchoolAccess(schoolId, ["SCHOOL_ADMIN", "TEACHER"]);

  const year = await prisma.academicYear.findFirst({
    where: { schoolId, isCurrent: true },
    include: { terms: { orderBy: { order: "asc" } } },
  });

  const students = await prisma.student.findMany({
    where: { schoolId, active: true },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
  });

  const reportCards = year
    ? await prisma.reportCard.findMany({
        where: { schoolId, academicYearId: year.id },
        include: { student: true, term: true },
        orderBy: { updatedAt: "desc" },
      })
    : [];

  return (
    <div>
      <PageHeader
        title="Bulletins"
        description={`Génération et publication. Une alerte parent part automatiquement si la moyenne est inférieure à ${PASSING_AVERAGE}/20.`}
        breadcrumbs={schoolTrail(schoolId, {
          label: "Bulletins",
          path: "/bulletins",
        })}
      />

      <div className="grid gap-8 xl:grid-cols-[1.2fr_0.8fr]">
        <div>
          {reportCards.length === 0 ? (
            <EmptyState message="Aucun bulletin généré." />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Élève</Th>
                  <Th>Trimestre</Th>
                  <Th>Moyenne</Th>
                  <Th>Statut</Th>
                  <Th></Th>
                </tr>
              </thead>
              <tbody>
                {reportCards.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/60 transition">
                    <Td className="font-bold text-[#002b5b] text-sm">
                      {fullName(r.student.firstName, r.student.lastName)}
                    </Td>
                    <Td className="text-xs font-semibold text-[#4b6485]">{r.term.name}</Td>
                    <Td className="font-medium">
                      <span className="inline-flex flex-wrap items-center gap-2">
                        <span className="font-bold text-[#002b5b]">{r.average != null ? `${r.average}/20` : "—"}</span>
                        {r.average != null && r.average < PASSING_AVERAGE ? (
                          <Badge tone="danger">Sous seuil</Badge>
                        ) : null}
                      </span>
                    </Td>
                    <Td>
                      <Badge tone={r.published ? "success" : "warning"}>
                        {r.published ? "Publié" : "Brouillon"}
                      </Badge>
                    </Td>
                    <Td className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Link
                          href={`/s/${schoolId}/bulletins/${r.id}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-line bg-[#f4f8fc] px-3 py-1.5 text-xs font-semibold text-[#002b5b] hover:border-[#8fe3cf] hover:bg-[#8fe3cf]/20 transition"
                        >
                          Voir le bulletin
                        </Link>
                        {!r.published ? (
                          <form
                            action={async () => {
                              "use server";
                              await publishBulletinAction(schoolId, r.id);
                            }}
                          >
                            <button
                              type="submit"
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 transition cursor-pointer"
                            >
                              Publier
                            </button>
                          </form>
                        ) : null}
                      </div>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </div>

        <Card>
          <h2 className="mb-4 text-lg font-semibold">Générer un bulletin</h2>
          {!year ? (
            <GuidedEmpty
              message="Aucune année scolaire courante."
              actionHref={`/s/${schoolId}/years`}
              actionLabel="Configurer l'année"
            />
          ) : (
            <form
              action={generateBulletinAction.bind(null, schoolId)}
              className="space-y-3"
            >
              <input type="hidden" name="academicYearId" value={year.id} />
              <Field label="Élève">
                <Select name="studentId" required>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {fullName(s.firstName, s.lastName)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Trimestre">
                <Select name="termId" required>
                  {year.terms.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="publish" />
                Publier immédiatement (notifie les parents)
              </label>
              <Button type="submit" className="w-full">
                Générer
              </Button>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}
