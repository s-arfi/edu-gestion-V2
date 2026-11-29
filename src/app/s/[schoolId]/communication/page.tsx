import Link from "next/link";
import { requireSchoolAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  Badge,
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
import { broadcastMessageAction } from "@/app/actions/admin";
import { ensureCommsTemplatesAction } from "@/app/actions/communication";
import { CommunicationNav } from "@/components/communication-nav";
import { formatDate } from "@/lib/utils";
import { ensureDefaultTemplates } from "@/lib/comms/templates-seed";
import { isSmtpConfigured } from "@/lib/comms/providers/email-smtp";
import { isWhatsAppConfigured } from "@/lib/comms/providers/whatsapp-cloud";
import { categorizeByChannel, listContactDirectory } from "@/lib/comms";

export default async function CommunicationPage({
  params,
}: {
  params: Promise<{ schoolId: string }>;
}) {
  const { schoolId } = await params;
  await requireSchoolAccess(schoolId, ["SCHOOL_ADMIN", "ADMIN"]);

  await ensureDefaultTemplates(schoolId);

  const [logs, campaigns, templates, contacts, inAppRecent] = await Promise.all([
    prisma.communicationLog.groupBy({
      by: ["status"],
      where: { schoolId },
      _count: true,
    }),
    prisma.communicationCampaign.count({ where: { schoolId } }),
    prisma.messageTemplate.count({ where: { schoolId, active: true } }),
    listContactDirectory(schoolId, {}),
    prisma.notification.findMany({
      where: { schoolId },
      include: { user: true },
      orderBy: { createdAt: "desc" },
      take: 8,
    }),
  ]);

  const byStatus = Object.fromEntries(
    logs.map((l) => [l.status, l._count])
  ) as Record<string, number>;
  const cats = categorizeByChannel(contacts);
  const base = `/s/${schoolId}/communication`;

  return (
    <div>
      <PageHeader
        title="Communication & Notifications"
        description="E-mails, WhatsApp et messages in-app vers étudiants et parents."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              href={`${base}/send`}
              className="inline-flex items-center rounded-xl bg-[#002b5b] px-3.5 py-1.5 text-xs font-semibold text-white"
            >
              Nouvel envoi
            </Link>
            <Link
              href={`/s/${schoolId}/tracks`}
              className="inline-flex items-center rounded-xl border border-line bg-[#f4f8fc] px-3.5 py-1.5 text-xs font-semibold text-[#002b5b]"
            >
              Filières
            </Link>
          </div>
        }
      />
      <CommunicationNav schoolId={schoolId} current="overview" />

      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <div className="text-xs font-semibold text-[#4b6485]">Contacts e-mail</div>
          <div className="mt-1 text-2xl font-bold text-[#002b5b]">
            {cats.emailOnly.length + cats.both.length}
          </div>
        </Card>
        <Card>
          <div className="text-xs font-semibold text-[#4b6485]">Contacts WhatsApp</div>
          <div className="mt-1 text-2xl font-bold text-[#002b5b]">
            {cats.whatsappOnly.length + cats.both.length}
          </div>
        </Card>
        <Card>
          <div className="text-xs font-semibold text-[#4b6485]">Les deux canaux</div>
          <div className="mt-1 text-2xl font-bold text-[#002b5b]">{cats.both.length}</div>
        </Card>
        <Card>
          <div className="text-xs font-semibold text-[#4b6485]">Coords manquantes</div>
          <div className="mt-1 text-2xl font-bold text-[#002b5b]">{cats.missing.length}</div>
        </Card>
      </div>

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <Card>
          <div className="text-xs font-semibold text-[#4b6485]">Campagnes</div>
          <div className="mt-1 text-xl font-bold text-[#002b5b]">{campaigns}</div>
          <div className="mt-2 text-xs text-[#4b6485]">
            Envoyés {byStatus.SENT || 0} · Échoués {byStatus.FAILED || 0} · Config{" "}
            {byStatus.PENDING_CONFIG || 0}
          </div>
        </Card>
        <Card>
          <div className="text-xs font-semibold text-[#4b6485]">Templates actifs</div>
          <div className="mt-1 text-xl font-bold text-[#002b5b]">{templates}</div>
          <form action={ensureCommsTemplatesAction.bind(null, schoolId)} className="mt-2">
            <Button type="submit" variant="secondary" className="text-xs">
              Réinstaller les modèles par défaut
            </Button>
          </form>
        </Card>
        <Card>
          <div className="text-xs font-semibold text-[#4b6485]">Intégrations</div>
          <div className="mt-2 flex flex-wrap gap-2">
            <Badge tone={isSmtpConfigured() ? "success" : "warning"}>
              SMTP {isSmtpConfigured() ? "OK" : "non configuré"}
            </Badge>
            <Badge tone={isWhatsAppConfigured() ? "success" : "info"}>
              WhatsApp {isWhatsAppConfigured() ? "OK" : "optionnel"}
            </Badge>
          </div>
          <p className="mt-2 text-xs text-[#4b6485]">
            SMTP requis pour l&apos;e-mail. WhatsApp est optionnel : renseigner
            WHATSAPP_TOKEN et WHATSAPP_PHONE_NUMBER_ID dans .env. Sans tokens, un
            envoi WhatsApp reste en PENDING_CONFIG (relançable depuis l&apos;historique).
          </p>
        </Card>
      </div>

      <div className="grid gap-8 xl:grid-cols-[1.2fr_0.8fr]">
        <div>
          <h2 className="mb-3 text-lg font-semibold text-[#002b5b]">
            Dernières notifications in-app
          </h2>
          {inAppRecent.length === 0 ? (
            <EmptyState message="Aucun message in-app récent." />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Date</Th>
                  <Th>Destinataire</Th>
                  <Th>Titre</Th>
                  <Th>Lu</Th>
                </tr>
              </thead>
              <tbody>
                {inAppRecent.map((n) => (
                  <tr key={n.id} className="hover:bg-slate-50/60 transition">
                    <Td className="text-xs font-semibold text-[#4b6485]">
                      {formatDate(n.createdAt)}
                    </Td>
                    <Td className="font-bold text-[#002b5b] text-sm">
                      {n.user.firstName} {n.user.lastName}
                    </Td>
                    <Td>
                      <div className="font-bold text-sm text-[#002b5b]">{n.title}</div>
                      <div className="text-xs text-[#4b6485] mt-0.5 line-clamp-2">
                        {n.message}
                      </div>
                    </Td>
                    <Td>
                      <Badge tone={n.read ? "success" : "warning"}>
                        {n.read ? "Lu" : "Non lu"}
                      </Badge>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </div>

        <Card>
          <h2 className="mb-4 text-lg font-semibold">Broadcast in-app (existant)</h2>
          <form
            action={broadcastMessageAction.bind(null, schoolId)}
            className="space-y-3"
          >
            <Field label="Destinataires">
              <Select name="audience" defaultValue="PARENT">
                <option value="PARENT">Parents</option>
                <option value="TEACHER">Enseignants</option>
                <option value="SCHOOL_ADMIN">Administrateurs</option>
                <option value="STUDENT">Étudiants</option>
                <option value="ALL">Tout le monde</option>
              </Select>
            </Field>
            <Field label="Titre">
              <Input name="title" required placeholder="Réunion parents" />
            </Field>
            <Field label="Message">
              <Input name="message" required placeholder="Vendredi 18h, salle 2" />
            </Field>
            <Button type="submit" className="w-full">
              Envoyer in-app
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
