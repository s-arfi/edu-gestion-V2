import { requireSchoolAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/ui";
import { CommunicationNav } from "@/components/communication-nav";
import { CommsSendClient } from "@/components/comms-send-client";
import {
  contactRecipientKey,
  ensureDefaultTemplates,
  listContactDirectory,
} from "@/lib/comms";

export default async function CommunicationSendPage({
  params,
}: {
  params: Promise<{ schoolId: string }>;
}) {
  const { schoolId } = await params;
  await requireSchoolAccess(schoolId, ["SCHOOL_ADMIN", "ADMIN"]);
  await ensureDefaultTemplates(schoolId);

  const [contacts, templates, years, tracks, classes] = await Promise.all([
    listContactDirectory(schoolId, {}),
    prisma.messageTemplate.findMany({
      where: { schoolId, active: true },
      orderBy: { name: "asc" },
    }),
    prisma.academicYear.findMany({
      where: { schoolId },
      orderBy: { startDate: "desc" },
    }),
    prisma.track.findMany({ where: { schoolId }, orderBy: { name: "asc" } }),
    prisma.class.findMany({ where: { schoolId }, orderBy: { name: "asc" } }),
  ]);

  const rows = contacts.map((c) => ({
    key: contactRecipientKey(c),
    kind: c.kind,
    label: (c.kind === "PARENT" ? c.parentName : c.studentName) || "",
    studentName: c.studentName,
    studentId: c.studentId,
    parentId: c.parentId || null,
    classId: c.classId || null,
    trackId: c.trackId || null,
    academicYearId: c.academicYearId || null,
    hasEmail: c.hasEmail,
    hasWhatsApp: c.hasWhatsApp,
    optOut: c.optOut,
  }));

  return (
    <div>
      <PageHeader
        title="Centre d'envoi"
        description="E-mails et WhatsApp individuels ou groupés. Aperçu et confirmation obligatoires pour les campagnes."
      />
      <CommunicationNav schoolId={schoolId} current="send" />
      <CommsSendClient
        schoolId={schoolId}
        contacts={rows}
        templates={templates.map((t) => ({
          id: t.id,
          name: t.name,
          subject: t.subject,
          body: t.body,
        }))}
        years={years.map((y) => ({ id: y.id, name: y.name }))}
        tracks={tracks.map((t) => ({ id: t.id, name: t.name }))}
        classes={classes.map((c) => ({
          id: c.id,
          name: c.name,
          trackId: c.trackId,
        }))}
      />
    </div>
  );
}
