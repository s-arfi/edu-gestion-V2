"use server";

import { revalidatePath } from "next/cache";
import type { CommsChannel } from "@prisma/client";
import { requireSchoolAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { fullName } from "@/lib/utils";
import {
  contactRecipientKey,
  contactsToTargets,
  ensureDefaultTemplates,
  listContactDirectory,
  previewTemplate,
  retryFailedLog,
  enqueueCampaignMessages,
} from "@/lib/comms";
import { asFormAction } from "@/lib/action";

const ADMIN_ROLES = ["SCHOOL_ADMIN", "ADMIN"] as const;

function revalidateComms(schoolId: string) {
  revalidatePath(`/s/${schoolId}/communication`);
  revalidatePath(`/s/${schoolId}/communication/contacts`);
  revalidatePath(`/s/${schoolId}/communication/send`);
  revalidatePath(`/s/${schoolId}/communication/templates`);
  revalidatePath(`/s/${schoolId}/communication/history`);
  revalidatePath(`/s/${schoolId}/tracks`);
}

export async function ensureCommsTemplatesAction(schoolId: string) {
  await requireSchoolAccess(schoolId, [...ADMIN_ROLES]);
  // Réinstaller = écraser les 6 clés défaut avec le contenu seed
  await ensureDefaultTemplates(schoolId, { reset: true });
  revalidateComms(schoolId);
}

export async function upsertTemplateAction(schoolId: string, formData: FormData) {
  const access = await requireSchoolAccess(schoolId, [...ADMIN_ROLES]);
  const id = String(formData.get("id") || "").trim();
  const key = String(formData.get("key") || "").trim().toUpperCase();
  const name = String(formData.get("name") || "").trim();
  const subject = String(formData.get("subject") || "").trim();
  const body = String(formData.get("body") || "").trim();
  const channel = String(formData.get("channel") || "MULTI") as CommsChannel;
  const whatsappTemplateName = String(formData.get("whatsappTemplateName") || "").trim();
  const active = String(formData.get("active") || "true") === "true";

  if (!key || !name || !body) return;

  if (id) {
    await prisma.messageTemplate.updateMany({
      where: { id, schoolId },
      data: {
        name,
        subject: subject || null,
        body,
        channel,
        whatsappTemplateName: whatsappTemplateName || null,
        active,
      },
    });
  } else {
    await prisma.messageTemplate.upsert({
      where: { schoolId_key: { schoolId, key } },
      update: {
        name,
        subject: subject || null,
        body,
        channel,
        whatsappTemplateName: whatsappTemplateName || null,
        active,
      },
      create: {
        schoolId,
        key,
        name,
        subject: subject || null,
        body,
        channel,
        whatsappTemplateName: whatsappTemplateName || null,
        active,
      },
    });
  }

  void access;
  revalidateComms(schoolId);
}

export async function previewTemplateAction(
  schoolId: string,
  formData: FormData
) {
  await requireSchoolAccess(schoolId, [...ADMIN_ROLES, "DIRECTOR"]);
  const subject = String(formData.get("subject") || "");
  const body = String(formData.get("body") || "");
  const school = await prisma.school.findUnique({ where: { id: schoolId } });
  return previewTemplate(subject, body, {
    nom_etudiant: "Amina Benali",
    nom_parent: "Karim Benali",
    matiere: "Mathématiques",
    date: new Date().toLocaleDateString("fr-FR"),
    heure: "09:00",
    taux_absence: "15%",
    nom_etablissement: school?.name || "Établissement",
  });
}

export async function sendCampaignAction(schoolId: string, formData: FormData) {
  const access = await requireSchoolAccess(schoolId, [...ADMIN_ROLES]);
  const channel = String(formData.get("channel") || "EMAIL") as CommsChannel;
  const templateId = String(formData.get("templateId") || "").trim() || null;
  const subject = String(formData.get("subject") || "").trim();
  const body = String(formData.get("body") || "").trim();
  const confirm = String(formData.get("confirm") || "") === "yes";
  const academicYearId = String(formData.get("academicYearId") || "").trim() || undefined;
  const trackId = String(formData.get("trackId") || "").trim() || undefined;
  const classId = String(formData.get("classId") || "").trim() || undefined;
  const channelFilter = String(formData.get("channelFilter") || "any");
  const recipientIds = String(formData.get("recipientIds") || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const targetKinds = String(formData.get("targetKinds") || "STUDENT,PARENT");

  if (!body) return { ok: false as const, error: "Message vide" };
  if (!confirm && recipientIds.length !== 1) {
    return { ok: false as const, error: "Confirmation requise pour un envoi groupé" };
  }

  // When explicit recipient keys are provided, do not re-filter by class/track
  // (client already scoped selection). Filters still apply for "select all".
  const contacts = await listContactDirectory(
    schoolId,
    recipientIds.length
      ? {
          channel:
            channelFilter === "email" ||
            channelFilter === "whatsapp" ||
            channelFilter === "both" ||
            channelFilter === "none"
              ? channelFilter
              : "any",
        }
      : {
          academicYearId,
          trackId,
          classId,
          channel:
            channelFilter === "email" ||
            channelFilter === "whatsapp" ||
            channelFilter === "both" ||
            channelFilter === "none"
              ? channelFilter
              : "any",
        }
  );

  const kinds = new Set(
    targetKinds
      .split(",")
      .map((k) => k.trim())
      .filter(Boolean)
  );
  let selected = contacts.filter((c) => kinds.has(c.kind));

  if (recipientIds.length) {
    const set = new Set(recipientIds);
    selected = selected.filter((c) => {
      const key = contactRecipientKey(c);
      const legacyParentKey = c.parentId ? `PARENT:${c.parentId}` : null;
      return (
        set.has(key) ||
        (legacyParentKey ? set.has(legacyParentKey) : false) ||
        set.has(`STUDENT:${c.studentId}`) ||
        set.has(c.studentId) ||
        (c.parentId ? set.has(c.parentId) : false)
      );
    });
  }

  if (!selected.length) {
    return { ok: false as const, error: "Aucun destinataire valide" };
  }

  const targets = contactsToTargets(selected, channel);
  if (!targets.length) {
    return {
      ok: false as const,
      error:
        "Aucun destinataire avec une adresse valide pour le canal choisi (e-mail / WhatsApp).",
    };
  }

  const school = await prisma.school.findUnique({ where: { id: schoolId } });
  const variablesByStudent: Record<string, { nom_etudiant?: string; nom_parent?: string }> =
    {};
  for (const c of selected) {
    variablesByStudent[c.studentId] = {
      nom_etudiant: c.studentName,
      nom_parent: c.parentName || c.studentName,
    };
  }

  const result = await enqueueCampaignMessages({
    schoolId,
    createdById: access.user.id,
    createdByName: fullName(access.user.firstName, access.user.lastName),
    createdByRole: access.role,
    channel,
    templateId,
    subject: subject || "Message de l'établissement",
    body,
    defaultVariables: {
      nom_etablissement: school?.name || "",
      date: new Date().toLocaleDateString("fr-FR"),
    },
    variablesByStudent,
    targets,
    audienceMeta: {
      academicYearId,
      trackId,
      classId,
      channelFilter,
      count: selected.length,
    },
  });

  revalidateComms(schoolId);
  return { ok: true as const, ...result };
}

export const sendCampaignFormAction = asFormAction(
  async (schoolId: string, formData: FormData) => {
    await sendCampaignAction(schoolId, formData);
  }
);

export async function retryCommunicationLogAction(
  schoolId: string,
  logId: string
) {
  const access = await requireSchoolAccess(schoolId, [...ADMIN_ROLES]);
  const result = await retryFailedLog({
    schoolId,
    logId,
    userId: access.user.id,
  });
  revalidateComms(schoolId);
  return result;
}

export const retryCommunicationLogFormAction = asFormAction(
  async (schoolId: string, logId: string, _formData: FormData) => {
    await retryCommunicationLogAction(schoolId, logId);
  }
);

export async function createTrackAction(schoolId: string, formData: FormData) {
  await requireSchoolAccess(schoolId, [...ADMIN_ROLES]);
  const name = String(formData.get("name") || "").trim();
  const code = String(formData.get("code") || "").trim();
  if (!name) return;
  await prisma.track.create({
    data: { schoolId, name, code: code || null },
  });
  revalidatePath(`/s/${schoolId}/tracks`);
  revalidateComms(schoolId);
}

export async function updateTrackAction(
  schoolId: string,
  trackId: string,
  formData: FormData
) {
  await requireSchoolAccess(schoolId, [...ADMIN_ROLES]);
  const name = String(formData.get("name") || "").trim();
  const code = String(formData.get("code") || "").trim();
  if (!name) return;
  await prisma.track.updateMany({
    where: { id: trackId, schoolId },
    data: { name, code: code || null },
  });
  revalidatePath(`/s/${schoolId}/tracks`);
  revalidateComms(schoolId);
}

export async function deleteTrackAction(schoolId: string, trackId: string) {
  await requireSchoolAccess(schoolId, [...ADMIN_ROLES]);
  await prisma.class.updateMany({
    where: { schoolId, trackId },
    data: { trackId: null },
  });
  await prisma.track.deleteMany({ where: { id: trackId, schoolId } });
  revalidatePath(`/s/${schoolId}/tracks`);
  revalidateComms(schoolId);
}

export async function assignClassTrackAction(
  schoolId: string,
  formData: FormData
) {
  await requireSchoolAccess(schoolId, [...ADMIN_ROLES]);
  const classId = String(formData.get("classId") || "").trim();
  const trackId = String(formData.get("trackId") || "").trim();
  if (!classId) return;
  await prisma.class.updateMany({
    where: { id: classId, schoolId },
    data: { trackId: trackId || null },
  });
  revalidatePath(`/s/${schoolId}/tracks`);
  revalidateComms(schoolId);
}

export async function markContactInvalidAction(
  schoolId: string,
  formData: FormData
) {
  await requireSchoolAccess(schoolId, [...ADMIN_ROLES]);
  const kind = String(formData.get("kind") || "");
  const id = String(formData.get("id") || "");
  const phoneInvalid = String(formData.get("phoneInvalid") || "true") === "true";
  if (kind === "STUDENT") {
    await prisma.student.updateMany({
      where: { id, schoolId },
      data: { phoneInvalid },
    });
  } else if (kind === "PARENT") {
    await prisma.parent.updateMany({
      where: { id, schoolId },
      data: { phoneInvalid },
    });
  }
  revalidateComms(schoolId);
}
