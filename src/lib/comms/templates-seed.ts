import { prisma } from "@/lib/prisma";
import type { TemplateKey } from "./types";

const DEFAULT_TEMPLATES: Array<{
  key: TemplateKey;
  name: string;
  subject: string;
  body: string;
}> = [
  {
    key: "ABSENCE",
    name: "Notification d'absence",
    subject: "Absence signalée — {{nom_etudiant}}",
    body: "Bonjour {{nom_parent}},\n\nUne absence a été enregistrée pour {{nom_etudiant}} le {{date}} à {{heure}} ({{matiere}}).\n\nMerci de déposer un justificatif si nécessaire.\n\n— {{nom_etablissement}}",
  },
  {
    key: "ABSENCE_REPETITIVE",
    name: "Absence répétitive",
    subject: "Absences répétées — {{nom_etudiant}}",
    body: "Bonjour {{nom_parent}},\n\n{{nom_etudiant}} cumule des absences successives (dernière le {{date}}, {{matiere}}).\n\nMerci de prendre contact avec l'administration.\n\n— {{nom_etablissement}}",
  },
  {
    key: "ABSENCE_THRESHOLD",
    name: "Seuil d'absence (15 %)",
    subject: "Seuil d'absence atteint — {{nom_etudiant}}",
    body: "Bonjour,\n\n{{nom_etudiant}} a atteint un taux d'absence de {{taux_absence}} (seuil réglementaire 15 %, soit 5 absences non justifiées × 3 %).\n\nL'étudiant n'est pas autorisé à passer l'examen tant que la situation n'est pas régularisée.\n\n— {{nom_etablissement}}",
  },
  {
    key: "GRADES_PUBLISHED",
    name: "Publication des notes",
    subject: "Notes publiées — {{nom_etudiant}}",
    body: "Bonjour,\n\nLes notes de {{nom_etudiant}} sont désormais disponibles ({{matiere}}) au {{date}}.\n\n— {{nom_etablissement}}",
  },
  {
    key: "JUSTIFICATIF_MANQUANT",
    name: "Justificatif manquant",
    subject: "Justificatif manquant — {{nom_etudiant}}",
    body: "Bonjour {{nom_parent}},\n\nUn justificatif est manquant ou en attente pour l'absence de {{nom_etudiant}} du {{date}}.\n\n— {{nom_etablissement}}",
  },
  {
    key: "ADMIN_CUSTOM",
    name: "Notification administrative personnalisée",
    subject: "Message de {{nom_etablissement}}",
    body: "Bonjour {{nom_parent}},\n\nConcernant {{nom_etudiant}} :\n\n(Message personnalisé)\n\n— {{nom_etablissement}}",
  },
];

export async function ensureDefaultTemplates(
  schoolId: string,
  options?: { reset?: boolean }
) {
  const reset = Boolean(options?.reset);
  for (const t of DEFAULT_TEMPLATES) {
    await prisma.messageTemplate.upsert({
      where: { schoolId_key: { schoolId, key: t.key } },
      update: reset
        ? {
            name: t.name,
            channel: "MULTI",
            subject: t.subject,
            body: t.body,
            active: true,
            whatsappTemplateName: null,
          }
        : {},
      create: {
        schoolId,
        key: t.key,
        name: t.name,
        channel: "MULTI",
        subject: t.subject,
        body: t.body,
        active: true,
      },
    });
  }
}

export { DEFAULT_TEMPLATES };
