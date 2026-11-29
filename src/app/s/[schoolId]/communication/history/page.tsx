import { requireSchoolAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  Badge,
  Button,
  Field,
  Input,
  PageHeader,
  Select,
  Table,
  Td,
  Th,
  EmptyState,
} from "@/components/ui";
import { CommunicationNav } from "@/components/communication-nav";
import { AutoFilterForm } from "@/components/auto-filter-form";
import { PaginationBar } from "@/components/pagination-bar";
import { retryCommunicationLogFormAction } from "@/app/actions/communication";
import { formatDate } from "@/lib/utils";
import { PAGE_SIZE, parsePage } from "@/lib/list-query";
import type { CommsChannel, CommsDeliveryStatus, Prisma } from "@prisma/client";

export default async function CommunicationHistoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ schoolId: string }>;
  searchParams: Promise<{
    q?: string;
    channel?: string;
    status?: string;
    page?: string;
  }>;
}) {
  const { schoolId } = await params;
  const sp = await searchParams;
  await requireSchoolAccess(schoolId, ["SCHOOL_ADMIN", "ADMIN", "DIRECTOR"]);

  const page = parsePage(sp.page);
  const q = (sp.q || "").trim();
  const where: Prisma.CommunicationLogWhereInput = {
    schoolId,
    ...(sp.channel
      ? { channel: sp.channel as CommsChannel }
      : {}),
    ...(sp.status
      ? { status: sp.status as CommsDeliveryStatus }
      : {}),
    ...(q
      ? {
          OR: [
            { recipientName: { contains: q, mode: "insensitive" } },
            { recipientAddress: { contains: q, mode: "insensitive" } },
            { subject: { contains: q, mode: "insensitive" } },
            { error: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [total, logs] = await Promise.all([
    prisma.communicationLog.count({ where }),
    prisma.communicationLog.findMany({
      where,
      include: { template: true },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
  ]);

  const basePath = `/s/${schoolId}/communication/history`;
  const query = {
    q: sp.q,
    channel: sp.channel,
    status: sp.status,
  };

  function toneForStatus(status: string) {
    if (status === "SENT" || status === "DELIVERED") return "success" as const;
    if (status === "FAILED" || status === "PENDING_CONFIG") return "danger" as const;
    if (status === "QUEUED" || status === "PENDING") return "warning" as const;
    return "neutral" as const;
  }

  return (
    <div>
      <PageHeader
        title="Historique des envois"
        description="Statuts, erreurs et relances sans doublon métier (nouvelle tentative journalisée)."
      />
      <CommunicationNav schoolId={schoolId} current="history" />

      <AutoFilterForm className="mb-4 grid gap-3 md:grid-cols-3">
        <Field label="Recherche">
          <Input name="q" defaultValue={sp.q || ""} placeholder="Destinataire, erreur…" />
        </Field>
        <Field label="Canal">
          <Select name="channel" defaultValue={sp.channel || ""}>
            <option value="">Tous</option>
            <option value="EMAIL">E-mail</option>
            <option value="WHATSAPP">WhatsApp</option>
            <option value="IN_APP">In-app</option>
          </Select>
        </Field>
        <Field label="Statut">
          <Select name="status" defaultValue={sp.status || ""}>
            <option value="">Tous</option>
            <option value="QUEUED">En file</option>
            <option value="SENT">Envoyé</option>
            <option value="FAILED">Échoué</option>
            <option value="PENDING_CONFIG">Config manquante</option>
            <option value="SKIPPED">Ignoré</option>
          </Select>
        </Field>
      </AutoFilterForm>

      {logs.length === 0 ? (
        <EmptyState message="Aucun envoi enregistré." />
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Date</Th>
              <Th>Destinataire</Th>
              <Th>Canal</Th>
              <Th>Template</Th>
              <Th>Statut</Th>
              <Th>Erreur</Th>
              <Th></Th>
            </tr>
          </thead>
          <tbody>
            {logs.map((log) => (
              <tr key={log.id} className="hover:bg-slate-50/60">
                <Td className="text-xs text-[#4b6485]">
                  {formatDate(log.createdAt)}
                </Td>
                <Td>
                  <div className="font-semibold text-sm text-[#002b5b]">
                    {log.recipientName}
                  </div>
                  <div className="text-xs text-[#4b6485]">
                    {log.recipientType} · {log.recipientAddress}
                  </div>
                </Td>
                <Td>
                  <Badge>{log.channel}</Badge>
                </Td>
                <Td className="text-xs">{log.template?.name || "—"}</Td>
                <Td>
                  <Badge tone={toneForStatus(log.status)}>{log.status}</Badge>
                </Td>
                <Td className="max-w-[220px] text-xs text-rose-700">
                  {log.error || "—"}
                </Td>
                <Td>
                  {(log.status === "FAILED" || log.status === "PENDING_CONFIG") && (
                    <form
                      action={retryCommunicationLogFormAction.bind(
                        null,
                        schoolId,
                        log.id
                      )}
                    >
                      <Button type="submit" variant="secondary" className="text-xs">
                        Relancer
                      </Button>
                    </form>
                  )}
                </Td>
              </tr>
            ))}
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
