import { requireSchoolAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  Badge,
  PageHeader,
  Table,
  Td,
  Th,
  EmptyState,
  Select,
  Field,
  Input,
  Button,
} from "@/components/ui";
import { CommunicationNav } from "@/components/communication-nav";
import { AutoFilterForm } from "@/components/auto-filter-form";
import { PaginationBar } from "@/components/pagination-bar";
import {
  categorizeByChannel,
  listContactDirectory,
} from "@/lib/comms";
import { markContactInvalidAction } from "@/app/actions/communication";
import { PAGE_SIZE, parsePage } from "@/lib/list-query";

export default async function CommunicationContactsPage({
  params,
  searchParams,
}: {
  params: Promise<{ schoolId: string }>;
  searchParams: Promise<{
    q?: string;
    yearId?: string;
    trackId?: string;
    classId?: string;
    channel?: string;
    page?: string;
  }>;
}) {
  const { schoolId } = await params;
  const sp = await searchParams;
  await requireSchoolAccess(schoolId, ["SCHOOL_ADMIN", "ADMIN"]);

  const channel =
    sp.channel === "email" ||
    sp.channel === "whatsapp" ||
    sp.channel === "both" ||
    sp.channel === "none"
      ? sp.channel
      : "any";

  const [years, tracks, classes, allContacts] = await Promise.all([
    prisma.academicYear.findMany({
      where: { schoolId },
      orderBy: { startDate: "desc" },
    }),
    prisma.track.findMany({ where: { schoolId }, orderBy: { name: "asc" } }),
    prisma.class.findMany({ where: { schoolId }, orderBy: { name: "asc" } }),
    listContactDirectory(schoolId, {
      q: sp.q,
      academicYearId: sp.yearId,
      trackId: sp.trackId,
      classId: sp.classId,
      channel,
    }),
  ]);

  const cats = categorizeByChannel(allContacts);
  const page = parsePage(sp.page);
  const total = allContacts.length;
  const slice = allContacts.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const basePath = `/s/${schoolId}/communication/contacts`;
  const query = {
    q: sp.q,
    yearId: sp.yearId,
    trackId: sp.trackId,
    classId: sp.classId,
    channel: sp.channel,
  };

  return (
    <div>
      <PageHeader
        title="Répertoire des contacts"
        description={`${total} contact(s) · e-mail ${cats.emailOnly.length + cats.both.length} · WhatsApp ${cats.whatsappOnly.length + cats.both.length} · les deux ${cats.both.length} · manquants ${cats.missing.length}`}
      />
      <CommunicationNav schoolId={schoolId} current="contacts" />

      <AutoFilterForm className="mb-4 grid gap-3 md:grid-cols-5">
        <Field label="Recherche">
          <Input name="q" defaultValue={sp.q || ""} placeholder="Étudiant, parent…" />
        </Field>
        <Field label="Année">
          <Select name="yearId" defaultValue={sp.yearId || ""}>
            <option value="">Toutes</option>
            {years.map((y) => (
              <option key={y.id} value={y.id}>
                {y.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Filière">
          <Select name="trackId" defaultValue={sp.trackId || ""}>
            <option value="">Toutes</option>
            {tracks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Classe">
          <Select name="classId" defaultValue={sp.classId || ""}>
            <option value="">Toutes</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Canal">
          <Select name="channel" defaultValue={sp.channel || "any"}>
            <option value="any">Tous</option>
            <option value="email">Avec e-mail</option>
            <option value="whatsapp">Avec WhatsApp</option>
            <option value="both">Les deux</option>
            <option value="none">Manquants</option>
          </Select>
        </Field>
      </AutoFilterForm>

      {slice.length === 0 ? (
        <EmptyState message="Aucun contact pour ces filtres." />
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Type</Th>
              <Th>Nom</Th>
              <Th>Étudiant lié</Th>
              <Th>Classe / filière</Th>
              <Th>E-mail</Th>
              <Th>WhatsApp</Th>
              <Th>État</Th>
              <Th></Th>
            </tr>
          </thead>
          <tbody>
            {slice.map((c) => {
              const key =
                c.kind === "PARENT"
                  ? `PARENT:${c.parentId}:${c.studentId}`
                  : `STUDENT:${c.studentId}`;
              return (
                <tr key={key} className="hover:bg-slate-50/60">
                  <Td>
                    <Badge tone={c.kind === "PARENT" ? "warning" : "success"}>
                      {c.kind === "PARENT" ? "Parent" : "Étudiant"}
                    </Badge>
                  </Td>
                  <Td className="font-semibold text-[#002b5b]">
                    {c.kind === "PARENT" ? c.parentName : c.studentName}
                  </Td>
                  <Td className="text-sm text-[#4b6485]">
                    {c.kind === "PARENT" ? c.studentName : "—"}
                  </Td>
                  <Td className="text-sm">
                    {c.className || "—"}
                    {c.trackName ? (
                      <span className="block text-xs text-[#4b6485]">{c.trackName}</span>
                    ) : null}
                  </Td>
                  <Td className="text-sm">
                    {c.email || "—"}
                    {c.duplicateEmail ? (
                      <Badge tone="warning">Doublon</Badge>
                    ) : null}
                    {!c.hasEmail && c.email ? (
                      <Badge tone="danger">Invalide</Badge>
                    ) : null}
                  </Td>
                  <Td className="text-sm">
                    {c.phone || "—"}
                    {c.duplicatePhone ? (
                      <Badge tone="warning">Doublon</Badge>
                    ) : null}
                    {c.phoneInvalid ? (
                      <Badge tone="danger">Invalide</Badge>
                    ) : null}
                  </Td>
                  <Td>
                    {c.optOut ? (
                      <Badge tone="warning">Opt-out</Badge>
                    ) : c.hasEmail && c.hasWhatsApp ? (
                      <Badge tone="success">Complet</Badge>
                    ) : c.hasEmail || c.hasWhatsApp ? (
                      <Badge tone="warning">Partiel</Badge>
                    ) : (
                      <Badge tone="danger">Manquant</Badge>
                    )}
                  </Td>
                  <Td>
                    {(c.phone || c.phoneInvalid) && (
                      <form
                        action={markContactInvalidAction.bind(null, schoolId)}
                      >
                        <input type="hidden" name="kind" value={c.kind} />
                        <input
                          type="hidden"
                          name="id"
                          value={c.kind === "PARENT" ? c.parentId : c.studentId}
                        />
                        <input
                          type="hidden"
                          name="phoneInvalid"
                          value={c.phoneInvalid ? "false" : "true"}
                        />
                        <Button type="submit" variant="secondary" className="text-xs">
                          {c.phoneInvalid ? "Valider tél." : "Marquer invalide"}
                        </Button>
                      </form>
                    )}
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      )}

      <PaginationBar
        total={total}
        page={page}
        pageSize={PAGE_SIZE}
        basePath={basePath}
        query={query}
      />
    </div>
  );
}
