import "dotenv/config";
import { prisma } from "../src/lib/prisma";
import { enqueueCampaignMessages } from "../src/lib/comms/send-service";
import { processOutboundJobs } from "../src/lib/comms/dispatcher";
import { isSmtpConfigured } from "../src/lib/comms/providers/email-smtp";

async function main() {
  console.log("SMTP configured:", isSmtpConfigured());
  console.log("SMTP_HOST:", process.env.SMTP_HOST);
  console.log("SMTP_USER:", process.env.SMTP_USER);

  const link = await prisma.parentStudent.findFirst({
    include: {
      parent: { include: { school: true } },
      student: true,
    },
    orderBy: { id: "asc" },
  });
  if (!link?.parent.school) throw new Error("Aucun lien parent-élève");

  const school = link.parent.school;
  const parent = link.parent;
  const student = link.student;
  const studentId = student.id;

  const testEmail = process.env.SMTP_USER || "iliassachehboun0@gmail.com";
  await prisma.parent.update({
    where: { id: parent.id },
    data: { email: testEmail, commsOptOut: false },
  });

  console.log(
    `Envoi test → ${testEmail} (parent ${parent.firstName} ${parent.lastName})`
  );

  const { campaignId, queued, skipped } = await enqueueCampaignMessages({
    schoolId: school.id,
    channel: "EMAIL",
    subject: "Test Edu_Gestion — absences {{nom_etudiant}}",
    body: "Bonjour {{nom_parent}},\n\nCeci est un test d'envoi SMTP pour {{nom_etudiant}}.\nSi vous lisez ce message, l'intégration e-mail fonctionne.\n\n— {{nom_etablissement}}",
    defaultVariables: {
      nom_etablissement: school.name,
      date: new Date().toLocaleDateString("fr-FR"),
      nom_etudiant: student
        ? `${student.firstName} ${student.lastName}`
        : "Élève test",
      nom_parent: `${parent.firstName} ${parent.lastName}`,
    },
    targets: [
      {
        kind: "PARENT",
        studentId,
        parentId: parent.id,
        channels: ["EMAIL"],
      },
    ],
    audienceMeta: { source: "smtp-smoke-test" },
    idempotencyPrefix: `smtp-test:${Date.now()}`,
  });

  console.log({ campaignId, queued, skipped });

  const processed = await processOutboundJobs(10);
  console.log("Worker:", processed);

  const log = await prisma.communicationLog.findFirst({
    where: { campaignId },
    orderBy: { createdAt: "desc" },
  });
  console.log("Log status:", log?.status);
  console.log("Log error:", log?.error || "(none)");
  console.log("To:", log?.recipientAddress);

  if (log?.status !== "SENT") {
    process.exitCode = 1;
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
