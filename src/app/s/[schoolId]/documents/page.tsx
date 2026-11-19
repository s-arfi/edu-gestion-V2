import Link from "next/link";
import { requireSchoolAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Select,
  Table,
  Td,
  Th,
} from "@/components/ui";
import {
  createDocumentAction,
  deleteDocumentAction,
} from "@/app/actions/admin";
import { formatDate } from "@/lib/utils";
import { ConfirmSubmit } from "@/components/confirm-submit";

export default async function DocumentsPage({
  params,
}: {
  params: Promise<{ schoolId: string }>;
}) {
  const { schoolId } = await params;
  await requireSchoolAccess(schoolId, ["SCHOOL_ADMIN"]);

  const [documents, bulletins] = await Promise.all([
    prisma.document.findMany({
      where: { schoolId },
      orderBy: { createdAt: "desc" },
    }),
    prisma.reportCard.count({ where: { schoolId } }),
  ]);

  return (
    <div>
      <PageHeader
        title="Documents"
        description="Pièces administratives de l'établissement."
        actions={
          <Link
            href={`/s/${schoolId}/bulletins`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-[#f4f8fc] px-3.5 py-1.5 text-xs font-semibold text-[#002b5b] hover:border-[#8fe3cf] hover:bg-[#8fe3cf]/20 transition"
          >
            📄 {bulletins} bulletin(s) &rarr;
          </Link>
        }
      />
      <div className="grid gap-8 xl:grid-cols-[1.3fr_0.7fr]">
        {documents.length === 0 ? (
          <EmptyState message="Aucun document enregistré." />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Titre</Th>
                <Th>Catégorie</Th>
                <Th>Date</Th>
                <Th></Th>
              </tr>
            </thead>
            <tbody>
              {documents.map((d) => (
                <tr key={d.id} className="hover:bg-slate-50/60 transition">
                  <Td>
                    <div className="font-bold text-sm text-[#002b5b]">{d.title}</div>
                    {d.note ? (
                      <div className="text-xs text-[#4b6485] mt-0.5">{d.note}</div>
                    ) : null}
                  </Td>
                  <Td className="text-xs font-semibold text-[#4b6485]">{d.category}</Td>
                  <Td className="text-xs text-[#4b6485]">{formatDate(d.createdAt)}</Td>
                  <Td className="text-right">
                    <form
                      action={async () => {
                        "use server";
                        await deleteDocumentAction(schoolId, d.id);
                      }}
                    >
                      <ConfirmSubmit message="Confirmer cette suppression ?">Supprimer</ConfirmSubmit>
                    </form>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
        <Card>
          <h2 className="mb-4 text-lg font-semibold">Ajouter un document</h2>
          <form
            action={createDocumentAction.bind(null, schoolId)}
            className="space-y-3"
          >
            <Field label="Titre">
              <Input name="title" required placeholder="Règlement intérieur" />
            </Field>
            <Field label="Catégorie">
              <Select name="category" defaultValue="Administratif">
                <option>Administratif</option>
                <option>Pédagogique</option>
                <option>Financier</option>
                <option>Légal</option>
              </Select>
            </Field>
            <Field label="Note">
              <Input name="note" />
            </Field>
            <Button type="submit" className="w-full">
              Enregistrer
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
