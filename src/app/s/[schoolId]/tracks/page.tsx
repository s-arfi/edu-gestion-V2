import { requireSchoolAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  Button,
  Card,
  Field,
  Input,
  PageHeader,
  Select,
  Table,
  Td,
  Th,
  EmptyState,
} from "@/components/ui";
import {
  assignClassTrackAction,
  createTrackAction,
  deleteTrackAction,
  updateTrackAction,
} from "@/app/actions/communication";
import { ConfirmSubmit } from "@/components/confirm-submit";

export default async function TracksPage({
  params,
}: {
  params: Promise<{ schoolId: string }>;
}) {
  const { schoolId } = await params;
  await requireSchoolAccess(schoolId, ["SCHOOL_ADMIN", "ADMIN"]);

  const [tracks, classes] = await Promise.all([
    prisma.track.findMany({
      where: { schoolId },
      include: { _count: { select: { classes: true } } },
      orderBy: { name: "asc" },
    }),
    prisma.class.findMany({
      where: { schoolId },
      include: { track: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <div>
      <PageHeader
        title="Filières"
        description="School → Filière → Classe. Le lien filière est optionnel pour les classes existantes."
      />

      <div className="grid gap-8 xl:grid-cols-[1.2fr_0.8fr]">
        {tracks.length === 0 ? (
          <EmptyState message="Aucune filière. Créez-en une pour filtrer les communications." />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Nom</Th>
                <Th>Code</Th>
                <Th>Classes</Th>
                <Th></Th>
              </tr>
            </thead>
            <tbody>
              {tracks.map((t) => (
                <tr key={t.id}>
                  <Td className="font-semibold text-[#002b5b]">{t.name}</Td>
                  <Td className="text-sm text-[#4b6485]">{t.code || "—"}</Td>
                  <Td>{t._count.classes}</Td>
                  <Td>
                    <form
                      action={updateTrackAction.bind(null, schoolId, t.id)}
                      className="mb-2 flex flex-wrap gap-2"
                    >
                      <Input name="name" defaultValue={t.name} className="w-40" />
                      <Input
                        name="code"
                        defaultValue={t.code || ""}
                        className="w-24"
                        placeholder="Code"
                      />
                      <Button type="submit" variant="secondary" className="text-xs">
                        Sauver
                      </Button>
                    </form>
                    <form action={deleteTrackAction.bind(null, schoolId, t.id)}>
                      <ConfirmSubmit
                        message={`Supprimer la filière ${t.name} ?`}
                        className="text-xs"
                      >
                        Supprimer
                      </ConfirmSubmit>
                    </form>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}

        <Card>
          <h2 className="mb-4 text-lg font-semibold">Nouvelle filière</h2>
          <form
            action={createTrackAction.bind(null, schoolId)}
            className="space-y-3"
          >
            <Field label="Nom">
              <Input name="name" required placeholder="Sciences Éco" />
            </Field>
            <Field label="Code">
              <Input name="code" placeholder="SE" />
            </Field>
            <Button type="submit" className="w-full">
              Créer
            </Button>
          </form>
        </Card>
      </div>

      <h2 className="mb-3 mt-10 text-lg font-semibold text-[#002b5b]">
        Affecter une classe à une filière
      </h2>
      {classes.length === 0 ? (
        <EmptyState message="Aucune classe." />
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Classe</Th>
              <Th>Filière actuelle</Th>
              <Th>Affecter</Th>
            </tr>
          </thead>
          <tbody>
            {classes.map((c) => (
              <tr key={c.id}>
                <Td className="font-semibold">{c.name}</Td>
                <Td>{c.track?.name || "—"}</Td>
                <Td>
                  <form
                    action={assignClassTrackAction.bind(null, schoolId)}
                    className="flex flex-wrap items-center gap-2"
                  >
                    <input type="hidden" name="classId" value={c.id} />
                    <Select name="trackId" defaultValue={c.trackId || ""}>
                      <option value="">Aucune</option>
                      {tracks.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </Select>
                    <Button type="submit" variant="secondary" className="text-xs">
                      OK
                    </Button>
                  </form>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </div>
  );
}
